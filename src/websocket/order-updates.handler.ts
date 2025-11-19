import { SocketStream } from '@fastify/websocket';
import { getRedisSubscriber } from '../config/database';
import { OrderStatusUpdate } from '../types/order';

export class OrderUpdatesHandler {
  private connections: Map<string, { stream: SocketStream; orderId: string }> = new Map();
  private redisSubscriber: ReturnType<typeof getRedisSubscriber>;

  constructor() {
    this.redisSubscriber = getRedisSubscriber();
    this.setupRedisSubscription();
  }

  /**
   * Handle new WebSocket connection
   */
  handleConnection(connection: SocketStream, orderId: string): void {
    const connectionId = `${orderId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.connections.set(connectionId, { stream: connection, orderId });

    // Send initial connection confirmation
    connection.socket.send(JSON.stringify({
      type: 'connected',
      orderId,
      message: 'WebSocket connection established',
      timestamp: new Date().toISOString(),
    }));

    // Handle connection close
    connection.socket.on('close', () => {
      this.connections.delete(connectionId);
    });

    // Handle errors
    connection.socket.on('error', (error) => {
      console.error(`WebSocket error for order ${orderId}:`, error);
      this.connections.delete(connectionId);
    });

    // Handle ping/pong for keepalive
    connection.socket.on('ping', () => {
      connection.socket.pong();
    });
  }

  /**
   * Setup Redis subscription for order updates
   */
  private setupRedisSubscription(): void {
    this.redisSubscriber.subscribe('order:updates', (err) => {
      if (err) {
        console.error('Failed to subscribe to order:updates channel:', err);
      } else {
        console.log('Subscribed to order:updates channel');
      }
    });

    this.redisSubscriber.on('message', (channel, message) => {
      if (channel === 'order:updates') {
        try {
          const update: OrderStatusUpdate = JSON.parse(message);
          this.broadcastUpdate(update);
        } catch (error) {
          console.error('Error parsing order update:', error);
        }
      }
    });
  }

  /**
   * Broadcast update to connections for the specific order
   */
  private broadcastUpdate(update: OrderStatusUpdate): void {
    const message = JSON.stringify({
      type: 'status_update',
      ...update,
      timestamp: new Date().toISOString(),
    });

    // Send only to connections for this specific order
    this.connections.forEach((conn, connectionId) => {
      if (conn.orderId === update.orderId) {
        try {
          if (conn.stream.socket.readyState === 1) { // WebSocket.OPEN
            conn.stream.socket.send(message);
          } else {
            // Remove closed connections
            this.connections.delete(connectionId);
          }
        } catch (error) {
          console.error(`Error sending update to connection ${connectionId}:`, error);
          this.connections.delete(connectionId);
        }
      }
    });
  }

  /**
   * Send update to specific order connection
   */
  sendUpdateToOrder(orderId: string, update: OrderStatusUpdate): void {
    const message = JSON.stringify({
      type: 'status_update',
      ...update,
      timestamp: new Date().toISOString(),
    });

    this.connections.forEach((conn, connectionId) => {
      if (conn.orderId === orderId) {
        try {
          if (conn.stream.socket.readyState === 1) {
            conn.stream.socket.send(message);
          }
        } catch (error) {
          console.error(`Error sending update to order ${orderId}:`, error);
        }
      }
    });
  }

  /**
   * Close all connections
   */
  closeAllConnections(): void {
    this.connections.forEach((conn) => {
      try {
        conn.stream.socket.close();
      } catch (error) {
        console.error('Error closing connection:', error);
      }
    });
    this.connections.clear();
  }
}

// Singleton instance
export const orderUpdatesHandler = new OrderUpdatesHandler();

