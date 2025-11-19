import { OrderRepository } from '../order.repository';
import { OrderType, OrderStatus, DexProvider } from '../../types/order';
import { Pool } from 'pg';

// Mock pg Pool
jest.mock('pg', () => ({
  Pool: jest.fn(),
}));

jest.mock('../../config/database', () => ({
  getPostgresPool: jest.fn(() => ({
    query: jest.fn(),
  })),
}));

describe('OrderRepository', () => {
  let repository: OrderRepository;
  let mockPool: jest.Mocked<Pool>;

  beforeEach(() => {
    mockPool = {
      query: jest.fn(),
    } as any;

    (Pool as jest.Mock).mockImplementation(() => mockPool);
    repository = new OrderRepository();
  });

  describe('create', () => {
    it('should create a new order', async () => {
      const order = {
        id: 'test-id',
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        status: OrderStatus.PENDING,
        retryCount: 0,
      };

      const mockRow = {
        id: 'test-id',
        userId: null,
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: '100',
        amountOut: null,
        status: OrderStatus.PENDING,
        dexProvider: null,
        executedPrice: null,
        txHash: null,
        error: null,
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPool.query.mockResolvedValue({ rows: [mockRow] } as any);

      const result = await repository.create(order);

      expect(mockPool.query).toHaveBeenCalled();
      expect(result.id).toBe('test-id');
      expect(result.type).toBe(OrderType.MARKET);
    });
  });

  describe('findById', () => {
    it('should find order by id', async () => {
      const mockRow = {
        id: 'test-id',
        userId: null,
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: '100',
        amountOut: null,
        status: OrderStatus.PENDING,
        dexProvider: null,
        executedPrice: null,
        txHash: null,
        error: null,
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPool.query.mockResolvedValue({ rows: [mockRow] } as any);

      const result = await repository.findById('test-id');

      expect(result).not.toBeNull();
      expect(result?.id).toBe('test-id');
    });

    it('should return null if order not found', async () => {
      mockPool.query.mockResolvedValue({ rows: [] } as any);

      const result = await repository.findById('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('updateStatus', () => {
    it('should update order status', async () => {
      const mockRow = {
        id: 'test-id',
        userId: null,
        type: OrderType.MARKET,
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: '100',
        amountOut: '150',
        status: OrderStatus.CONFIRMED,
        dexProvider: DexProvider.RAYDIUM,
        executedPrice: '1.5',
        txHash: '0x123',
        error: null,
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPool.query.mockResolvedValue({ rows: [mockRow] } as any);

      const result = await repository.updateStatus(
        'test-id',
        OrderStatus.CONFIRMED,
        {
          dexProvider: DexProvider.RAYDIUM,
          executedPrice: 1.5,
          txHash: '0x123',
          amountOut: 150,
        }
      );

      expect(mockPool.query).toHaveBeenCalled();
      expect(result.status).toBe(OrderStatus.CONFIRMED);
      expect(result.dexProvider).toBe(DexProvider.RAYDIUM);
    });
  });
});

