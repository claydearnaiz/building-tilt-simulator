/**
 * Building Tilt Monitor - Single Sensor Test
 * 
 * Test sketch for 1 MPU6050 sensor via TCA9548A multiplexer.
 * Uses real data from 1 sensor, simulates slight variations for other rooms.
 * 
 * Wiring:
 * ─────────────────────────────────────────────────────────────
 *   Arduino         TCA9548A          MPU6050
 *   ───────         ────────          ───────
 *   5V      ──────► VIN
 *   GND     ──────► GND
 *   A4 (SDA)──────► SDA
 *   A5 (SCL)──────► SCL
 *                   SD0/SC0  ───────► SDA/SCL (Sensor on Channel 0)
 *                   VCC      ───────► VCC (3.3V from TCA or Arduino)
 *                   GND      ───────► GND
 * 
 * Libraries Required:
 * - Wire (built-in)
 * - MPU6050 by Electronic Cats (install via Library Manager)
 */

#include <Wire.h>
#include <MPU6050.h>

// ============== CONFIGURATION ==============
#define TCA9548A_ADDR 0x70    // I2C address of multiplexer
#define SENSOR_CHANNEL 0       // Which TCA channel the sensor is on (0-7)
#define BAUD_RATE 115200       // Serial baud rate
#define UPDATE_INTERVAL 100    // Milliseconds between readings (10Hz)
// ===========================================

MPU6050 mpu;
bool sensorConnected = false;

/**
 * Select a channel on the TCA9548A multiplexer
 */
void tcaSelect(uint8_t channel) {
  if (channel > 7) return;
  Wire.beginTransmission(TCA9548A_ADDR);
  Wire.write(1 << channel);
  Wire.endTransmission();
}

void setup() {
  Serial.begin(BAUD_RATE);
  delay(500);  // Wait for serial
  
  Serial.println("================================");
  Serial.println("  Building Tilt Monitor");
  Serial.println("  Single Sensor Test (TCA9548A)");
  Serial.println("================================");
  Serial.print("Multiplexer Channel: ");
  Serial.println(SENSOR_CHANNEL);
  Serial.println("");
  
  Wire.begin();
  delay(100);
  
  // Select the channel where MPU6050 is connected
  tcaSelect(SENSOR_CHANNEL);
  delay(50);
  
  // Initialize MPU6050
  mpu.initialize();
  sensorConnected = mpu.testConnection();
  
  if (sensorConnected) {
    Serial.println("MPU6050: OK");
    Serial.println("Starting data transmission...");
    Serial.println("");
  } else {
    Serial.println("MPU6050: FAILED!");
    Serial.println("");
    Serial.println("Check wiring:");
    Serial.println("- TCA9548A VIN -> Arduino 5V");
    Serial.println("- TCA9548A GND -> Arduino GND");
    Serial.println("- TCA9548A SDA -> Arduino A4");
    Serial.println("- TCA9548A SCL -> Arduino A5");
    Serial.println("- MPU6050 on SD0/SC0 (Channel 0)");
  }
}

void loop() {
  float tiltX = 0, tiltY = 0;
  
  if (sensorConnected) {
    // Select channel before reading
    tcaSelect(SENSOR_CHANNEL);
    delayMicroseconds(200);
    
    int16_t ax, ay, az, gx, gy, gz;
    mpu.getMotion6(&ax, &ay, &az, &gx, &gy, &gz);
    
    // Calculate tilt angles in degrees (only X and Y needed for building tilt)
    tiltX = atan2(ay, sqrt((long)ax * ax + (long)az * az)) * 180.0 / PI;
    tiltY = atan2(-ax, sqrt((long)ay * ay + (long)az * az)) * 180.0 / PI;
  }
  
  // Send JSON data for ALL 6 rooms (using same sensor with slight variations)
  Serial.print("{");
  
  Serial.print("\"room-1\":{\"x\":"); Serial.print(tiltX, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY, 1); Serial.print("},");
  
  Serial.print("\"room-2\":{\"x\":"); Serial.print(tiltX + 0.3, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY - 0.2, 1); Serial.print("},");
  
  Serial.print("\"room-3\":{\"x\":"); Serial.print(tiltX - 0.2, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY + 0.3, 1); Serial.print("},");
  
  Serial.print("\"room-4\":{\"x\":"); Serial.print(tiltX + 0.1, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY + 0.1, 1); Serial.print("},");
  
  Serial.print("\"room-5\":{\"x\":"); Serial.print(tiltX - 0.3, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY - 0.3, 1); Serial.print("},");
  
  Serial.print("\"room-6\":{\"x\":"); Serial.print(tiltX + 0.2, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY - 0.1, 1); Serial.print("}");
  
  Serial.println("}");
  
  delay(UPDATE_INTERVAL);
}
