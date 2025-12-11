/**
 * Windows Test Server
 * 
 * Test the system on Windows before deploying to Raspberry Pi.
 * 
 * Usage:
 * 1. Connect Arduino via USB
 * 2. Find COM port in Device Manager (e.g., COM3)
 * 3. Update SERIAL_PORT below
 * 4. Run: node server-windows.js
 */

const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const WebSocket = require('ws');

// ============== CONFIGURATION ==============
const SERIAL_PORT = 'COM3';  // Change this if different! Check Device Manager
const BAUD_RATE = 115200;
const WS_PORT = 8080;
// ===========================================

let serialPort = null;
let parser = null;
let lastData = null;

const wss = new WebSocket.Server({ port: WS_PORT });

console.log('========================================');
console.log('  Building Tilt Monitor - Windows Test');
console.log('========================================');
console.log(`WebSocket server started on port ${WS_PORT}`);
console.log(`Looking for Arduino on ${SERIAL_PORT}...`);
console.log('');

wss.on('connection', (ws, req) => {
  console.log(`📱 Client connected`);
  if (lastData) ws.send(lastData);
  
  ws.on('close', () => console.log(`📱 Client disconnected`));
});

function broadcast(data) {
  lastData = data;
  let count = 0;
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
      count++;
    }
  });
  return count;
}

function connectSerial() {
  try {
    serialPort = new SerialPort({
      path: SERIAL_PORT,
      baudRate: BAUD_RATE
    });

    parser = serialPort.pipe(new ReadlineParser({ delimiter: '\n' }));

    serialPort.on('open', () => {
      console.log(`✅ Arduino connected on ${SERIAL_PORT}`);
      console.log('   Waiting for sensor data...\n');
    });

    parser.on('data', (line) => {
      const trimmed = line.trim();
      try {
        JSON.parse(trimmed);
        const clients = broadcast(trimmed);
        // Show data occasionally
        if (Math.random() < 0.1) {
          console.log(`📊 ${trimmed.substring(0, 60)}...`);
        }
      } catch (e) {
        // Skip non-JSON lines (like startup messages)
      }
    });

    serialPort.on('error', (err) => {
      console.error(`❌ Serial error: ${err.message}`);
      console.log('   Make sure:');
      console.log('   1. Arduino is connected');
      console.log('   2. COM port is correct (check Device Manager)');
      console.log('   3. Serial Monitor is closed in Arduino IDE');
      process.exit(1);
    });

  } catch (error) {
    console.error(`❌ Failed to connect: ${error.message}`);
    process.exit(1);
  }
}

connectSerial();

// Get local IP for phone connection
const os = require('os');
const interfaces = os.networkInterfaces();
console.log('');
console.log('📱 To connect from phone, use one of these IPs:');
Object.keys(interfaces).forEach(name => {
  interfaces[name].forEach(iface => {
    if (iface.family === 'IPv4' && !iface.internal) {
      console.log(`   ws://${iface.address}:${WS_PORT}`);
    }
  });
});
console.log('');
console.log('Press Ctrl+C to stop');
console.log('========================================\n');

