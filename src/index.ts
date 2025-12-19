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
    // Test database connection first
    logger.info('Testing database connection...');
    await pool.query('SELECT NOW()');
    logger.info('Database connection successful');
    
    // Read and execute migration
    // Try both paths: development (src/) and production (dist/)
    const fs = require('fs');
    let migrationPath = join(process.cwd(), 'src/database/migrations/001_create_orders_table.sql');
    if (!fs.existsSync(migrationPath)) {
      migrationPath = join(process.cwd(), 'dist/database/migrations/001_create_orders_table.sql');
    }
    
    if (!fs.existsSync(migrationPath)) {
      throw new Error(`Migration file not found at ${migrationPath}`);
    }
    
    // Check if orders table already exists
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'orders'
      );
    `);
    
    if (tableCheck.rows[0].exists) {
      logger.info('Database tables already exist - migration already applied');
      return;
    }
    
    // Table doesn't exist, run migration
    const migrationSQL = readFileSync(migrationPath, 'utf-8');
    
    // Use a client to execute multiple statements
    const client = await pool.connect();
    try {
      // Execute the migration SQL using the client
      // Note: We'll execute it via psql-like approach by splitting intelligently
      // But first, let's try executing the whole thing - it might work for CREATE statements
      await client.query(migrationSQL);
      logger.info('Database initialized successfully');
    } catch (migrationError: any) {
      // If it's an "already exists" error, that's fine
      if (migrationError.code === '42P07' || migrationError.code === '42710') {
        logger.info('Database tables already exist - migration already applied');
      } else {
        // For syntax errors, try using docker exec to run the migration
        logger.warn('Direct SQL execution failed, trying alternative method...');
        throw migrationError;
      }
    } finally {
      client.release();
    }
  } catch (error: any) {
    // Table might already exist, which is fine
    if (error.code === '42P07') {
      logger.info('Database tables already exist');
    } else if (error.code === '3D000') {
      // Database does not exist
      logger.error('Database does not exist. Please create it first:');
      logger.error('  psql -U postgres -c "CREATE DATABASE order_engine;"');
      throw new Error('Database "order_engine" does not exist. Please create it first.');
    } else if (error.code === '28P01') {
      // Authentication failed
      logger.error('Database authentication failed. Check your DATABASE_URL in .env file');
      logger.error('Expected format: postgresql://username:password@host:port/database');
      throw new Error('Database authentication failed. Check your credentials.');
    } else if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      // Connection refused
      logger.error('Cannot connect to database. Make sure PostgreSQL is running.');
      logger.error('Check if Docker container is running: docker ps');
      throw new Error('Cannot connect to PostgreSQL. Make sure it is running.');
    } else {
      // Log error details more explicitly
      console.error('=== Database Initialization Error ===');
      console.error('Message:', error.message);
      console.error('Code:', error.code);
      console.error('Detail:', error.detail);
      console.error('Hint:', error.hint);
      if (error.stack) {
        console.error('Stack:', error.stack);
      }
      logger.error('Error initializing database:', {
        message: error.message,
        code: error.code,
        detail: error.detail,
        hint: error.hint,
      });
      throw error;
    }
  }
}

// Create Fastify instance
const fastify = Fastify({
  logger: {
    level: process.env.LOG_LEVEL || 'info',
    transport: process.env.NODE_ENV === 'development' ? {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'HH:MM:ss Z',
        ignore: 'pid,hostname',
      },
    } : undefined,
  },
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

    try {
      await server.listen({ port, host });
      logger.info(`Server listening on http://${host}:${port}`);
    } catch (listenError: any) {
      // Try with localhost if 0.0.0.0 fails (Windows issue)
      if (host === '0.0.0.0' && listenError.code !== 'EADDRINUSE') {
        logger.warn('Failed to bind to 0.0.0.0, trying localhost instead...');
        await server.listen({ port, host: 'localhost' });
        logger.info(`Server listening on http://localhost:${port}`);
      } else {
        throw listenError;
      }
    }
  } catch (error: any) {
    console.error('=== Server Startup Error ===');
    console.error('Message:', error.message);
    console.error('Code:', error.code);
    console.error('Stack:', error.stack);
    logger.error('Error starting server:', {
      message: error.message,
      code: error.code,
      stack: error.stack,
    });
    if (error.code === 'EADDRINUSE') {
      logger.error(`Port ${port} is already in use. Please stop the process using this port or change the PORT in .env`);
    }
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

