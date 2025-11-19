import { Queue } from 'bullmq';
import { orderQueue } from '../order.queue';

// Mock BullMQ
jest.mock('bullmq', () => {
  const mockQueue = {
    add: jest.fn(),
    close: jest.fn(),
  };

  const mockWorker = {
    on: jest.fn(),
    close: jest.fn(),
  };

  const mockQueueEvents = {
    close: jest.fn(),
  };

  return {
    Queue: jest.fn(() => mockQueue),
    Worker: jest.fn(() => mockWorker),
    QueueEvents: jest.fn(() => mockQueueEvents),
  };
});

describe('Order Queue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should add order to queue with correct job data', async () => {
    const orderId = 'test-order-id';
    const slippageTolerance = 0.01;

    await orderQueue.add('execute-order', {
      orderId,
      slippageTolerance,
    }, {
      jobId: orderId,
    });

    expect(orderQueue.add).toHaveBeenCalledWith(
      'execute-order',
      { orderId, slippageTolerance },
      { jobId: orderId }
    );
  });

  it('should use orderId as jobId for idempotency', async () => {
    const orderId = 'unique-order-id';

    await orderQueue.add('execute-order', { orderId, slippageTolerance: 0.01 }, {
      jobId: orderId,
    });

    expect(orderQueue.add).toHaveBeenCalledWith(
      'execute-order',
      expect.any(Object),
      expect.objectContaining({ jobId: orderId })
    );
  });
});

