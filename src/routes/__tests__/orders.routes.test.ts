import Fastify from 'fastify';
import { ordersRoutes } from '../orders.routes';
import { OrderExecutionService } from '../../services/order-execution.service';
import { orderQueue } from '../../queue/order.queue';
import { OrderType, OrderStatus } from '../../types/order';

// Mock dependencies
jest.mock('../../services/order-execution.service');
jest.mock('../../queue/order.queue', () => ({
  orderQueue: {
    add: jest.fn(),
  },
}));

describe('Orders Routes', () => {
  let app: any;

  beforeEach(async () => {
    app = Fastify();
    await app.register(ordersRoutes, { prefix: '/api/orders' });
    await app.ready();
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/orders/execute', () => {
    it('should create and queue an order successfully', async () => {
      const mockOrder = {
        id: 'test-order-id',
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        status: OrderStatus.PENDING,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (OrderExecutionService.prototype.createOrder as jest.Mock).mockResolvedValue(mockOrder);
      (orderQueue.add as jest.Mock).mockResolvedValue({});

      const response = await app.inject({
        method: 'POST',
        url: '/api/orders/execute',
        payload: {
          type: 'market',
          tokenIn: 'SOL',
          tokenOut: 'USDC',
          amountIn: 100,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.orderId).toBe('test-order-id');
      expect(OrderExecutionService.prototype.createOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          type: OrderType.MARKET,
          tokenIn: 'SOL',
          tokenOut: 'USDC',
          amountIn: 100,
        })
      );
      expect(orderQueue.add).toHaveBeenCalled();
    });

    it('should validate request body', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/orders/execute',
        payload: {
          type: 'market',
          // Missing required fields
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(false);
    });

    it('should reject invalid order types', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/orders/execute',
        payload: {
          type: 'invalid-type',
          tokenIn: 'SOL',
          tokenOut: 'USDC',
          amountIn: 100,
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should handle service errors', async () => {
      (OrderExecutionService.prototype.createOrder as jest.Mock).mockRejectedValue(
        new Error('Service error')
      );

      const response = await app.inject({
        method: 'POST',
        url: '/api/orders/execute',
        payload: {
          type: 'market',
          tokenIn: 'SOL',
          tokenOut: 'USDC',
          amountIn: 100,
        },
      });

      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(false);
    });
  });

  describe('GET /api/orders/:orderId/status', () => {
    it('should return order status', async () => {
      const mockOrder = {
        id: 'test-order-id',
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        status: OrderStatus.CONFIRMED,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (OrderExecutionService.prototype.getOrder as jest.Mock).mockResolvedValue(mockOrder);

      const response = await app.inject({
        method: 'GET',
        url: '/api/orders/test-order-id/status',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.order.id).toBe('test-order-id');
      expect(body.order.status).toBe(OrderStatus.CONFIRMED);
    });

    it('should return 404 for non-existent order', async () => {
      (OrderExecutionService.prototype.getOrder as jest.Mock).mockResolvedValue(null);

      const response = await app.inject({
        method: 'GET',
        url: '/api/orders/non-existent-id/status',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Order not found');
    });

    it('should validate orderId format', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/orders/invalid-uuid/status',
      });

      expect(response.statusCode).toBe(400);
    });
  });
});

