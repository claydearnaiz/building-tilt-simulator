# 🏢 Building Tilt Monitor

A real-time building tilt monitoring system using MPU6050 sensors, Arduino, Raspberry Pi (Python), Firebase, and a React Native mobile app.

![React Native](https://img.shields.io/badge/React%20Native-0.81-blue)
![Expo](https://img.shields.io/badge/Expo-54-black)
![Python](https://img.shields.io/badge/Python-3.9+-yellow)
![Firebase](https://img.shields.io/badge/Firebase-Realtime%20DB-orange)
![Arduino](https://img.shields.io/badge/Arduino-Compatible-teal)
![License](https://img.shields.io/badge/License-MIT-green)

## 📋 Overview

This project monitors structural tilt across 6 different rooms/zones in a building using MPU6050 accelerometer/gyroscope sensors. Data is collected via Arduino, transmitted through a Raspberry Pi to Firebase, and displayed in real-time on a mobile app.

### Features

- 🏠 **6-Room Monitoring** - Individual tilt tracking for each zone
- 📊 **Real-time Visualization** - Animated 3D building representation
- 🎨 **Severity Heatmap** - Color-coded status (Stable/Noticeable/Critical)
- 🔥 **Firebase Integration** - No network configuration needed
- 📱 **Mobile App** - Cross-platform (iOS/Android) via Expo
- 🔌 **Demo Mode** - Test the app without hardware

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                      SYSTEM ARCHITECTURE                             │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│   MPU6050 ──┐                                                        │
│   MPU6050 ──┤                                                        │
│   MPU6050 ──┼── TCA9548A ──── Arduino ════ USB ════ Raspberry Pi    │
│   MPU6050 ──┤   (I2C Mux)                          (Python)         │
│   MPU6050 ──┤                                           ║           │
│   MPU6050 ──┘                                           ║           │
│                                                    🔥 Firebase       │
│                                                    (Realtime DB)    │
│                                                         ║           │
│                                                    📱 Phone         │
│                                                   (React Native)    │
└─────────────────────────────────────────────────────────────────────┘
```

## 🛠️ Hardware Requirements

| Component | Quantity | Description |
|-----------|----------|-------------|
| Arduino Uno/Nano | 1 | Microcontroller for sensor reading |
| MPU6050 | 6 | Accelerometer/Gyroscope sensors |
| TCA9548A | 1 | I2C Multiplexer (8-channel) |
| Raspberry Pi | 1 | Python server host |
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

### 2. Upload Arduino Code

1. Open `arduino/building_tilt_sensor.ino` in Arduino IDE
2. Install required libraries:
   - `Wire.h` (built-in)
   - `MPU6050` by Electronic Cats
3. Select your Arduino board and port
4. Upload the sketch

### 3. Setup Raspberry Pi (Python)

```bash
# Navigate to raspberry-pi folder
cd raspberry-pi

# Run setup script
chmod +x setup.sh
./setup.sh

# Or manual setup:
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

#### Configure Firebase

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project → Project Settings → Service Accounts
3. Click "Generate new private key"
4. Save as `serviceAccountKey.json` in the `raspberry-pi` folder

#### Configure Serial Port

```bash
# Find Arduino port
ls /dev/ttyUSB* /dev/ttyACM*

# Copy and edit config
cp env.example.txt .env
nano .env  # Update SERIAL_PORT if needed
```

#### Run the Server

```bash
source venv/bin/activate
python main.py
```

### 4. Run the Mobile App

```bash
# In project root, install dependencies
npm install

# Start Expo
npm start

# Or for specific platforms
npm run android
npm run ios
```

## 📱 Using the App

### Live Mode (With Hardware)
1. Ensure Raspberry Pi Python server is running
2. The app automatically connects via Firebase
3. View real-time sensor data from all 6 rooms!

### Demo Mode (No Hardware)
1. Open the app
2. Use "Randomize All Sensors" to simulate data
3. Tap rooms to view individual sensor readings

## 📁 Project Structure

```
building-tilt/
├── App.js                    # Main React Native application
├── firebaseConfig.js         # Firebase client configuration
├── arduino/
│   ├── building_tilt_sensor.ino   # Full 6-sensor Arduino sketch
│   └── single_sensor_test.ino     # Single sensor test sketch
├── raspberry-pi/
│   ├── main.py               # Python Firebase server
│   ├── config.py             # Configuration settings
│   ├── requirements.txt      # Python dependencies
│   ├── setup.sh              # Setup script
│   └── README.md             # Pi-specific documentation
├── assets/                   # App icons and images
├── package.json              # Node.js dependencies
├── app.json                  # Expo configuration
└── README.md                 # This file
```

## 🎨 Severity Levels

| Status | Color | Tilt Range | Description |
|--------|-------|------------|-------------|
| 🟢 Stable | Blue | < 8° | Normal operating range |
| 🟡 Noticeable | Yellow | 8° - 18° | Requires attention |
| 🔴 Critical | Red | ≥ 18° | Immediate action needed |

## 🔧 Configuration

### Raspberry Pi Configuration (`raspberry-pi/config.py`)

```python
SERIAL_PORT = '/dev/ttyUSB0'  # Arduino port
BAUD_RATE = 115200            # Must match Arduino
DATABASE_URL = 'https://your-project.firebasedatabase.app'
```

### Arduino Configuration

```cpp
#define TCA9548A_ADDR 0x70  // I2C multiplexer address
#define NUM_SENSORS 6        // Number of MPU6050 sensors
```

## 🐛 Troubleshooting

### Firebase connection issues
- Verify `serviceAccountKey.json` exists
- Check database URL matches your Firebase project
- Ensure Realtime Database rules allow read/write

### Arduino not detected
- Check USB connection
- Verify serial port: `ls /dev/tty*`
- Add user to dialout group: `sudo usermod -a -G dialout $USER`

### Sensor readings are wrong
- Check I2C connections
- Verify MPU6050 is properly powered (3.3V)
- Run I2C scanner to detect sensors

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 🙏 Acknowledgments

- MPU6050 library by Electronic Cats
- Firebase Admin SDK for Python
- Expo team for the amazing framework
- React Native community
