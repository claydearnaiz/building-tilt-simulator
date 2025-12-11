/**
 * Building Tilt Monitor - Single Sensor Test
 * 
 * Simple test sketch for 1 MPU6050 sensor without multiplexer.
 * Use this to verify your sensor and connection work before
 * scaling up to 6 sensors.
 * 
 * Wiring (Direct connection - NO multiplexer needed):
 * ─────────────────────────────────────────────────────
 *   Arduino         MPU6050
 *   ───────         ───────
 *   5V      ──────► VCC
 *   GND     ──────► GND
 *   A4 (SDA)──────► SDA
 *   A5 (SCL)──────► SCL
 * 
 * Libraries Required:
 * - Wire (built-in)
 * - MPU6050 by Electronic Cats (install via Library Manager)
 */

#include <Wire.h>
#include <MPU6050.h>

MPU6050 mpu;

// Which room to simulate (change 1-6 to test different rooms in the app)
const int ROOM_NUMBER = 1;

void setup() {
  Serial.begin(115200);
  while (!Serial);
  
  Serial.println("\n================================");
  Serial.println("  Single MPU6050 Test");
  Serial.println("================================\n");
  
  Wire.begin();
  mpu.initialize();
  
  if (mpu.testConnection()) {
    Serial.println("✅ MPU6050 connected successfully!");
    Serial.println("   Sending data as room-" + String(ROOM_NUMBER));
    Serial.println("\n   Tilt the sensor to see values change.\n");
  } else {
    Serial.println("❌ MPU6050 connection failed!");
    Serial.println("   Check your wiring:");
    Serial.println("   - VCC -> 5V (or 3.3V)");
    Serial.println("   - GND -> GND");
    Serial.println("   - SDA -> A4");
    Serial.println("   - SCL -> A5");
    while (1); // Stop here
  }
}

void loop() {
  int16_t ax, ay, az, gx, gy, gz;
  mpu.getMotion6(&ax, &ay, &az, &gx, &gy, &gz);
  
  // Calculate tilt angles in degrees
  float tiltX = atan2(ay, sqrt((long)ax * ax + (long)az * az)) * 180.0 / PI;
  float tiltY = atan2(-ax, sqrt((long)ay * ay + (long)az * az)) * 180.0 / PI;
  float tiltZ = atan2(az, sqrt((long)ax * ax + (long)ay * ay)) * 180.0 / PI;
  
  // Send JSON data for the selected room
  // The app expects: {"room-1":{"x":0.0,"y":0.0,"z":0.0}, ...}
  Serial.print("{\"room-");
  Serial.print(ROOM_NUMBER);
  Serial.print("\":{\"x\":");
  Serial.print(tiltX, 1);
  Serial.print(",\"y\":");
  Serial.print(tiltY, 1);
  Serial.print(",\"z\":");
  Serial.print(tiltZ, 1);
  Serial.println("}}");
  
  delay(100); // 10Hz update rate
}

