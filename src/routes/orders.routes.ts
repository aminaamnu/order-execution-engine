import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { OrderExecutionService } from '../services/order-execution.service';
import { orderQueue } from '../queue/order.queue';
import { orderUpdatesHandler } from '../websocket/order-updates.handler';
import { OrderType } from '../types/order';

// Validation schemas
const orderRequestSchema = z.object({
  type: z.enum(['market', 'limit', 'sniper']),
  tokenIn: z.string().min(1),
  tokenOut: z.string().min(1),
  amountIn: z.number().positive(),
  slippageTolerance: z.number().min(0).max(1).optional().default(0.01),
  userId: z.string().optional(),
});

const orderIdParamSchema = z.object({
  orderId: z.string().uuid(),
});

export async function ordersRoutes(fastify: FastifyInstance) {
  const executionService = new OrderExecutionService();

  /**
   * POST /api/orders/execute
   * Submit a new order for execution
   * Returns orderId and upgrades connection to WebSocket for status updates
   */
  fastify.post(
    '/execute',
    {
      schema: {
        description: 'Submit a new order for execution',
        tags: ['orders'],
        body: {
          type: 'object',
          required: ['type', 'tokenIn', 'tokenOut', 'amountIn'],
          properties: {
            type: {
              type: 'string',
              enum: ['market', 'limit', 'sniper'],
            },
            tokenIn: { type: 'string' },
            tokenOut: { type: 'string' },
            amountIn: { type: 'number' },
            slippageTolerance: { type: 'number', minimum: 0, maximum: 1 },
            userId: { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              orderId: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        // Validate request body
        const body = orderRequestSchema.parse(request.body);

        // Create order
        const order = await executionService.createOrder({
          type: body.type as OrderType,
          tokenIn: body.tokenIn,
          tokenOut: body.tokenOut,
          amountIn: body.amountIn,
          slippageTolerance: body.slippageTolerance,
          userId: body.userId,
        });

        // Add order to queue
        await orderQueue.add('execute-order', {
          orderId: order.id,
          slippageTolerance: body.slippageTolerance,
        }, {
          jobId: order.id, // Use orderId as jobId for idempotency
        });

        // Check if client wants WebSocket upgrade
        const upgradeHeader = request.headers.upgrade;
        if (upgradeHeader && upgradeHeader.toLowerCase() === 'websocket') {
          // WebSocket upgrade will be handled by the WebSocket route
          return reply.send({
            success: true,
            orderId: order.id,
            message: 'Order created. Upgrade to WebSocket for status updates.',
          });
        }

        return reply.send({
          success: true,
          orderId: order.id,
          message: 'Order created and queued for execution',
        });
      } catch (error: any) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            success: false,
            error: 'Validation error',
            details: error.errors,
          });
        }

        console.error('Error creating order:', error);
        return reply.status(500).send({
          success: false,
          error: error.message || 'Internal server error',
        });
      }
    }
  );

  /**
   * GET /api/orders/:orderId/status
   * Get current status of an order
   */
  fastify.get(
    '/:orderId/status',
    {
      schema: {
        description: 'Get order status',
        tags: ['orders'],
        params: {
          type: 'object',
          properties: {
            orderId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const params = orderIdParamSchema.parse(request.params);
        const order = await executionService.getOrder(params.orderId);

        if (!order) {
          return reply.status(404).send({
            success: false,
            error: 'Order not found',
          });
        }

        return reply.send({
          success: true,
          order,
        });
      } catch (error: any) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            success: false,
            error: 'Invalid orderId',
          });
        }

        return reply.status(500).send({
          success: false,
          error: error.message || 'Internal server error',
        });
      }
    }
  );

  /**
   * WebSocket /api/orders/:orderId/updates
   * WebSocket connection for real-time order status updates
   */
  fastify.get(
    '/:orderId/updates',
    { websocket: true },
    (connection: any, request: FastifyRequest) => {
      try {
        const params = orderIdParamSchema.parse(request.params);
        orderUpdatesHandler.handleConnection(connection, params.orderId);
      } catch (error: any) {
        connection.socket.close(1008, 'Invalid orderId');
      }
    }
  );
}

