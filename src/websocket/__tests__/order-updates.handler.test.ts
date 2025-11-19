import { OrderUpdatesHandler } from '../order-updates.handler';
import { OrderStatus, DexProvider } from '../../types/order';

describe('OrderUpdatesHandler', () => {
  let handler: OrderUpdatesHandler;
  let mockConnection: any;

  beforeEach(() => {
    // Mock Redis subscriber
    jest.mock('../../config/database', () => ({
      getRedisSubscriber: jest.fn(() => ({
        subscribe: jest.fn(),
        on: jest.fn(),
      })),
    }));
    
    handler = new OrderUpdatesHandler();
    mockConnection = {
      socket: {
        send: jest.fn(),
        on: jest.fn(),
        readyState: 1, // WebSocket.OPEN
        close: jest.fn(),
        pong: jest.fn(),
      },
    };
  });

  describe('handleConnection', () => {
    it('should handle new WebSocket connection', () => {
      handler.handleConnection(mockConnection, 'test-order-id');

      expect(mockConnection.socket.send).toHaveBeenCalledWith(
        expect.stringContaining('connected')
      );
    });

    it('should send initial connection confirmation', () => {
      handler.handleConnection(mockConnection, 'test-order-id');

      const sentMessage = JSON.parse(mockConnection.socket.send.mock.calls[0][0]);
      expect(sentMessage.type).toBe('connected');
      expect(sentMessage.orderId).toBe('test-order-id');
    });

    it('should register connection close handler', () => {
      handler.handleConnection(mockConnection, 'test-order-id');

      expect(mockConnection.socket.on).toHaveBeenCalledWith('close', expect.any(Function));
    });
  });

  describe('sendUpdateToOrder', () => {
    it('should send update to specific order connection', () => {
      handler.handleConnection(mockConnection, 'test-order-id');

      const update = {
        orderId: 'test-order-id',
        status: OrderStatus.CONFIRMED,
        txHash: '0x123',
      };

      handler.sendUpdateToOrder('test-order-id', update);

      expect(mockConnection.socket.send).toHaveBeenCalledWith(
        expect.stringContaining('status_update')
      );
    });

    it('should not send to closed connections', () => {
      mockConnection.socket.readyState = 3; // WebSocket.CLOSED
      handler.handleConnection(mockConnection, 'test-order-id');

      const update = {
        orderId: 'test-order-id',
        status: OrderStatus.CONFIRMED,
      };

      handler.sendUpdateToOrder('test-order-id', update);

      // Should not call send on closed connection
      const sendCalls = mockConnection.socket.send.mock.calls.filter(
        call => call[0].includes('status_update')
      );
      expect(sendCalls.length).toBe(0);
    });
  });

  describe('closeAllConnections', () => {
    it('should close all active connections', () => {
      handler.handleConnection(mockConnection, 'test-order-id');
      handler.closeAllConnections();

      expect(mockConnection.socket.close).toHaveBeenCalled();
    });
  });
});

