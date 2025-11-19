import { OrderExecutionService } from '../../services/order-execution.service';
import { DexRouterService } from '../../services/dex-router.service';
import { OrderType, OrderStatus, DexProvider } from '../../types/order';

describe('Order Execution Flow Integration', () => {
  let executionService: OrderExecutionService;
  let dexRouter: DexRouterService;

  beforeEach(() => {
    executionService = new OrderExecutionService();
    dexRouter = new DexRouterService();
  });

  it('should complete full order execution flow', async () => {
    // Create order
    const order = await executionService.createOrder({
      type: OrderType.MARKET,
      tokenIn: 'SOL',
      tokenOut: 'USDC',
      amountIn: 100,
    });

    expect(order.status).toBe(OrderStatus.PENDING);
    expect(order.id).toBeDefined();

    // Execute order
    const result = await executionService.executeOrder(order.id, 0.01);

    expect(result.success).toBe(true);
    expect(result.txHash).toBeDefined();
    expect(result.executedPrice).toBeGreaterThan(0);

    // Verify final order status
    const finalOrder = await executionService.getOrder(order.id);
    expect(finalOrder?.status).toBe(OrderStatus.CONFIRMED);
    expect(finalOrder?.txHash).toBeDefined();
    expect(finalOrder?.dexProvider).toBeDefined();
  });

  it('should handle DEX routing correctly', async () => {
    const bestQuote = await dexRouter.getBestQuote('SOL', 'USDC', 1000);

    expect([DexProvider.RAYDIUM, DexProvider.METEORA]).toContain(bestQuote.provider);
    expect(bestQuote.amountOut).toBeGreaterThan(0);
    expect(bestQuote.price).toBeGreaterThan(0);
  });

  it('should respect slippage tolerance', async () => {
    const slippageTolerance = 0.05; // 5%
    const order = await executionService.createOrder({
      type: OrderType.MARKET,
      tokenIn: 'SOL',
      tokenOut: 'USDC',
      amountIn: 100,
    });

    const result = await executionService.executeOrder(order.id, slippageTolerance);

    expect(result.success).toBe(true);
    
    const finalOrder = await executionService.getOrder(order.id);
    if (finalOrder?.executedPrice && finalOrder?.amountOut) {
      // Verify executed price is reasonable
      expect(finalOrder.executedPrice).toBeGreaterThan(0);
    }
  });

  it('should handle concurrent order creation', async () => {
    const orders = await Promise.all([
      executionService.createOrder({
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
      }),
      executionService.createOrder({
        type: OrderType.MARKET,
        tokenIn: 'USDC',
        tokenOut: 'SOL',
        amountIn: 150,
      }),
      executionService.createOrder({
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 200,
      }),
    ]);

    expect(orders).toHaveLength(3);
    orders.forEach(order => {
      expect(order.id).toBeDefined();
      expect(order.status).toBe(OrderStatus.PENDING);
    });
  });
});

