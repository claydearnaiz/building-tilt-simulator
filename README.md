# 🏢 Building Tilt Monitor

A real-time building tilt monitoring system using MPU6050 sensors, Arduino, Raspberry Pi, and a React Native mobile app.

![React Native](https://img.shields.io/badge/React%20Native-0.81-blue)
![Expo](https://img.shields.io/badge/Expo-54-black)
![Arduino](https://img.shields.io/badge/Arduino-Compatible-teal)
![License](https://img.shields.io/badge/License-MIT-green)

## 📋 Overview

This project monitors structural tilt across 6 different rooms/zones in a building using MPU6050 accelerometer/gyroscope sensors. Data is collected via Arduino, transmitted through a Raspberry Pi WebSocket server, and displayed in real-time on a mobile app.

### Features

- 🏠 **6-Room Monitoring** - Individual tilt tracking for each zone
- 📊 **Real-time Visualization** - Animated 3D building representation
- 🎨 **Severity Heatmap** - Color-coded status (Stable/Noticeable/Critical)
- 📱 **Mobile App** - Cross-platform (iOS/Android) via Expo
- 🔌 **Demo Mode** - Test the app without hardware

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     SYSTEM ARCHITECTURE                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   MPU6050 ──┐                                                   │
│   MPU6050 ──┤                                                   │
│   MPU6050 ──┼── TCA9548A ──── Arduino ════ USB ════ Raspberry Pi│
│   MPU6050 ──┤   (I2C Mux)                          (server.js)  │
│   MPU6050 ──┤                                           ║       │
│   MPU6050 ──┘                                           ║ WiFi  │
│                                                         ║       │
│                                                    📱 Phone     │
│                                                   (Expo App)    │
└─────────────────────────────────────────────────────────────────┘
```

## 🛠️ Hardware Requirements

| Component | Quantity | Description |
|-----------|----------|-------------|
| Arduino Uno/Nano | 1 | Microcontroller for sensor reading |
| MPU6050 | 6 | Accelerometer/Gyroscope sensors |
| TCA9548A | 1 | I2C Multiplexer (8-channel) |
| Raspberry Pi | 1 | WebSocket server host |
| Jumper Wires | ~30 | For connections |
| USB Cable | 1 | Arduino to Raspberry Pi |

## 📐 Wiring Diagram

### Arduino to TCA9548A (I2C Multiplexer)

```
Arduino          TCA9548A
───────          ────────
5V      ──────►  VIN
GND     ──────►  GND
A4 (SDA)──────►  SDA
A5 (SCL)──────►  SCL
```

### TCA9548A to MPU6050 Sensors

```
TCA9548A         MPU6050 Sensors
────────         ───────────────
SD0/SC0  ──────► MPU6050 #1 (Lobby)      - SDA/SCL
SD1/SC1  ──────► MPU6050 #2 (Security)   - SDA/SCL
SD2/SC2  ──────► MPU6050 #3 (Office A)   - SDA/SCL
SD3/SC3  ──────► MPU6050 #4 (Office B)   - SDA/SCL
SD4/SC4  ──────► MPU6050 #5 (Server)     - SDA/SCL
SD5/SC5  ──────► MPU6050 #6 (Maintenance)- SDA/SCL

Each MPU6050 also needs:
- VCC → 3.3V (from TCA9548A or Arduino)
- GND → GND
```

## 🚀 Installation

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/building-tilt.git
cd building-tilt
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Upload Arduino Code

1. Open `arduino/building_tilt_sensor.ino` in Arduino IDE
2. Install required libraries:
   - `Wire.h` (built-in)
   - `MPU6050` by Electronic Cats
3. Select your Arduino board and port
4. Upload the sketch

### 4. Setup Raspberry Pi Server

```bash
# On Raspberry Pi
cd building-tilt

# Install Node.js if not present
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install dependencies
npm install

# Find Arduino serial port
ls /dev/tty*  # Look for ttyUSB0 or ttyACM0

# Update SERIAL_PORT in server.js if needed

# Give serial port permissions
sudo usermod -a -G dialout $USER
# Log out and back in

# Start the server
npm run server
```

### 5. Run the Mobile App

```bash
# On your development machine
npm start

# Or for specific platforms
npm run android
npm run ios
```

## 📱 Using the App

### Demo Mode (No Hardware)
1. Open the app
2. Use "Randomize All Sensors" to simulate data
3. Tap rooms to view individual sensor readings

### Live Mode (With Hardware)
1. Ensure Raspberry Pi server is running
2. Tap "Connect" button in the app
3. Enter your Raspberry Pi's IP address
4. View real-time sensor data!

To find your Pi's IP:
```bash
hostname -I
```

## 📁 Project Structure

```
building-tilt/
├── App.js              # Main React Native application
├── server.js           # Raspberry Pi WebSocket server
├── arduino/
│   └── building_tilt_sensor.ino  # Arduino sketch
├── assets/             # App icons and images
├── package.json        # Node.js dependencies
├── app.json            # Expo configuration
└── README.md           # This file
```

## 🎨 Severity Levels

| Status | Color | Tilt Range | Description |
|--------|-------|------------|-------------|
| 🟢 Stable | Blue | < 8° | Normal operating range |
| 🟡 Noticeable | Yellow | 8° - 18° | Requires attention |
| 🔴 Critical | Red | ≥ 18° | Immediate action needed |

## 🔧 Configuration

### Server Configuration (`server.js`)

```javascript
const SERIAL_PORT = '/dev/ttyUSB0';  // Arduino port
const BAUD_RATE = 115200;            // Must match Arduino
const WS_PORT = 8080;                // WebSocket port
```

### Arduino Configuration

```cpp
#define TCA9548A_ADDR 0x70  // I2C multiplexer address
#define NUM_SENSORS 6        // Number of MPU6050 sensors
```

## 🐛 Troubleshooting

### App can't connect to server
- Ensure phone and Raspberry Pi are on the same WiFi network
- Check if server is running: `npm run server`
- Verify IP address is correct
- Check firewall settings on Pi

### Arduino not detected
- Check USB connection
- Verify serial port: `ls /dev/tty*`
- Ensure proper permissions: `sudo chmod 666 /dev/ttyUSB0`

### Sensor readings are wrong
- Check I2C connections
- Verify MPU6050 is properly powered (3.3V)
- Run I2C scanner to detect sensors

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 👥 Authors

- Your Name - Initial work

## 🙏 Acknowledgments

- MPU6050 library by Electronic Cats
- Expo team for the amazing framework
- React Native community

