/**
 * Watch WebSocket updates for multiple orders simultaneously
 * Great for showing concurrent processing in the video
 * 
 * Usage:
 *   node scripts/demo-watch-all.js <orderId1> <orderId2> <orderId3> ...
 * 
 * Example:
 *   node scripts/demo-watch-all.js abc-123 def-456 ghi-789
 */

const WebSocket = require('ws');

const orderIds = process.argv.slice(2);

if (orderIds.length === 0) {
  console.error('Usage: node scripts/demo-watch-all.js <orderId1> <orderId2> ...');
  console.error('Example: node scripts/demo-watch-all.js abc-123 def-456 ghi-789');
  process.exit(1);
}

const wsUrl = process.env.WS_URL || 'ws://localhost:3000';
const connections = [];

console.log(`🔌 Connecting to ${orderIds.length} orders...\n`);

orderIds.forEach((orderId, index) => {
  const ws = new WebSocket(`${wsUrl}/api/orders/${orderId}/updates`);
  
  ws.on('open', () => {
    console.log(`✅ [Order ${index + 1}] Connected: ${orderId.substring(0, 8)}...`);
  });

  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data.toString());
      
      if (message.type === 'status_update') {
        const statusEmoji = {
          'pending': '⏳',
          'routing': '🔍',
          'building': '🔨',
          'submitted': '📤',
          'confirmed': '✅',
          'failed': '❌',
        };
        
        const emoji = statusEmoji[message.status] || '📊';
        console.log(`${emoji} [Order ${index + 1}] ${message.status.toUpperCase()}`);
        
        if (message.dexProvider) {
          console.log(`   └─ DEX: ${message.dexProvider}`);
        }
        if (message.executedPrice) {
          console.log(`   └─ Price: ${message.executedPrice}`);
        }
        if (message.txHash) {
          console.log(`   └─ TX: ${message.txHash.substring(0, 16)}...`);
        }
        if (message.error) {
          console.log(`   └─ Error: ${message.error}`);
        }
        console.log('');
        
        // Close when confirmed or failed
        if (message.status === 'confirmed' || message.status === 'failed') {
          setTimeout(() => {
            ws.close();
          }, 1000);
        }
      }
    } catch (error) {
      console.error(`Error parsing message for order ${index + 1}:`, error);
    }
  });

  ws.on('error', (error) => {
    console.error(`❌ [Order ${index + 1}] WebSocket error:`, error.message);
  });

  ws.on('close', () => {
    console.log(`🔌 [Order ${index + 1}] Connection closed`);
  });

  connections.push({ orderId, ws });
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Closing all connections...');
  connections.forEach(({ ws }) => {
    ws.close();
  });
  setTimeout(() => process.exit(0), 500);
});

