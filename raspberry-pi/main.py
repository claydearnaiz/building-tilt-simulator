#!/usr/bin/env python3
"""
Building Tilt Monitor - Raspberry Pi Firebase Server

Reads sensor data from Arduino via USB serial and pushes to Firebase Realtime Database.
Also stores historical data for charting.

Data Flow:
    6x MPU6050 -> Arduino -> Serial USB -> Raspberry Pi (Python) -> Firebase -> React App

Usage:
    python main.py

Author: Building Tilt Monitor Project
"""

import json
import sys
import os
import time
import signal
from datetime import datetime
from pathlib import Path
from collections import deque

# Fix Windows console encoding
if sys.platform == 'win32':
    os.system('chcp 65001 >nul 2>&1')
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except:
        pass

import serial
import serial.tools.list_ports
import firebase_admin
from firebase_admin import credentials, db

from config import (
    SERIAL_PORT, 
    BAUD_RATE, 
    DATABASE_URL, 
    SERVICE_ACCOUNT_KEY,
    UPDATE_LOG_INTERVAL,
    RECONNECT_DELAY,
    HEALTH_CHECK_INTERVAL
)

# History settings
HISTORY_MAX_POINTS = 50  # Keep last 50 readings per room
HISTORY_SAVE_INTERVAL = 5  # Save to history every N updates (0.5 seconds at 10Hz)


