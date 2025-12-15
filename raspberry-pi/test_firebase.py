#!/usr/bin/env python3
"""
Firebase Test Script - Simulates sensor data without Arduino
Optimized for real-time performance.
"""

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

# Room configuration
ROOMS = ['room-1', 'room-2', 'room-3', 'room-4', 'room-5', 'room-6']

def log(msg):
    print(msg, flush=True)

def init_firebase():
    """Initialize Firebase Admin SDK."""
    key_path = Path(SERVICE_ACCOUNT_KEY)
    
    if not key_path.exists():
        log("[ERROR] serviceAccountKey.json not found!")
        sys.exit(1)
    
    try:
        cred = credentials.Certificate(str(key_path))
        firebase_admin.initialize_app(cred, {'databaseURL': DATABASE_URL})
        log("[OK] Firebase initialized")
        
        # Initialize thresholds if not exists
        thresholds_ref = db.reference('settings/thresholds')
        if not thresholds_ref.get():
            thresholds_ref.set({'warning': 8.0, 'critical': 18.0})
        
        return db.reference('sensors')
    except Exception as e:
        log(f"[ERROR] Firebase failed: {e}")
        sys.exit(1)

def generate_sensor_data(elapsed):
    """Generate smooth, realistic sensor data."""
    data = {}
    
    for i, room in enumerate(ROOMS):
        # Each room has slightly different phase
        phase = elapsed + (i * 0.3)
        
        # Gentle sine wave motion (realistic building sway)
        base_x = 3.0 * math.sin(phase * 0.2)
        base_y = 2.5 * math.cos(phase * 0.15)
        
        # Small random noise
        noise_x = random.uniform(-0.3, 0.3)
        noise_y = random.uniform(-0.3, 0.3)
        
        # Occasional larger tilt (simulates wind gust)
        if random.random() < 0.02:  # 2% chance
            base_x += random.uniform(-5, 5)
            base_y += random.uniform(-5, 5)
        
        data[room] = {
            'x': round(base_x + noise_x, 1),
            'y': round(base_y + noise_y, 1)
        }
    
    return data

def main():
    log("=" * 45)
    log("  Building Tilt Monitor - Test Mode")
    log("=" * 45)
    
    sensors_ref = init_firebase()
    
    log("")
    log("[LIVE] Sending data to Firebase...")
    log("       Press Ctrl+C to stop")
    log("")
    
    update_count = 0
    start_time = time.time()
    
    try:
        while True:
            elapsed = time.time() - start_time
            data = generate_sensor_data(elapsed)
            
            # Send to Firebase (fast - just current readings)
            sensors_ref.set(data)
            update_count += 1
            
            # Log every 20 updates (~2 seconds)
            if update_count % 20 == 0:
                ts = datetime.now().strftime("%H:%M:%S")
                r1 = data['room-1']
                log(f"[{ts}] #{update_count} | x={r1['x']:+.1f}° y={r1['y']:+.1f}°")
            
            # 10Hz update rate
            time.sleep(0.1)
            
    except KeyboardInterrupt:
        log(f"\n[STOPPED] {update_count} updates sent")

if __name__ == "__main__":
    main()
