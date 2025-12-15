/**
 * Building Tilt Monitor - 6 Sensor Production Code
 * 
 * Reads tilt data from 6 MPU6050 sensors connected via TCA9548A 
 * I2C multiplexer and sends JSON data over serial.
 * 
 * Hardware Required:
 * - Arduino Uno/Nano
 * - TCA9548A I2C Multiplexer
 * - 6x MPU6050 Accelerometer/Gyroscope sensors
 * 
 * WIRING DIAGRAM:
 * ═══════════════════════════════════════════════════════════════
 * 
 *   ARDUINO                    TCA9548A
 *   ───────                    ────────
 *     5V  ─────────────────►  VIN
 *     GND ─────────────────►  GND
 *     A4  ─────────────────►  SDA
 *     A5  ─────────────────►  SCL
 *                              │
 *         ┌────────────────────┴────────────────────┐
 *         │                                         │
 *         ▼                                         ▼
 *   ┌──────────┐  ┌──────────┐  ...          ┌──────────┐
 *   │ MPU6050  │  │ MPU6050  │               │ MPU6050  │
 *   │ Sensor 1 │  │ Sensor 2 │               │ Sensor 6 │
 *   │ (Lobby)  │  │(Security)│               │ (Maint)  │
 *   └──────────┘  └──────────┘               └──────────┘
 *      CH0           CH1                        CH5
 * 
 *   Each MPU6050 connects to TCA9548A:
 *   - SD0/SC0 → MPU6050 #1 SDA/SCL (Channel 0)
 *   - SD1/SC1 → MPU6050 #2 SDA/SCL (Channel 1)
 *   - SD2/SC2 → MPU6050 #3 SDA/SCL (Channel 2)
 *   - SD3/SC3 → MPU6050 #4 SDA/SCL (Channel 3)
 *   - SD4/SC4 → MPU6050 #5 SDA/SCL (Channel 4)
 *   - SD5/SC5 → MPU6050 #6 SDA/SCL (Channel 5)
 * 
 *   Each MPU6050 also needs:
 *   - VCC → 3.3V (from TCA9548A or separate supply)
 *   - GND → GND
 * 
 * ═══════════════════════════════════════════════════════════════
 * 
 * Libraries Required:
 * - Wire (built-in)
 * - MPU6050 by Electronic Cats
 * 
 * Author: Building Tilt Monitor Project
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

// Room IDs matching the mobile app (Channel 0-5)
const char* roomIds[] = {
  "room-1",  // Channel 0 - Lobby (Floor 1, Left)
  "room-2",  // Channel 1 - Security (Floor 1, Right)
  "room-3",  // Channel 2 - Office A (Floor 2, Left)
  "room-4",  // Channel 3 - Office B (Floor 2, Right)
  "room-5",  // Channel 4 - Server Room (Floor 3, Left)
  "room-6"   // Channel 5 - Maintenance (Floor 3, Right)
};

// Track sensor connection status
bool sensorStatus[NUM_SENSORS] = {false};

/**
 * Select a channel on the TCA9548A multiplexer
 */
void tcaSelect(uint8_t channel) {
  if (channel > 7) return;
  Wire.beginTransmission(TCA9548A_ADDR);
  Wire.write(1 << channel);
  Wire.endTransmission();
  delayMicroseconds(200);  // Small delay for channel switch
}

/**
 * Initialize all sensors and check connections
 */
void initializeSensors() {
  Serial.println("Scanning for sensors...");
  Serial.println("");
  
  int connectedCount = 0;
  
  for (uint8_t i = 0; i < NUM_SENSORS; i++) {
    tcaSelect(i);
    delay(10);
    
    mpu.initialize();
    sensorStatus[i] = mpu.testConnection();
    
    Serial.print("  Channel ");
    Serial.print(i);
    Serial.print(" (");
    Serial.print(roomIds[i]);
    Serial.print("): ");
    
    if (sensorStatus[i]) {
      Serial.println("OK");
      connectedCount++;
    } else {
      Serial.println("NOT FOUND");
    }
  }
  
  Serial.println("");
  Serial.print("Sensors found: ");
  Serial.print(connectedCount);
  Serial.print("/");
  Serial.println(NUM_SENSORS);
  Serial.println("");
}

/**
 * Read tilt angles from current MPU6050
 * Only returns X and Y (2D tilt - pitch and roll)
 */
void readTiltAngles(float &tiltX, float &tiltY) {
  int16_t ax, ay, az, gx, gy, gz;
  mpu.getMotion6(&ax, &ay, &az, &gx, &gy, &gz);
  
  // Convert accelerometer data to tilt angles (degrees)
  // X = pitch (forward/backward tilt)
  // Y = roll (left/right tilt)
  tiltX = atan2(ay, sqrt((long)ax * ax + (long)az * az)) * 180.0 / PI;
  tiltY = atan2(-ax, sqrt((long)ay * ay + (long)az * az)) * 180.0 / PI;
}

/**
 * Send all sensor data as JSON
 */
void sendSensorData() {
  Serial.print("{");
  
  for (uint8_t i = 0; i < NUM_SENSORS; i++) {
    tcaSelect(i);
    
    float tiltX = 0, tiltY = 0;
    
    if (sensorStatus[i]) {
      readTiltAngles(tiltX, tiltY);
    }
    
    // Print JSON for this room (only X and Y - 2D)
    Serial.print("\"");
    Serial.print(roomIds[i]);
    Serial.print("\":{\"x\":");
    Serial.print(tiltX, 1);
    Serial.print(",\"y\":");
    Serial.print(tiltY, 1);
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
  delay(500);  // Wait for serial
  
  Serial.println("");
  Serial.println("================================");
  Serial.println("  Building Tilt Monitor");
  Serial.println("  6-Sensor Production Mode");
  Serial.println("================================");
  Serial.println("");
  
  // Initialize I2C
  Wire.begin();
  delay(100);
  
  // Initialize all sensors
  initializeSensors();
  
  Serial.println("Starting data transmission...");
  Serial.println("");
}

void loop() {
  // Send sensor data
  sendSensorData();
  
  // Wait for next update interval
  delay(UPDATE_INTERVAL);
}
