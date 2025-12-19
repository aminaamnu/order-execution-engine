/**
 * Demo script to submit multiple orders simultaneously
 * Perfect for video demonstration
 * 
 * Usage:
 *   node scripts/demo-submit-orders.js
 */

const http = require('http');

const API_URL = process.env.API_URL || 'http://localhost:3000';
const NUM_ORDERS = 5; // Submit 5 orders

const orders = [
  { type: 'market', tokenIn: 'SOL', tokenOut: 'USDC', amountIn: 100 },
  { type: 'market', tokenIn: 'SOL', tokenOut: 'USDC', amountIn: 50 },
  { type: 'market', tokenIn: 'USDC', tokenOut: 'SOL', amountIn: 150 },
  { type: 'market', tokenIn: 'SOL', tokenOut: 'USDC', amountIn: 75 },
  { type: 'market', tokenIn: 'USDC', tokenOut: 'SOL', amountIn: 200 },
];

function submitOrder(orderData, index) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      ...orderData,
      slippageTolerance: 0.01,
      userId: `demo-user-${index + 1}`,
    });

    const options = {
      hostname: new URL(API_URL).hostname,
      port: new URL(API_URL).port || 3000,
      path: '/api/orders/execute',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
      },
    };

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          if (response.success) {
            resolve(response.orderId);
          } else {
            reject(new Error(response.error || 'Order failed'));
          }
        } catch (error) {
          reject(error);
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.write(postData);
    req.end();
  });
}

async function submitAllOrders() {
  console.log('🚀 Submitting', NUM_ORDERS, 'orders simultaneously...\n');

  const startTime = Date.now();
  const promises = orders.map((order, index) => 
    submitOrder(order, index).then(orderId => {
      console.log(`✅ Order ${index + 1} submitted: ${orderId}`);
      return orderId;
    }).catch(error => {
      console.error(`❌ Order ${index + 1} failed:`, error.message);
      return null;
    })
  );

  const orderIds = await Promise.all(promises);
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log('\n📊 Summary:');
  console.log(`   Total orders: ${NUM_ORDERS}`);
  console.log(`   Successful: ${orderIds.filter(id => id !== null).length}`);
  console.log(`   Time taken: ${elapsed}s\n`);

  console.log('📋 Order IDs:');
  orderIds.forEach((id, index) => {
    if (id) {
      console.log(`   ${index + 1}. ${id}`);
      console.log(`      Watch: node examples/websocket-client.js ${id}`);
    }
  });

  console.log('\n💡 To watch WebSocket updates, run:');
  if (orderIds[0]) {
    console.log(`   node examples/websocket-client.js ${orderIds[0]}`);
  }
}

// Run the demo
submitAllOrders().catch(console.error);

