#!/usr/bin/env python3
"""
Firebase Test Script - Simulates sensor data without Arduino
Run this to test Firebase connection before hardware is ready.
"""

import json
import math
import random
import time
import sys
import os
from datetime import datetime
from pathlib import Path

# Force unbuffered output
os.environ['PYTHONUNBUFFERED'] = '1'

import firebase_admin
from firebase_admin import credentials, db

from config import DATABASE_URL, SERVICE_ACCOUNT_KEY

# Room configuration (matches React Native app)
ROOMS = ['room-1', 'room-2', 'room-3', 'room-4', 'room-5', 'room-6']

def log(msg):
    """Print with immediate flush."""
    print(msg, flush=True)

def init_firebase():
    """Initialize Firebase Admin SDK."""
    key_path = Path(SERVICE_ACCOUNT_KEY)
    
    if not key_path.exists():
        log("[ERROR] serviceAccountKey.json not found!")
        log("")
        log("To fix this:")
        log("1. Go to Firebase Console -> Project Settings -> Service Accounts")
        log("2. Click 'Generate new private key'")
        log(f"3. Save as '{SERVICE_ACCOUNT_KEY}' in this folder")
        sys.exit(1)
    
    try:
        cred = credentials.Certificate(str(key_path))
        firebase_admin.initialize_app(cred, {'databaseURL': DATABASE_URL})
        log("[OK] Firebase initialized successfully")
        return db.reference('sensors')
    except Exception as e:
        log(f"[ERROR] Firebase initialization failed: {e}")
        sys.exit(1)

def generate_sensor_data(base_time):
    """Generate simulated sensor data with slight variations."""
    data = {}
    
    for i, room in enumerate(ROOMS):
        # Create smooth sine wave motion with room-specific offset
        phase = base_time + (i * 0.5)
        
        # Base tilt angles (simulating building sway)
        base_x = 3.0 * math.sin(phase * 0.5)
        base_y = 2.5 * math.cos(phase * 0.3)
        
        # Add room-specific variation
        variation_x = random.uniform(-0.5, 0.5)
        variation_y = random.uniform(-0.5, 0.5)
        
        data[room] = {
            'x': round(base_x + variation_x + (i * 0.2), 1),
            'y': round(base_y + variation_y - (i * 0.15), 1),
            'z': round(random.uniform(-1, 1), 1)
        }
    
    return data

def main():
    log("=" * 50)
    log("  Building Tilt Monitor - Firebase Test")
    log("  (Simulated Sensor Data)")
    log("=" * 50)
    log("")
    
    # Initialize Firebase
    sensors_ref = init_firebase()
    
    log("")
    log("[LIVE] Sending simulated sensor data to Firebase...")
    log("       Open your React Native app to see live updates!")
    log("")
    log("Press Ctrl+C to stop")
    log("=" * 50)
    log("")
    
    update_count = 0
    start_time = time.time()
    
    try:
        while True:
            # Generate and send data
            elapsed = time.time() - start_time
            data = generate_sensor_data(elapsed)
            
            sensors_ref.set(data)
            update_count += 1
            
            # Log every 10 updates
            if update_count % 10 == 0:
                timestamp = datetime.now().strftime("%H:%M:%S")
                sample = data['room-1']
                log(f"[FIREBASE] [{timestamp}] Update #{update_count} | Room-1: x={sample['x']:+.1f} y={sample['y']:+.1f}")
            
            # 10Hz update rate (same as Arduino)
            time.sleep(0.1)
            
    except KeyboardInterrupt:
        log("")
        log(f"[STOPPED] After {update_count} updates")
        log("")

if __name__ == "__main__":
    main()
