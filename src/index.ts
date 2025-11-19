import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import websocket from '@fastify/websocket';
import dotenv from 'dotenv';
import { getPostgresPool } from './config/database';
import { ordersRoutes } from './routes/orders.routes';
import { closeQueue } from './queue/order.queue';
import { closeConnections } from './config/database';
import { logger } from './utils/logger';
import { readFileSync } from 'fs';
import { join } from 'path';

// Load environment variables
dotenv.config();

// Initialize database
async function initializeDatabase() {
  const pool = getPostgresPool();
  
  try {
    // Read and execute migration
    // Try both paths: development (src/) and production (dist/)
    const fs = require('fs');
    let migrationPath = join(process.cwd(), 'src/database/migrations/001_create_orders_table.sql');
    if (!fs.existsSync(migrationPath)) {
      migrationPath = join(process.cwd(), 'dist/database/migrations/001_create_orders_table.sql');
    }
    
    const migrationSQL = readFileSync(migrationPath, 'utf-8');
    
    await pool.query(migrationSQL);
    logger.info('Database initialized successfully');
  } catch (error: any) {
    // Table might already exist, which is fine
    if (error.code === '42P07') {
      logger.info('Database tables already exist');
    } else {
      logger.error('Error initializing database:', error);
      throw error;
    }
  }
}

// Create Fastify instance
const fastify = Fastify({
  logger: logger,
  requestIdLogLabel: 'reqId',
  genReqId: () => {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  },
});

// Register plugins
async function buildServer() {
  await fastify.register(helmet, {
    contentSecurityPolicy: false, // Allow WebSocket connections
  });

  await fastify.register(cors, {
    origin: true,
    credentials: true,
  });

  await fastify.register(websocket);

  // Health check endpoint
  fastify.get('/health', async (_request, reply) => {
    return reply.send({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  });

  // Register routes
  await fastify.register(ordersRoutes, { prefix: '/api/orders' });

  return fastify;
}

// Start server
async function start() {
  try {
    // Initialize database
    await initializeDatabase();

    // Build server
    const server = await buildServer();

    // Start listening
    const port = parseInt(process.env.PORT || '3000');
    const host = process.env.HOST || '0.0.0.0';

    await server.listen({ port, host });
    logger.info(`Server listening on http://${host}:${port}`);
  } catch (error) {
    logger.error('Error starting server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown() {
  logger.info('Shutting down gracefully...');

  try {
    await fastify.close();
    await closeQueue();
    await closeConnections();
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
}

// Handle shutdown signals
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Handle uncaught errors
process.on('unhandledRejection', (reason: unknown, promise: Promise<unknown>) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught Exception:', error);
  shutdown();
});

// Start the server
start();

