import { Pool } from 'pg';
import { getPostgresPool } from '../config/database';
import { Order, OrderStatus, DexProvider } from '../types/order';

export class OrderRepository {
  private pool: Pool;

  constructor() {
    this.pool = getPostgresPool();
  }

  async create(order: Omit<Order, 'createdAt' | 'updatedAt'>): Promise<Order> {
    const query = `
      INSERT INTO orders (
        id, user_id, type, token_in, token_out, amount_in, 
        amount_out, status, dex_provider, executed_price, 
        tx_hash, error, retry_count
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING id, user_id as "userId", type, token_in as "tokenIn", 
        token_out as "tokenOut", amount_in as "amountIn", 
        amount_out as "amountOut", status, dex_provider as "dexProvider",
        executed_price as "executedPrice", tx_hash as "txHash", error,
        retry_count as "retryCount", created_at as "createdAt", 
        updated_at as "updatedAt"
    `;

    const values = [
      order.id,
      order.userId || null,
      order.type,
      order.tokenIn,
      order.tokenOut,
      order.amountIn.toString(),
      order.amountOut?.toString() || null,
      order.status,
      order.dexProvider || null,
      order.executedPrice?.toString() || null,
      order.txHash || null,
      order.error || null,
      order.retryCount || 0,
    ];

    const result = await this.pool.query(query, values);
    return this.mapRowToOrder(result.rows[0]);
  }

  async findById(id: string): Promise<Order | null> {
    const query = `
      SELECT id, user_id as "userId", type, token_in as "tokenIn", 
        token_out as "tokenOut", amount_in as "amountIn", 
        amount_out as "amountOut", status, dex_provider as "dexProvider",
        executed_price as "executedPrice", tx_hash as "txHash", error,
        retry_count as "retryCount", created_at as "createdAt", 
        updated_at as "updatedAt"
      FROM orders
      WHERE id = $1
    `;

    const result = await this.pool.query(query, [id]);
    
    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRowToOrder(result.rows[0]);
  }

  async updateStatus(
    id: string,
    status: OrderStatus,
    updates?: {
      dexProvider?: DexProvider;
      executedPrice?: number;
      txHash?: string;
      error?: string;
      amountOut?: number;
      retryCount?: number;
    }
  ): Promise<Order> {
    const updateFields: string[] = ['status = $2'];
    const values: any[] = [id, status];
    let paramIndex = 3;

    if (updates?.dexProvider) {
      updateFields.push(`dex_provider = $${paramIndex++}`);
      values.push(updates.dexProvider);
    }

    if (updates?.executedPrice !== undefined) {
      updateFields.push(`executed_price = $${paramIndex++}`);
      values.push(updates.executedPrice.toString());
    }

    if (updates?.txHash) {
      updateFields.push(`tx_hash = $${paramIndex++}`);
      values.push(updates.txHash);
    }

    if (updates?.error) {
      updateFields.push(`error = $${paramIndex++}`);
      values.push(updates.error);
    }

    if (updates?.amountOut !== undefined) {
      updateFields.push(`amount_out = $${paramIndex++}`);
      values.push(updates.amountOut.toString());
    }

    if (updates?.retryCount !== undefined) {
      updateFields.push(`retry_count = $${paramIndex++}`);
      values.push(updates.retryCount);
    }

    const query = `
      UPDATE orders
      SET ${updateFields.join(', ')}
      WHERE id = $1
      RETURNING id, user_id as "userId", type, token_in as "tokenIn", 
        token_out as "tokenOut", amount_in as "amountIn", 
        amount_out as "amountOut", status, dex_provider as "dexProvider",
        executed_price as "executedPrice", tx_hash as "txHash", error,
        retry_count as "retryCount", created_at as "createdAt", 
        updated_at as "updatedAt"
    `;

    const result = await this.pool.query(query, values);
    return this.mapRowToOrder(result.rows[0]);
  }

  async findByStatus(status: OrderStatus, limit: number = 100): Promise<Order[]> {
    const query = `
      SELECT id, user_id as "userId", type, token_in as "tokenIn", 
        token_out as "tokenOut", amount_in as "amountIn", 
        amount_out as "amountOut", status, dex_provider as "dexProvider",
        executed_price as "executedPrice", tx_hash as "txHash", error,
        retry_count as "retryCount", created_at as "createdAt", 
        updated_at as "updatedAt"
      FROM orders
      WHERE status = $1
      ORDER BY created_at DESC
      LIMIT $2
    `;

    const result = await this.pool.query(query, [status, limit]);
    return result.rows.map(row => this.mapRowToOrder(row));
  }

  private mapRowToOrder(row: any): Order {
    return {
      id: row.id,
      userId: row.userId,
      type: row.type,
      tokenIn: row.tokenIn,
      tokenOut: row.tokenOut,
      amountIn: parseFloat(row.amountIn),
      amountOut: row.amountOut ? parseFloat(row.amountOut) : undefined,
      status: row.status,
      dexProvider: row.dexProvider,
      executedPrice: row.executedPrice ? parseFloat(row.executedPrice) : undefined,
      txHash: row.txHash,
      error: row.error,
      retryCount: row.retryCount || 0,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}

