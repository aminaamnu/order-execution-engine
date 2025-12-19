# Order Execution Engine

A professional order execution engine that processes market orders with DEX routing and real-time WebSocket status updates. The system routes orders to the best DEX (Raydium or Meteora) based on price and liquidity comparison.

## 🔗 Links

- **GitHub Repository**: [https://github.com/aminaamnu/order-execution-engine](https://github.com/aminaamnu/order-execution-engine)
- **README File**: [https://github.com/aminaamnu/order-execution-engine/blob/main/README.md](https://github.com/aminaamnu/order-execution-engine/blob/main/README.md)
- **Demo Video**: [https://youtu.be/e98wNvk5UpA](#) *(https://youtu.be/e98wNvk5UpA)*

## 🎯 Order Type Choice: Market Orders

**Why Market Orders?**

I chose **Market Orders** as the primary order type because:

1. **Immediate Execution**: Market orders execute immediately at the best available price, making them ideal for demonstrating the DEX routing logic and real-time status updates
2. **Simplest to Extend**: The architecture is designed to easily extend to Limit and Sniper orders:
   - **Limit Orders**: Add price monitoring service that checks if market price reaches limit price before routing
   - **Sniper Orders**: Add token launch detection service that triggers execution on new token listings
3. **Best for DEX Routing Demo**: Market orders showcase the core value proposition - automatically finding the best execution venue across multiple DEXs

**Extension Strategy**: The same engine can support Limit and Sniper orders by adding:
- **Limit Orders**: Price watcher service that monitors market prices and triggers routing when limit is reached
- **Sniper Orders**: Token launch detection service that monitors new pool creation and executes immediately on launch

## 🏗️ Architecture

```
┌─────────────┐
│   Client    │
└──────┬──────┘
       │ HTTP POST /api/orders/execute
       ▼
┌─────────────────┐
│  Fastify API    │
└──────┬──────────┘
       │
       ├──► Order Execution Service
       │         │
       │         ├──► DEX Router Service
       │         │         ├──► Raydium Quote
       │         │         └──► Meteora Quote
       │         │
       │         └──► Order Repository (PostgreSQL)
       │
       ├──► BullMQ Queue (Redis)
       │         │
       │         └──► Worker (10 concurrent)
       │
       └──► WebSocket Handler
                 │
                 └──► Redis Pub/Sub
```

## 🚀 Features

- ✅ **Market Order Execution**: Immediate execution at best available price
- ✅ **DEX Routing**: Automatically compares Raydium and Meteora quotes and routes to best venue
- ✅ **WebSocket Status Updates**: Real-time order status streaming (pending → routing → building → submitted → confirmed)
- ✅ **Queue Management**: BullMQ queue with 10 concurrent workers, 100 orders/minute rate limit
- ✅ **Retry Logic**: Exponential back-off retry (≤3 attempts) with failure tracking
- ✅ **Slippage Protection**: Configurable slippage tolerance for order execution
- ✅ **Order History**: PostgreSQL persistence for all orders
- ✅ **Mock DEX Implementation**: Realistic simulation of DEX responses with 2-3 second execution delays

## 📋 Prerequisites

- Node.js 18+ 
- PostgreSQL 12+
- Redis 6+
- npm or yarn

## 🛠️ Installation

1. **Clone the repository**
```bash
git clone <repository-url>
cd order-execution-engine
```

2. **Install dependencies**
```bash
npm install
```

3. **Set up environment variables**
```bash
cp .env.example .env
```

Edit `.env` with your configuration:
```env
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/order_engine
REDIS_HOST=localhost
REDIS_PORT=6379
QUEUE_CONCURRENCY=10
ORDERS_PER_MINUTE=100
LOG_LEVEL=info
```

4. **Set up PostgreSQL database**
```bash
# Create database
createdb order_engine

# Or using psql
psql -U postgres
CREATE DATABASE order_engine;
```

5. **Start Redis**
```bash
# Using Docker
docker run -d -p 6379:6379 redis:latest

# Or using local Redis
redis-server
```

6. **Run database migrations**
The migrations run automatically on server start, or you can run manually:
```bash
psql -U postgres -d order_engine -f src/database/migrations/001_create_orders_table.sql
```

7. **Build and start the server**
```bash
# Development mode
npm run dev

# Production mode
npm run build
npm start
```

The server will start on `http://localhost:3000`

## 📡 API Endpoints

### POST /api/orders/execute

Submit a new order for execution.

**Request Body:**
```json
{
  "type": "market",
  "tokenIn": "SOL",
  "tokenOut": "USDC",
  "amountIn": 100,
  "slippageTolerance": 0.01,
  "userId": "user123"
}
```

**Response:**
```json
{
  "success": true,
  "orderId": "550e8400-e29b-41d4-a716-446655440000",
  "message": "Order created and queued for execution"
}
```

### GET /api/orders/:orderId/status

Get the current status of an order.

**Response:**
```json
{
  "success": true,
  "order": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "type": "market",
    "tokenIn": "SOL",
    "tokenOut": "USDC",
    "amountIn": 100,
    "status": "confirmed",
    "dexProvider": "raydium",
    "executedPrice": 1.5,
    "txHash": "0x1234567890abcdef...",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:05.000Z"
  }
}
```

### WebSocket /api/orders/:orderId/updates

Connect via WebSocket for real-time order status updates.

**Connection:**
```javascript
const ws = new WebSocket('ws://localhost:3000/api/orders/{orderId}/updates');

ws.onmessage = (event) => {
  const update = JSON.parse(event.data);
  console.log('Status:', update.status);
  // Status progression: pending → routing → building → submitted → confirmed
};
```

**WebSocket Messages:**
```json
{
  "type": "status_update",
  "orderId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "routing",
  "message": "Comparing DEX prices...",
  "timestamp": "2024-01-01T00:00:01.000Z"
}
```

## 🧪 Testing

Run the test suite:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

The test suite includes:
- ✅ Unit tests for DEX router logic
- ✅ Unit tests for order execution service
- ✅ Unit tests for queue behavior
- ✅ Unit tests for WebSocket lifecycle
- ✅ Integration tests for full order execution flow
- ✅ API endpoint tests

**Test Coverage:**
- DEX Router Service: Quote comparison, best quote selection, swap execution
- Order Execution Service: Order creation, execution flow, retry logic
- Queue System: Job processing, rate limiting
- WebSocket Handler: Connection management, status broadcasting
- API Routes: Request validation, error handling

## 📦 Project Structure

```
order-execution-engine/
├── src/
│   ├── config/           # Database and Redis configuration
│   ├── database/         # Database migrations
│   ├── repositories/     # Data access layer
│   ├── services/         # Business logic
│   │   ├── dex-router.service.ts      # DEX routing logic
│   │   └── order-execution.service.ts # Order execution
│   ├── queue/            # BullMQ queue configuration
│   ├── routes/           # API routes
│   ├── types/            # TypeScript type definitions
│   ├── utils/            # Utilities (logger, etc.)
│   ├── websocket/        # WebSocket handlers
│   └── index.ts          # Application entry point
├── tests/                # Test files
├── package.json
├── tsconfig.json
└── README.md
```

## 🔄 Order Execution Flow

1. **Order Submission**: Client POSTs order to `/api/orders/execute`
2. **Order Creation**: System creates order record with `pending` status
3. **Queue Addition**: Order added to BullMQ queue for processing
4. **DEX Routing**: Worker fetches quotes from both Raydium and Meteora
5. **Best Quote Selection**: System compares quotes (70% price, 30% liquidity) and selects best DEX
6. **Transaction Building**: System builds swap transaction for selected DEX
7. **Execution**: Transaction submitted to network (simulated with 2-3s delay)
8. **Confirmation**: Order status updated to `confirmed` with txHash
9. **Status Updates**: All status changes broadcast via WebSocket and Redis Pub/Sub

## 🎛️ Configuration

### Queue Settings
- **Concurrency**: 10 concurrent orders (configurable via `QUEUE_CONCURRENCY`)
- **Rate Limit**: 100 orders per minute (configurable via `ORDERS_PER_MINUTE`)
- **Retry Policy**: Exponential back-off, max 3 attempts

### DEX Router Settings
- **Raydium Fee**: 0.3% (0.003)
- **Meteora Fee**: 0.2% (0.002)
- **Quote Selection**: 70% price weight, 30% liquidity weight
- **Execution Delay**: 2-3 seconds (simulated)

## 🚢 Deployment

### Environment Variables for Production
```env
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://user:password@host:5432/order_engine
REDIS_HOST=your-redis-host
REDIS_PORT=6379
REDIS_PASSWORD=your-redis-password
LOG_LEVEL=info
```

### Build for Production
```bash
npm run build
npm start
```

### Docker Deployment (Optional)
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist ./dist
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

## 📊 Monitoring

- **Health Check**: `GET /health` - Returns server status and uptime
- **Order Status**: Query order status via REST API or WebSocket
- **Queue Metrics**: Monitor BullMQ queue via Redis commands
- **Logs**: Structured logging with Pino (JSON in production, pretty in development)

## 🔧 Troubleshooting

### Database Connection Issues
- Verify PostgreSQL is running: `pg_isready`
- Check `DATABASE_URL` in `.env`
- Ensure database exists: `psql -l | grep order_engine`

### Redis Connection Issues
- Verify Redis is running: `redis-cli ping`
- Check Redis host/port in `.env`
- Test connection: `redis-cli -h localhost -p 6379`

### Queue Not Processing
- Check Redis connection
- Verify worker is running (check logs)
- Check queue concurrency settings

## 📝 API Documentation

Import the Postman collection (`postman_collection.json`) into Postman or Insomnia for easy API testing.

## 🎥 Demo Video

**YouTube Video**: [Watch the Demo](https://youtube.com/watch?v=YOUR_VIDEO_ID) *(Replace with your actual video link)*

The demo video demonstrates:
- ✅ Order submission via POST endpoint
- ✅ WebSocket status updates (pending → routing → building → submitted → confirmed)
- ✅ Concurrent order processing (3-5 orders simultaneously)
- ✅ DEX routing decisions shown in logs/console

**📹 Video Guide**: See `VIDEO_GUIDE.md` for detailed instructions on creating the demo video, including helper scripts for submitting multiple orders.
- ✅ Queue processing multiple orders
- ✅ Design decisions and architecture overview

## 📄 License

MIT

## 👥 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 🙏 Acknowledgments

- Fastify for the web framework
- BullMQ for queue management
- PostgreSQL for data persistence
- Redis for caching and pub/sub

---

**Note**: This is a mock implementation focusing on architecture and flow. For production use with real DEX execution, integrate actual Raydium and Meteora SDKs as outlined in the task requirements.
