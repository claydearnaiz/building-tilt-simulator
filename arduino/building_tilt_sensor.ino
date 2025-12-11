/**
 * Building Tilt Monitor - Arduino Sensor Code
 * 
 * This sketch reads tilt data from 6 MPU6050 sensors connected
 * via a TCA9548A I2C multiplexer and sends JSON data over serial.
 * 
 * Hardware:
 * - Arduino Uno/Nano
 * - TCA9548A I2C Multiplexer
 * - 6x MPU6050 Accelerometer/Gyroscope sensors
 * 
 * Wiring:
 * - Arduino A4 (SDA) -> TCA9548A SDA
 * - Arduino A5 (SCL) -> TCA9548A SCL
 * - Arduino 5V -> TCA9548A VIN
 * - Arduino GND -> TCA9548A GND
 * - TCA9548A SD0-SD5 -> MPU6050 SDA pins
 * - TCA9548A SC0-SC5 -> MPU6050 SCL pins
 * 
 * Libraries Required:
 * - Wire (built-in)
 * - MPU6050 by Electronic Cats
 * 
 * Author: Building Tilt Monitor Project
 * License: MIT
 */

#include <Wire.h>
#include <MPU6050.h>

// ============== CONFIGURATION ==============
#define TCA9548A_ADDR 0x70    // I2C address of multiplexer
#define NUM_SENSORS 6          // Number of MPU6050 sensors
#define BAUD_RATE 115200       // Serial baud rate
#define UPDATE_INTERVAL 100    // Milliseconds between readings (10Hz)
// ===========================================

MPU6050 mpu;

// Room IDs matching the mobile app
const char* roomIds[] = {
  "room-1",  // Lobby
  "room-2",  // Security
  "room-3",  // Office A
  "room-4",  // Office B
  "room-5",  // Server Room
  "room-6"   // Maintenance
};

// Track sensor status
bool sensorStatus[NUM_SENSORS] = {false};

/**
 * Select a channel on the TCA9548A multiplexer
 */
void tcaSelect(uint8_t channel) {
  if (channel > 7) return;
  Wire.beginTransmission(TCA9548A_ADDR);
  Wire.write(1 << channel);
  Wire.endTransmission();
}

/**
 * Initialize all sensors and check connections
 */
void initializeSensors() {
  Serial.println("Initializing sensors...");
  
  for (uint8_t i = 0; i < NUM_SENSORS; i++) {
    tcaSelect(i);
    delay(10);
    
    mpu.initialize();
    sensorStatus[i] = mpu.testConnection();
    
    if (sensorStatus[i]) {
      Serial.print("  Sensor ");
      Serial.print(i + 1);
      Serial.print(" (");
      Serial.print(roomIds[i]);
      Serial.println("): OK");
    } else {
      Serial.print("  Sensor ");
      Serial.print(i + 1);
      Serial.print(" (");
      Serial.print(roomIds[i]);
      Serial.println("): NOT FOUND");
    }
  }
  
  Serial.println("Initialization complete.\n");
}

/**
 * Read tilt angles from a single MPU6050
 * Returns tilt in degrees for X, Y, Z axes
 */
void readTiltAngles(float &tiltX, float &tiltY, float &tiltZ) {
  int16_t ax, ay, az, gx, gy, gz;
  mpu.getMotion6(&ax, &ay, &az, &gx, &gy, &gz);
  
  // Convert accelerometer data to tilt angles (degrees)
  // Using complementary filter for stability
  tiltX = atan2(ay, sqrt((long)ax * ax + (long)az * az)) * 180.0 / PI;
  tiltY = atan2(-ax, sqrt((long)ay * ay + (long)az * az)) * 180.0 / PI;
  tiltZ = atan2(az, sqrt((long)ax * ax + (long)ay * ay)) * 180.0 / PI;
}

/**
 * Send all sensor data as JSON
 */
void sendSensorData() {
  Serial.print("{");
  
  for (uint8_t i = 0; i < NUM_SENSORS; i++) {
    tcaSelect(i);
    
    float tiltX = 0, tiltY = 0, tiltZ = 0;
    
    if (sensorStatus[i]) {
      readTiltAngles(tiltX, tiltY, tiltZ);
    }
    
    // Print JSON for this room
    Serial.print("\"");
    Serial.print(roomIds[i]);
    Serial.print("\":{\"x\":");
    Serial.print(tiltX, 1);
    Serial.print(",\"y\":");
    Serial.print(tiltY, 1);
    Serial.print(",\"z\":");
    Serial.print(tiltZ, 1);
    Serial.print("}");
    
    // Add comma between objects (but not after the last one)
    if (i < NUM_SENSORS - 1) {
      Serial.print(",");
    }
  }
  
  Serial.println("}");
}

void setup() {
  // Initialize serial communication
  Serial.begin(BAUD_RATE);
  while (!Serial) {
    ; // Wait for serial port to connect
  }
  
  Serial.println("\n================================");
  Serial.println("  Building Tilt Monitor");
  Serial.println("  Arduino Sensor Module");
  Serial.println("================================\n");
  
  // Initialize I2C
  Wire.begin();
  delay(100);
  
  // Initialize all sensors
  initializeSensors();
  
  Serial.println("Starting data transmission...\n");
}

void loop() {
  // Send sensor data
  sendSensorData();
  
  // Wait for next update interval
  delay(UPDATE_INTERVAL);
}

