import { OrderExecutionService } from '../order-execution.service';
import { OrderRepository } from '../../repositories/order.repository';
import { DexRouterService } from '../dex-router.service';
import { OrderType, OrderStatus } from '../../types/order';

// Mock dependencies
jest.mock('../../repositories/order.repository');
jest.mock('../dex-router.service');
jest.mock('../../config/database', () => ({
  getRedisClient: jest.fn(() => ({
    setex: jest.fn(),
    del: jest.fn(),
    publish: jest.fn(),
  })),
}));

describe('OrderExecutionService', () => {
  let executionService: OrderExecutionService;
  let mockOrderRepository: jest.Mocked<OrderRepository>;
  let mockDexRouter: jest.Mocked<DexRouterService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockOrderRepository = {
      create: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn(),
      findByStatus: jest.fn(),
    } as any;

    mockDexRouter = {
      getBestQuote: jest.fn(),
      executeSwap: jest.fn(),
    } as any;

    executionService = new OrderExecutionService();
    (executionService as any).orderRepository = mockOrderRepository;
    (executionService as any).dexRouter = mockDexRouter;
  });

  describe('createOrder', () => {
    it('should create a new order successfully', async () => {
      const orderRequest = {
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
      };

      const mockOrder = {
        id: 'test-order-id',
        ...orderRequest,
        status: OrderStatus.PENDING,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockOrderRepository.create.mockResolvedValue(mockOrder as any);

      const result = await executionService.createOrder(orderRequest);

      expect(mockOrderRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: OrderType.MARKET,
          tokenIn: 'SOL',
          tokenOut: 'USDC',
          amountIn: 100,
          status: OrderStatus.PENDING,
        })
      );
      expect(result.id).toBe('test-order-id');
    });

    it('should reject non-MARKET order types', async () => {
      const orderRequest = {
        type: OrderType.LIMIT,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
      };

      await expect(executionService.createOrder(orderRequest)).rejects.toThrow(
        'Order type limit is not supported'
      );
    });

    it('should validate required fields', async () => {
      await expect(
        executionService.createOrder({
          type: OrderType.MARKET,
          tokenIn: '',
          tokenOut: 'USDC',
          amountIn: 100,
        })
      ).rejects.toThrow('tokenIn and tokenOut are required');

      await expect(
        executionService.createOrder({
          type: OrderType.MARKET,
          tokenIn: 'SOL',
          tokenOut: 'USDC',
          amountIn: 0,
        })
      ).rejects.toThrow('amountIn must be greater than 0');
    });
  });

  describe('executeOrder', () => {
    it('should execute order successfully through all statuses', async () => {
      const orderId = 'test-order-id';
      const mockOrder = {
        id: orderId,
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        status: OrderStatus.PENDING,
      };

      const mockQuote = {
        provider: 'raydium' as any,
        price: 1.5,
        amountOut: 149.55,
        fee: 0.003,
        liquidity: 1000000,
      };

      const mockSwapResult = {
        txHash: '0x1234567890abcdef',
        executedPrice: 1.5,
      };

      mockOrderRepository.findById.mockResolvedValue(mockOrder as any);
      mockDexRouter.getBestQuote.mockResolvedValue(mockQuote);
      mockDexRouter.executeSwap.mockResolvedValue(mockSwapResult);
      mockOrderRepository.updateStatus.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.CONFIRMED,
      } as any);

      const result = await executionService.executeOrder(orderId);

      expect(result.success).toBe(true);
      expect(result.txHash).toBe('0x1234567890abcdef');
      expect(result.executedPrice).toBe(1.5);
      expect(mockOrderRepository.updateStatus).toHaveBeenCalledWith(
        orderId,
        OrderStatus.ROUTING,
        undefined
      );
      expect(mockOrderRepository.updateStatus).toHaveBeenCalledWith(
        orderId,
        OrderStatus.CONFIRMED,
        expect.objectContaining({
          dexProvider: 'raydium',
          executedPrice: 1.5,
          txHash: '0x1234567890abcdef',
        })
      );
    });

    it('should handle execution failures', async () => {
      const orderId = 'test-order-id';
      const mockOrder = {
        id: orderId,
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        status: OrderStatus.PENDING,
      };

      mockOrderRepository.findById.mockResolvedValue(mockOrder as any);
      mockDexRouter.getBestQuote.mockRejectedValue(new Error('DEX error'));

      const result = await executionService.executeOrder(orderId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('DEX error');
      expect(mockOrderRepository.updateStatus).toHaveBeenCalledWith(
        orderId,
        OrderStatus.FAILED,
        expect.objectContaining({
          error: 'DEX error',
        })
      );
    });

    it('should return error if order not found', async () => {
      mockOrderRepository.findById.mockResolvedValue(null);

      const result = await executionService.executeOrder('non-existent-id');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Order not found');
    });
  });

  describe('retryOrder', () => {
    it('should retry order with exponential backoff', async () => {
      const orderId = 'test-order-id';
      const mockOrder = {
        id: orderId,
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        status: OrderStatus.FAILED,
        retryCount: 1,
      };

      const mockQuote = {
        provider: 'meteora' as any,
        price: 1.5,
        amountOut: 149.7,
        fee: 0.002,
        liquidity: 800000,
      };

      const mockSwapResult = {
        txHash: '0xabcdef1234567890',
        executedPrice: 1.5,
      };

      mockOrderRepository.findById.mockResolvedValue(mockOrder as any);
      mockDexRouter.getBestQuote.mockResolvedValue(mockQuote);
      mockDexRouter.executeSwap.mockResolvedValue(mockSwapResult);
      mockOrderRepository.updateStatus.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.CONFIRMED,
      } as any);

      const startTime = Date.now();
      const result = await executionService.retryOrder(orderId);
      const duration = Date.now() - startTime;

      expect(result.success).toBe(true);
      // Should have exponential backoff (2^1 = 2 seconds)
      expect(duration).toBeGreaterThanOrEqual(2000);
      expect(mockOrderRepository.updateStatus).toHaveBeenCalledWith(
        orderId,
        OrderStatus.PENDING,
        expect.objectContaining({
          retryCount: 2,
        })
      );
    });

    it('should not retry if max attempts exceeded', async () => {
      const orderId = 'test-order-id';
      const mockOrder = {
        id: orderId,
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        status: OrderStatus.FAILED,
        retryCount: 3,
      };

      mockOrderRepository.findById.mockResolvedValue(mockOrder as any);

      const result = await executionService.retryOrder(orderId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Max retry attempts exceeded');
    });
  });
});

