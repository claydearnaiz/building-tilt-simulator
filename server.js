/**
 * Raspberry Pi WebSocket Server
 * 
 * This server reads sensor data from Arduino via USB serial
 * and broadcasts it to connected mobile apps via WebSocket.
 * 
 * Setup on Raspberry Pi:
 * 1. npm install serialport ws
 * 2. Connect Arduino via USB
 * 3. Run: node server.js
 */

const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const WebSocket = require('ws');

// ============== CONFIGURATION ==============
const SERIAL_PORT = '/dev/ttyUSB0';  // Or '/dev/ttyACM0' - check with: ls /dev/tty*
const BAUD_RATE = 115200;
const WS_PORT = 8080;
// ===========================================

let serialPort = null;
let parser = null;
let lastData = null;

// Create WebSocket server
const wss = new WebSocket.Server({ port: WS_PORT });

console.log('========================================');
console.log('  Building Tilt Monitor - Server');
console.log('========================================');
console.log(`WebSocket server started on port ${WS_PORT}`);
console.log(`Waiting for Arduino on ${SERIAL_PORT}...`);
console.log('');

// Track connected clients
wss.on('connection', (ws, req) => {
  const clientIP = req.socket.remoteAddress;
  console.log(`📱 Client connected: ${clientIP}`);
  console.log(`   Total clients: ${wss.clients.size}`);
  
  // Send last known data immediately to new client
  if (lastData) {
    ws.send(lastData);
  }
  
  ws.on('close', () => {
    console.log(`📱 Client disconnected: ${clientIP}`);
    console.log(`   Total clients: ${wss.clients.size}`);
  });
  
  ws.on('error', (error) => {
    console.error(`Client error: ${error.message}`);
  });
});

// Broadcast to all connected clients
function broadcast(data) {
  lastData = data;
  let sentCount = 0;
  
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
      sentCount++;
    }
  });
  
  return sentCount;
}

// Connect to Arduino serial port
function connectSerial() {
  try {
    serialPort = new SerialPort({
      path: SERIAL_PORT,
      baudRate: BAUD_RATE
    });

    parser = serialPort.pipe(new ReadlineParser({ delimiter: '\n' }));

    serialPort.on('open', () => {
      console.log(`✅ Arduino connected on ${SERIAL_PORT}`);
      console.log('   Waiting for sensor data...');
      console.log('');
    });

    // Handle incoming data from Arduino
    parser.on('data', (line) => {
      const trimmed = line.trim();
      
      // Validate JSON before broadcasting
      try {
        JSON.parse(trimmed);
        const clients = broadcast(trimmed);
        
        // Log occasionally (every ~1 second at 10Hz)
        if (Math.random() < 0.1) {
          console.log(`📊 Data sent to ${clients} client(s)`);
        }
      } catch (e) {
        console.log(`⚠️  Invalid JSON: ${trimmed.substring(0, 50)}...`);
      }
    });

    serialPort.on('error', (err) => {
      console.error(`❌ Serial error: ${err.message}`);
      setTimeout(connectSerial, 3000);
    });

    serialPort.on('close', () => {
      console.log('⚠️  Arduino disconnected, reconnecting in 3s...');
      setTimeout(connectSerial, 3000);
    });

  } catch (error) {
    console.error(`❌ Failed to connect: ${error.message}`);
    console.log('   Retrying in 3 seconds...');
    setTimeout(connectSerial, 3000);
  }
}

// Start serial connection
connectSerial();

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down...');
  
  wss.clients.forEach(client => {
    client.close();
  });
  
  if (serialPort && serialPort.isOpen) {
    serialPort.close();
  }
  
  process.exit(0);
});

// Print connection info
const os = require('os');
const interfaces = os.networkInterfaces();
console.log('');
console.log('📱 Connect your phone to:');
Object.keys(interfaces).forEach(name => {
  interfaces[name].forEach(iface => {
    if (iface.family === 'IPv4' && !iface.internal) {
      console.log(`   ws://${iface.address}:${WS_PORT}`);
    }
  });
});
console.log('');
console.log('Update RASPBERRY_PI_IP in App.js to match!');
console.log('========================================');
console.log('');


