/**
 * Example script to submit an order
 * 
 * Usage:
 *   node examples/submit-order.js
 */

const http = require('http');

const apiUrl = process.env.API_URL || 'http://localhost:3000';
const orderData = {
  type: 'market',
  tokenIn: 'SOL',
  tokenOut: 'USDC',
  amountIn: 100,
  slippageTolerance: 0.01,
  userId: 'example-user-123',
};

const postData = JSON.stringify(orderData);

const options = {
  hostname: new URL(apiUrl).hostname,
  port: new URL(apiUrl).port || 3000,
  path: '/api/orders/execute',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData),
  },
};

console.log('📤 Submitting order...');
console.log('   Data:', JSON.stringify(orderData, null, 2));
console.log('');

const req = http.request(options, (res) => {
  let data = '';

  res.on('data', (chunk) => {
    data += chunk;
  });

  res.on('end', () => {
    try {
      const response = JSON.parse(data);
      
      if (response.success) {
        console.log('✅ Order created successfully!');
        console.log(`   Order ID: ${response.orderId}`);
        console.log(`   Message: ${response.message}`);
        console.log('');
        console.log('💡 To receive real-time updates, run:');
        console.log(`   node examples/websocket-client.js ${response.orderId}`);
        console.log('');
        console.log('💡 Or check status via API:');
        console.log(`   curl ${apiUrl}/api/orders/${response.orderId}/status`);
      } else {
        console.error('❌ Order creation failed:', response.error);
        if (response.details) {
          console.error('   Details:', JSON.stringify(response.details, null, 2));
        }
        process.exit(1);
      }
    } catch (error) {
      console.error('❌ Error parsing response:', error);
      console.error('   Raw response:', data);
      process.exit(1);
    }
  });
});

req.on('error', (error) => {
  console.error('❌ Request error:', error.message);
  process.exit(1);
});

req.write(postData);
req.end();

