# Quick Start Guide

## Prerequisites Check

```bash
# Check Node.js version (need 18+)
node --version

# Check PostgreSQL
psql --version

# Check Redis
redis-cli --version
```

## 1. Install Dependencies

```bash
npm install
```

## 2. Start Services

### Start PostgreSQL
```bash
# Using Docker
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:latest

# Or use local PostgreSQL
# Make sure PostgreSQL is running
```

### Start Redis
```bash
# Using Docker
docker run -d -p 6379:6379 redis:latest

# Or use local Redis
redis-server
```

## 3. Configure Environment

```bash
cp .env.example .env
# Edit .env with your database and Redis settings
```

## 4. Setup Database

```bash
# Create database
createdb order_engine

# Run migrations
npm run setup:db
```

## 5. Start the Server

```bash
# Development mode (with hot reload)
npm run dev

# Production mode
npm run build
npm start
```

Server will start on `http://localhost:3000`

## 6. Test the API

### Submit an Order
```bash
node examples/submit-order.js
```

This will return an `orderId`. Use it for the next step.

### Connect to WebSocket for Updates
```bash
node examples/websocket-client.js <orderId>
```

### Check Order Status (REST API)
```bash
curl http://localhost:3000/api/orders/<orderId>/status
```

## Example Flow

1. **Submit Order:**
   ```bash
   node examples/submit-order.js
   # Returns: orderId = "550e8400-e29b-41d4-a716-446655440000"
   ```

2. **Watch Status Updates:**
   ```bash
   node examples/websocket-client.js 550e8400-e29b-41d4-a716-446655440000
   ```

3. **Expected Status Flow:**
   - `pending` → Order received and queued
   - `routing` → Comparing DEX prices
   - `building` → Creating transaction
   - `submitted` → Transaction sent to network
   - `confirmed` → Transaction successful (includes txHash)

## Testing

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage
```

## Troubleshooting

### Database Connection Error
- Verify PostgreSQL is running: `pg_isready`
- Check `DATABASE_URL` in `.env`
- Ensure database exists: `psql -l | grep order_engine`

### Redis Connection Error
- Verify Redis is running: `redis-cli ping`
- Check Redis host/port in `.env`

### Migration Errors
- Run `npm run setup:db` manually
- Check PostgreSQL logs for errors

## Next Steps

- Import `postman_collection.json` into Postman/Insomnia
- Review `README.md` for full documentation
- Check test files for usage examples

