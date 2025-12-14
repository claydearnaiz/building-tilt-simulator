/**
 * Building Tilt Monitor - Single Sensor Test
 * 
 * Simple test sketch for 1 MPU6050 sensor without multiplexer.
 * Sends data for all 6 rooms (simulating a full setup).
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
bool sensorConnected = false;

void setup() {
  Serial.begin(115200);
  while (!Serial);
  
  Serial.println("================================");
  Serial.println("  Building Tilt Monitor");
  Serial.println("  Single Sensor Test");
  Serial.println("================================");
  
  Wire.begin();
  delay(100);
  
  mpu.initialize();
  sensorConnected = mpu.testConnection();
  
  if (sensorConnected) {
    Serial.println("MPU6050: OK");
    Serial.println("Starting data transmission...");
    Serial.println("");
  } else {
    Serial.println("MPU6050: FAILED!");
    Serial.println("Check wiring: VCC->5V, GND->GND, SDA->A4, SCL->A5");
  }
}

void loop() {
  float tiltX = 0, tiltY = 0, tiltZ = 0;
  
  if (sensorConnected) {
    int16_t ax, ay, az, gx, gy, gz;
    mpu.getMotion6(&ax, &ay, &az, &gx, &gy, &gz);
    
    // Calculate tilt angles in degrees
    tiltX = atan2(ay, sqrt((long)ax * ax + (long)az * az)) * 180.0 / PI;
    tiltY = atan2(-ax, sqrt((long)ay * ay + (long)az * az)) * 180.0 / PI;
    tiltZ = atan2(az, sqrt((long)ax * ax + (long)ay * ay)) * 180.0 / PI;
  }
  
  // Send JSON data for ALL 6 rooms (using same sensor data)
  // This simulates a full 6-sensor setup
  Serial.print("{");
  Serial.print("\"room-1\":{\"x\":"); Serial.print(tiltX, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY, 1);
  Serial.print(",\"z\":"); Serial.print(tiltZ, 1); Serial.print("},");
  
  Serial.print("\"room-2\":{\"x\":"); Serial.print(tiltX + 0.5, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY - 0.3, 1);
  Serial.print(",\"z\":"); Serial.print(tiltZ, 1); Serial.print("},");
  
  Serial.print("\"room-3\":{\"x\":"); Serial.print(tiltX - 0.2, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY + 0.4, 1);
  Serial.print(",\"z\":"); Serial.print(tiltZ, 1); Serial.print("},");
  
  Serial.print("\"room-4\":{\"x\":"); Serial.print(tiltX + 0.3, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY + 0.2, 1);
  Serial.print(",\"z\":"); Serial.print(tiltZ, 1); Serial.print("},");
  
  Serial.print("\"room-5\":{\"x\":"); Serial.print(tiltX - 0.4, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY - 0.5, 1);
  Serial.print(",\"z\":"); Serial.print(tiltZ, 1); Serial.print("},");
  
  Serial.print("\"room-6\":{\"x\":"); Serial.print(tiltX + 0.1, 1);
  Serial.print(",\"y\":"); Serial.print(tiltY + 0.1, 1);
  Serial.print(",\"z\":"); Serial.print(tiltZ, 1); Serial.print("}");
  
  Serial.println("}");
  
  delay(100); // 10Hz update rate
}
