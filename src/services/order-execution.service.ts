import { v4 as uuidv4 } from 'uuid';
import { OrderRepository } from '../repositories/order.repository';
import { DexRouterService } from './dex-router.service';
import {
  Order,
  OrderRequest,
  OrderStatus,
  OrderType,
  DexProvider,
  OrderExecutionResult,
} from '../types/order';
import { getRedisClient } from '../config/database';

export class OrderExecutionService {
  private orderRepository: OrderRepository;
  private dexRouter: DexRouterService;
  private redis: ReturnType<typeof getRedisClient>;

  constructor() {
    this.orderRepository = new OrderRepository();
    this.dexRouter = new DexRouterService();
    this.redis = getRedisClient();
  }

  /**
   * Create and queue a new order
   */
  async createOrder(request: OrderRequest): Promise<Order> {
    // Validate order type (we only support MARKET orders)
    if (request.type !== OrderType.MARKET) {
      throw new Error(`Order type ${request.type} is not supported. Only MARKET orders are currently supported.`);
    }

    // Validate inputs
    if (!request.tokenIn || !request.tokenOut) {
      throw new Error('tokenIn and tokenOut are required');
    }

    if (!request.amountIn || request.amountIn <= 0) {
      throw new Error('amountIn must be greater than 0');
    }

    // Create order record
    const order: Omit<Order, 'createdAt' | 'updatedAt'> = {
      id: uuidv4(),
      userId: request.userId,
      type: request.type,
      tokenIn: request.tokenIn,
      tokenOut: request.tokenOut,
      amountIn: request.amountIn,
      status: OrderStatus.PENDING,
      retryCount: 0,
    };

    const createdOrder = await this.orderRepository.create(order);

    // Store active order in Redis for quick access
    await this.redis.setex(
      `order:${createdOrder.id}`,
      3600, // 1 hour TTL
      JSON.stringify(createdOrder)
    );

    return createdOrder;
  }

  /**
   * Execute an order through the DEX router
   */
  async executeOrder(orderId: string, slippageTolerance: number = 0.01): Promise<OrderExecutionResult> {
    const order = await this.orderRepository.findById(orderId);

    if (!order) {
      return {
        success: false,
        orderId,
        error: 'Order not found',
      };
    }

    try {
      // Update status to ROUTING
      await this.orderRepository.updateStatus(orderId, OrderStatus.ROUTING);
      await this.publishStatusUpdate(orderId, OrderStatus.ROUTING, 'Comparing DEX prices...');

      // Get best quote from DEX router
      const bestQuote = await this.dexRouter.getBestQuote(
        order.tokenIn,
        order.tokenOut,
        order.amountIn
      );

      // Calculate minimum amount out with slippage protection
      const minAmountOut = bestQuote.amountOut * (1 - slippageTolerance);

      // Update status to BUILDING
      await this.orderRepository.updateStatus(orderId, OrderStatus.BUILDING, {
        dexProvider: bestQuote.provider,
      });
      await this.publishStatusUpdate(
        orderId,
        OrderStatus.BUILDING,
        `Building transaction for ${bestQuote.provider}...`,
        bestQuote.provider
      );

      // Execute swap
      const swapResult = await this.dexRouter.executeSwap(
        bestQuote.provider,
        order.tokenIn,
        order.tokenOut,
        order.amountIn,
        minAmountOut
      );

      // Update status to SUBMITTED
      await this.orderRepository.updateStatus(orderId, OrderStatus.SUBMITTED, {
        dexProvider: bestQuote.provider,
      });
      await this.publishStatusUpdate(
        orderId,
        OrderStatus.SUBMITTED,
        'Transaction submitted to network...',
        bestQuote.provider
      );

      // Simulate confirmation delay
      await this.sleep(500);

      // Update status to CONFIRMED
      await this.orderRepository.updateStatus(orderId, OrderStatus.CONFIRMED, {
        dexProvider: bestQuote.provider,
        executedPrice: swapResult.executedPrice,
        txHash: swapResult.txHash,
        amountOut: swapResult.executedPrice * order.amountIn,
      });

      const confirmedOrder = await this.orderRepository.findById(orderId);
      await this.publishStatusUpdate(
        orderId,
        OrderStatus.CONFIRMED,
        'Transaction confirmed',
        bestQuote.provider,
        swapResult.executedPrice,
        swapResult.txHash
      );

      // Remove from active orders in Redis
      await this.redis.del(`order:${orderId}`);

      return {
        success: true,
        orderId,
        txHash: swapResult.txHash,
        executedPrice: swapResult.executedPrice,
      };
    } catch (error: any) {
      const errorMessage = error.message || 'Unknown error occurred';
      
      // Update status to FAILED
      await this.orderRepository.updateStatus(orderId, OrderStatus.FAILED, {
        error: errorMessage,
      });

      await this.publishStatusUpdate(
        orderId,
        OrderStatus.FAILED,
        errorMessage,
        undefined,
        undefined,
        undefined,
        errorMessage
      );

      // Remove from active orders in Redis
      await this.redis.del(`order:${orderId}`);

      return {
        success: false,
        orderId,
        error: errorMessage,
      };
    }
  }

  /**
   * Retry order execution with exponential backoff
   */
  async retryOrder(orderId: string, slippageTolerance: number = 0.01): Promise<OrderExecutionResult> {
    const order = await this.orderRepository.findById(orderId);

    if (!order) {
      return {
        success: false,
        orderId,
        error: 'Order not found',
      };
    }

    if (order.retryCount && order.retryCount >= 3) {
      await this.orderRepository.updateStatus(orderId, OrderStatus.FAILED, {
        error: 'Max retry attempts exceeded',
        retryCount: order.retryCount,
      });
      return {
        success: false,
        orderId,
        error: 'Max retry attempts exceeded',
      };
    }

    // Exponential backoff: 1s, 2s, 4s
    const backoffDelay = Math.pow(2, order.retryCount || 0) * 1000;
    await this.sleep(backoffDelay);

    // Increment retry count
    const newRetryCount = (order.retryCount || 0) + 1;
    await this.orderRepository.updateStatus(orderId, OrderStatus.PENDING, {
      retryCount: newRetryCount,
    });

    // Retry execution
    return this.executeOrder(orderId, slippageTolerance);
  }

  /**
   * Publish status update to Redis channel for WebSocket subscribers
   */
  private async publishStatusUpdate(
    orderId: string,
    status: OrderStatus,
    message?: string,
    dexProvider?: DexProvider,
    executedPrice?: number,
    txHash?: string,
    error?: string
  ): Promise<void> {
    const update = {
      orderId,
      status,
      message,
      dexProvider,
      executedPrice,
      txHash,
      error,
      timestamp: new Date().toISOString(),
    };

    await this.redis.publish('order:updates', JSON.stringify(update));
  }

  /**
   * Get order by ID
   */
  async getOrder(orderId: string): Promise<Order | null> {
    return this.orderRepository.findById(orderId);
  }

  /**
   * Sleep utility
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

