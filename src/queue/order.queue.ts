import { Queue, Worker, QueueEvents } from 'bullmq';
import { getRedisClient } from '../config/database';
import { OrderExecutionService } from '../services/order-execution.service';
import { OrderStatus } from '../types/order';

const redisConnection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
};

// Queue configuration
const QUEUE_NAME = 'order-execution';
const CONCURRENCY = parseInt(process.env.QUEUE_CONCURRENCY || '10');
const ORDERS_PER_MINUTE = parseInt(process.env.ORDERS_PER_MINUTE || '100');

// Create queue
export const orderQueue = new Queue(QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000, // Start with 2 seconds
    },
    removeOnComplete: {
      age: 3600, // Keep completed jobs for 1 hour
      count: 1000, // Keep last 1000 jobs
    },
    removeOnFail: {
      age: 86400, // Keep failed jobs for 24 hours
    },
  },
});

// Rate limiter: 100 orders per minute
const rateLimiter = {
  max: ORDERS_PER_MINUTE,
  duration: 60000, // 1 minute
};

// Create worker
export const orderWorker = new Worker(
  QUEUE_NAME,
  async (job) => {
    const { orderId, slippageTolerance } = job.data;
    const executionService = new OrderExecutionService();

    // Execute order
    const result = await executionService.executeOrder(orderId, slippageTolerance);

    if (!result.success) {
      // If execution failed and we haven't exceeded retry limit, throw error to trigger retry
      const order = await executionService.getOrder(orderId);
      if (order && (order.retryCount || 0) < 3) {
        throw new Error(result.error || 'Order execution failed');
      }
    }

    return result;
  },
  {
    connection: redisConnection,
    concurrency: CONCURRENCY,
    limiter: rateLimiter,
  }
);

// Queue events for monitoring
export const queueEvents = new QueueEvents(QUEUE_NAME, {
  connection: redisConnection,
});

// Worker event handlers
orderWorker.on('completed', (job) => {
  console.log(`Order ${job.data.orderId} completed successfully`);
});

orderWorker.on('failed', (job, err) => {
  console.error(`Order ${job?.data?.orderId} failed:`, err.message);
});

orderWorker.on('error', (err) => {
  console.error('Worker error:', err);
});

// Graceful shutdown
export async function closeQueue(): Promise<void> {
  await orderWorker.close();
  await orderQueue.close();
  await queueEvents.close();
}

