import { Pool } from 'pg';
import Redis from 'ioredis';

let pgPool: Pool | null = null;
let redisClient: Redis | null = null;
let redisSubscriber: Redis | null = null;

export function getPostgresPool(): Pool {
  if (!pgPool) {
    const connectionString = process.env.DATABASE_URL || 
      `postgresql://postgres:postgres@localhost:5432/order_engine`;
    
    pgPool = new Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000, // Increased to 10 seconds
    });

    pgPool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL client', err);
    });
  }

  return pgPool;
}

export function getRedisClient(): Redis {
  if (!redisClient) {
    redisClient = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD || undefined,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    });

    redisClient.on('error', (err) => {
      console.error('Redis Client Error', err);
    });
  }

  return redisClient;
}

export function getRedisSubscriber(): Redis {
  if (!redisSubscriber) {
    redisSubscriber = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD || undefined,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    });

    redisSubscriber.on('error', (err) => {
      console.error('Redis Subscriber Error', err);
    });
  }

  return redisSubscriber;
}

export async function closeConnections(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
  
  if (redisSubscriber) {
    await redisSubscriber.quit();
    redisSubscriber = null;
  }
}

