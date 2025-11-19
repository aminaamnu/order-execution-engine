/**
 * Example WebSocket client for receiving order status updates
 * 
 * Usage:
 *   node examples/websocket-client.js <orderId>
 * 
 * Example:
 *   node examples/websocket-client.js 550e8400-e29b-41d4-a716-446655440000
 */

const WebSocket = require('ws');

const orderId = process.argv[2];
const wsUrl = process.env.WS_URL || `ws://localhost:3000/api/orders/${orderId}/updates`;

if (!orderId) {
  console.error('Usage: node websocket-client.js <orderId>');
  process.exit(1);
}

console.log(`Connecting to WebSocket: ${wsUrl}`);

const ws = new WebSocket(wsUrl);

ws.on('open', () => {
  console.log('✅ WebSocket connection established');
});

ws.on('message', (data) => {
  try {
    const message = JSON.parse(data.toString());
    
    if (message.type === 'connected') {
      console.log(`📡 ${message.message}`);
      console.log(`   Order ID: ${message.orderId}\n`);
    } else if (message.type === 'status_update') {
      console.log(`📊 Status Update:`);
      console.log(`   Order ID: ${message.orderId}`);
      console.log(`   Status: ${message.status.toUpperCase()}`);
      if (message.message) {
        console.log(`   Message: ${message.message}`);
      }
      if (message.dexProvider) {
        console.log(`   DEX: ${message.dexProvider}`);
      }
      if (message.executedPrice) {
        console.log(`   Executed Price: ${message.executedPrice}`);
      }
      if (message.txHash) {
        console.log(`   Transaction Hash: ${message.txHash}`);
      }
      if (message.error) {
        console.log(`   ❌ Error: ${message.error}`);
      }
      console.log('');
      
      // Close connection when order is confirmed or failed
      if (message.status === 'confirmed' || message.status === 'failed') {
        console.log('✅ Order processing complete. Closing connection...');
        setTimeout(() => {
          ws.close();
          process.exit(0);
        }, 1000);
      }
    }
  } catch (error) {
    console.error('Error parsing message:', error);
  }
});

ws.on('error', (error) => {
  console.error('❌ WebSocket error:', error.message);
  process.exit(1);
});

ws.on('close', (code, reason) => {
  console.log(`🔌 WebSocket closed (code: ${code}, reason: ${reason || 'none'})`);
  process.exit(0);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Closing connection...');
  ws.close();
  process.exit(0);
});

