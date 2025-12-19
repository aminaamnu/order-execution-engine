/**
 * Example script to watch multiple orders via WebSocket simultaneously
 * 
 * Usage:
 *   node examples/watch-multiple-orders.js <orderId1> <orderId2> <orderId3> ...
 * 
 * Example:
 *   node examples/watch-multiple-orders.js abc-123 def-456 ghi-789
 */

const WebSocket = require('ws');

const orderIds = process.argv.slice(2);
if (orderIds.length === 0) {
  console.error('❌ Usage: node watch-multiple-orders.js <orderId1> <orderId2> ...');
  console.error('   Example: node watch-multiple-orders.js abc-123 def-456 ghi-789');
  process.exit(1);
}

const wsUrl = process.env.WS_URL || 'ws://localhost:3000';
const connections = [];
let completedOrders = 0;

orderIds.forEach((orderId, index) => {
  const ws = new WebSocket(`${wsUrl}/api/orders/${orderId}/updates`);
  
  const connection = {
    orderId,
    index: index + 1,
    ws,
    status: 'connecting',
  };

  ws.on('open', () => {
    connection.status = 'connected';
    console.log(`✅ [${connection.index}] Connected to order ${orderId.substring(0, 8)}...`);
  });

  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data.toString());
      
      if (message.type === 'connected') {
        // Initial connection message - already handled
      } else if (message.type === 'status_update') {
        const statusEmoji = {
          'pending': '⏳',
          'routing': '🔍',
          'building': '🔨',
          'submitted': '📤',
          'confirmed': '✅',
          'failed': '❌',
        };
        
        const emoji = statusEmoji[message.status] || '📊';
        console.log(`\n${emoji} [${connection.index}] Order ${orderId.substring(0, 8)}...`);
        console.log(`   Status: ${message.status.toUpperCase()}`);
        
        if (message.message) {
          console.log(`   ${message.message}`);
        }
        if (message.dexProvider) {
          console.log(`   DEX: ${message.dexProvider.toUpperCase()}`);
        }
        if (message.executedPrice) {
          console.log(`   Price: ${message.executedPrice.toFixed(6)}`);
        }
        if (message.txHash) {
          console.log(`   TX: ${message.txHash.substring(0, 20)}...`);
        }
        if (message.error) {
          console.log(`   ❌ Error: ${message.error}`);
        }

        // Track completion
        if (message.status === 'confirmed' || message.status === 'failed') {
          completedOrders++;
          if (completedOrders === orderIds.length) {
            console.log('\n✅ All orders completed!');
            setTimeout(() => {
              connections.forEach(conn => conn.ws.close());
              process.exit(0);
            }, 1000);
          }
        }
      }
    } catch (error) {
      console.error(`❌ [${connection.index}] Error parsing message:`, error.message);
    }
  });

  ws.on('error', (error) => {
    console.error(`❌ [${connection.index}] WebSocket error for ${orderId}:`, error.message);
  });

  ws.on('close', (code, reason) => {
    if (connection.status !== 'completed') {
      console.log(`🔌 [${connection.index}] Connection closed for ${orderId.substring(0, 8)}...`);
    }
  });

  connections.push(connection);
});

console.log(`👀 Watching ${orderIds.length} orders simultaneously...\n`);
console.log('Press Ctrl+C to exit\n');

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Closing all connections...');
  connections.forEach(conn => {
    try {
      conn.ws.close();
    } catch (e) {
      // Ignore errors on close
    }
  });
  setTimeout(() => process.exit(0), 500);
});


