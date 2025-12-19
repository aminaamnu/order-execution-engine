/**
 * Example script to submit multiple orders simultaneously
 * 
 * Usage:
 *   node examples/submit-multiple-orders.js
 */

const http = require('http');

const apiUrl = process.env.API_URL || 'http://localhost:3000';
const orders = [
  { tokenIn: 'SOL', tokenOut: 'USDC', amountIn: 100 },
  { tokenIn: 'SOL', tokenOut: 'USDC', amountIn: 150 },
  { tokenIn: 'USDC', tokenOut: 'SOL', amountIn: 200 },
  { tokenIn: 'SOL', tokenOut: 'USDC', amountIn: 75 },
  { tokenIn: 'USDC', tokenOut: 'SOL', amountIn: 125 },
];

function submitOrder(orderData) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      type: 'market',
      ...orderData,
      slippageTolerance: 0.01,
      userId: `demo-user-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    });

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

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          resolve(response);
        } catch (e) {
          reject(new Error(`Failed to parse response: ${e.message}`));
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function main() {
  console.log('📤 Submitting 5 orders simultaneously...\n');
  
  try {
    const results = await Promise.all(
      orders.map((order, index) => 
        submitOrder(order).then(result => {
          if (result.success) {
            console.log(`✅ Order ${index + 1}: ${result.orderId}`);
            return result;
          } else {
            throw new Error(result.error || 'Order submission failed');
          }
        }).catch(error => {
          console.error(`❌ Order ${index + 1} failed:`, error.message);
          throw error;
        })
      )
    );

    console.log('\n📊 All orders submitted successfully!');
    console.log('\n💡 To watch updates via WebSocket, run:');
    console.log('   node examples/watch-multiple-orders.js ' + results.map(r => r.orderId).join(' '));
    console.log('\n📋 Order IDs:');
    results.forEach((r, i) => {
      console.log(`   ${i + 1}. ${r.orderId}`);
    });
  } catch (error) {
    console.error('\n❌ Error submitting orders:', error.message);
    process.exit(1);
  }
}

main();