class BuildingTiltMonitor:
    def __init__(self):
        self.serial_port = None
        self.sensors_ref = None
        self.history_ref = None
        self.alerts_ref = None
        self.update_count = 0
        self.last_update_time = time.time()
        self.running = True
        
        # History buffer for each room
        self.history_buffer = {
            'room-1': deque(maxlen=HISTORY_MAX_POINTS),
            'room-2': deque(maxlen=HISTORY_MAX_POINTS),
            'room-3': deque(maxlen=HISTORY_MAX_POINTS),
            'room-4': deque(maxlen=HISTORY_MAX_POINTS),
            'room-5': deque(maxlen=HISTORY_MAX_POINTS),
            'room-6': deque(maxlen=HISTORY_MAX_POINTS),
        }
        
        # Alert thresholds (can be updated from Firebase)
        self.thresholds = {
            'warning': 8.0,
            'critical': 18.0
        }
        
        # Track last alert state to avoid duplicate alerts
        self.last_alert_state = {}
        
        # Setup signal handlers for graceful shutdown
        signal.signal(signal.SIGINT, self._signal_handler)
        signal.signal(signal.SIGTERM, self._signal_handler)
    
    def _signal_handler(self, signum, frame):
        """Handle shutdown signals gracefully."""
        print("\n[SHUTDOWN] Stopping...")
        self.running = False
        if self.serial_port and self.serial_port.is_open:
            self.serial_port.close()
        sys.exit(0)
    
    def _print_banner(self):
        """Print startup banner."""
        print("=" * 50)
        print("  Building Tilt Monitor - Raspberry Pi")
        print("  Python Firebase Server")
        print("=" * 50)
        print(f"Serial Port: {SERIAL_PORT}")
        print(f"Baud Rate: {BAUD_RATE}")
        print(f"Firebase DB: {DATABASE_URL}")
        print(f"History Points: {HISTORY_MAX_POINTS}")
        print()
    
    def init_firebase(self):
        """Initialize Firebase Admin SDK."""
        key_path = Path(SERVICE_ACCOUNT_KEY)
        
        if not key_path.exists():
            print("[ERROR] serviceAccountKey.json not found!")
            print()
            print("To fix this:")
            print("1. Go to Firebase Console -> Project Settings -> Service Accounts")
            print("2. Click 'Generate new private key'")
            print(f"3. Save as '{SERVICE_ACCOUNT_KEY}' in this folder")
            print()
            sys.exit(1)
        
        try:
            cred = credentials.Certificate(str(key_path))
            firebase_admin.initialize_app(cred, {
                'databaseURL': DATABASE_URL
            })
            self.sensors_ref = db.reference('sensors')
            self.history_ref = db.reference('history')
            self.alerts_ref = db.reference('alerts')
            
            # Initialize thresholds in Firebase if not exists
            thresholds_ref = db.reference('settings/thresholds')
            existing = thresholds_ref.get()
            if not existing:
                thresholds_ref.set(self.thresholds)
            else:
                self.thresholds = existing
            
            print("[OK] Firebase initialized successfully")
        except Exception as e:
            print(f"[ERROR] Firebase initialization failed: {e}")
            sys.exit(1)
    
    def find_arduino_port(self):
        """Auto-detect Arduino port."""
        patterns = ['/dev/ttyUSB', '/dev/ttyACM', 'COM']
        ports = serial.tools.list_ports.comports()
        
        for port in ports:
            for pattern in patterns:
                if pattern in port.device:
                    print(f"   Found: {port.device} - {port.description}")
                    return port.device
        return None
    
    def connect_serial(self):
        """Connect to Arduino via serial port."""
        port_to_use = SERIAL_PORT
        
        try:
            self.serial_port = serial.Serial(
                port=port_to_use,
                baudrate=BAUD_RATE,
                timeout=1
            )
            print(f"[OK] Arduino connected on {port_to_use}")
            return True
            
        except serial.SerialException:
            print(f"[WARN] Port {SERIAL_PORT} not found, auto-detecting...")
            detected_port = self.find_arduino_port()
            
            if not detected_port:
                print("[ERROR] No Arduino found!")
                print()
                print("Check:")
                print("1. Arduino is connected via USB")
                print("2. Run: ls /dev/ttyUSB* /dev/ttyACM*  (Linux)")
                print("   Or check Device Manager (Windows)")
                print("3. Update SERIAL_PORT in config.py or .env file")
                return False
            
            try:
                self.serial_port = serial.Serial(
                    port=detected_port,
                    baudrate=BAUD_RATE,
                    timeout=1
                )
                print(f"[OK] Arduino connected on {detected_port}")
                return True
            except serial.SerialException as e:
                print(f"[ERROR] Failed to connect: {e}")
                return False
    
    def check_alerts(self, data):
        """Check sensor data against thresholds and create alerts."""
        current_time = datetime.now().isoformat()
        
        for room_id, values in data.items():
            severity = max(abs(values.get('x', 0)), abs(values.get('y', 0)))
            
            # Determine alert level
            if severity >= self.thresholds['critical']:
                level = 'critical'
            elif severity >= self.thresholds['warning']:
                level = 'warning'
            else:
                level = 'stable'
            
            # Check if alert state changed
            last_level = self.last_alert_state.get(room_id, 'stable')
            
            if level != last_level and level != 'stable':
                # New alert! Push to Firebase
                alert = {
                    'room': room_id,
                    'level': level,
                    'severity': round(severity, 1),
                    'x': values.get('x', 0),
                    'y': values.get('y', 0),
                    'timestamp': current_time
                }
                self.alerts_ref.push(alert)
                print(f"[ALERT] {room_id}: {level.upper()} - {severity:.1f} degrees")
            
            self.last_alert_state[room_id] = level
    
    def save_history(self, data):
        """Save current readings to history."""
        current_time = datetime.now().strftime("%H:%M:%S")
        
        history_data = {}
        for room_id, values in data.items():
            if room_id in self.history_buffer:
                # Add to local buffer
                point = {
                    't': current_time,
                    'x': round(values.get('x', 0), 1),
                    'y': round(values.get('y', 0), 1)
                }
                self.history_buffer[room_id].append(point)
                
                # Convert deque to list for Firebase
                history_data[room_id] = list(self.history_buffer[room_id])
        
        # Update Firebase with full history
        self.history_ref.set(history_data)
    
    def process_line(self, line: str):
        """Process a line of data from Arduino."""
        line = line.strip()
        
        if not line or not line.startswith('{'):
            return
        
        try:
            data = json.loads(line)
            
            # Push current readings to Firebase
            self.sensors_ref.set(data)
            
            # Check for alerts
            self.check_alerts(data)
            
            self.update_count += 1
            self.last_update_time = time.time()
            
            # Save history periodically
            if self.update_count % HISTORY_SAVE_INTERVAL == 0:
                self.save_history(data)
            
            # Log every N updates
            if self.update_count % UPDATE_LOG_INTERVAL == 0:
                timestamp = datetime.now().strftime("%H:%M:%S")
                print(f"[FIREBASE] [{timestamp}] Updated ({self.update_count} total)")
                
        except json.JSONDecodeError:
            pass
        except Exception as e:
            print(f"[WARN] Error pushing to Firebase: {e}")
    
    def run(self):
        """Main loop - read serial data and push to Firebase."""
        self._print_banner()
        self.init_firebase()
        
        if not self.connect_serial():
            print(f"[RETRY] Retrying in {RECONNECT_DELAY} seconds...")
            time.sleep(RECONNECT_DELAY)
            if not self.connect_serial():
                sys.exit(1)
        
        print()
        print("   Pushing sensor data to Firebase...")
        print("   History & alerts enabled!")
        print("   React Native app will receive data automatically!")
        print()
        print("Press Ctrl+C to stop")
        print("=" * 50)
        print()
        
        last_health_check = time.time()
        
        while self.running:
            try:
                if self.serial_port.in_waiting > 0:
                    line = self.serial_port.readline().decode('utf-8', errors='ignore')
                    self.process_line(line)
                
                current_time = time.time()
                if (current_time - last_health_check) > HEALTH_CHECK_INTERVAL:
                    last_health_check = current_time
                    time_since_update = current_time - self.last_update_time
                    
                    if time_since_update > HEALTH_CHECK_INTERVAL and self.update_count > 0:
                        print(f"[WARN] No data received for {int(time_since_update)} seconds")
                
                time.sleep(0.01)
                
            except serial.SerialException as e:
                print(f"[ERROR] Serial error: {e}")
                print(f"[RETRY] Reconnecting in {RECONNECT_DELAY} seconds...")
                time.sleep(RECONNECT_DELAY)
                self.connect_serial()
                
            except Exception as e:
                print(f"[ERROR] Unexpected error: {e}")
                time.sleep(1)


def main():
    monitor = BuildingTiltMonitor()
    monitor.run()


if __name__ == "__main__":
    main()
