#!/usr/bin/env python3
"""
Firebase Test Script - Simulates sensor data without Arduino
Includes history storage and alert checking.
"""

import json
import math
import random
import time
import sys
import os
from datetime import datetime
from pathlib import Path
from collections import deque

# Force unbuffered output
os.environ['PYTHONUNBUFFERED'] = '1'

import firebase_admin
from firebase_admin import credentials, db

from config import DATABASE_URL, SERVICE_ACCOUNT_KEY

# Room configuration (matches React Native app)
ROOMS = ['room-1', 'room-2', 'room-3', 'room-4', 'room-5', 'room-6']
HISTORY_MAX_POINTS = 50
HISTORY_SAVE_INTERVAL = 5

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
        
        # Initialize thresholds if not exists
        thresholds_ref = db.reference('settings/thresholds')
        existing = thresholds_ref.get()
        if not existing:
            thresholds_ref.set({'warning': 8.0, 'critical': 18.0})
        
        return {
            'sensors': db.reference('sensors'),
            'history': db.reference('history'),
            'alerts': db.reference('alerts'),
            'thresholds': thresholds_ref
        }
    except Exception as e:
        log(f"[ERROR] Firebase initialization failed: {e}")
        sys.exit(1)

def generate_sensor_data(base_time):
    """Generate simulated sensor data with slight variations."""
    data = {}
    
    for i, room in enumerate(ROOMS):
        phase = base_time + (i * 0.5)
        
        # Base tilt angles (simulating building sway)
        base_x = 5.0 * math.sin(phase * 0.3)  # Slightly larger to trigger alerts
        base_y = 4.0 * math.cos(phase * 0.25)
        
        # Add room-specific variation
        variation_x = random.uniform(-1.0, 1.0)
        variation_y = random.uniform(-1.0, 1.0)
        
        # Occasionally spike to trigger alerts (every ~30 seconds for one room)
        if i == int(base_time / 3) % 6 and int(base_time) % 30 < 5:
            base_x += random.uniform(8, 15)
        
        data[room] = {
            'x': round(base_x + variation_x + (i * 0.3), 1),
            'y': round(base_y + variation_y - (i * 0.2), 1),
            'z': round(random.uniform(-1, 1), 1)
        }
    
    return data

def main():
    log("=" * 50)
    log("  Building Tilt Monitor - Firebase Test")
    log("  (Simulated Sensor Data with History & Alerts)")
    log("=" * 50)
    log("")
    
    # Initialize Firebase
    refs = init_firebase()
    sensors_ref = refs['sensors']
    history_ref = refs['history']
    alerts_ref = refs['alerts']
    
    # History buffers
    history_buffer = {room: deque(maxlen=HISTORY_MAX_POINTS) for room in ROOMS}
    last_alert_state = {}
    thresholds = {'warning': 8.0, 'critical': 18.0}
    
    log("")
    log("[LIVE] Sending simulated sensor data to Firebase...")
    log("       History & alerts enabled!")
    log("       Open your React Native app to see live updates!")
    log("")
    log("Press Ctrl+C to stop")
    log("=" * 50)
    log("")
    
    update_count = 0
    start_time = time.time()
    
    try:
        while True:
            elapsed = time.time() - start_time
            data = generate_sensor_data(elapsed)
            
            # Push current readings
            sensors_ref.set(data)
            update_count += 1
            
            # Check alerts
            current_time = datetime.now().isoformat()
            for room_id, values in data.items():
                severity = max(abs(values['x']), abs(values['y']))
                
                if severity >= thresholds['critical']:
                    level = 'critical'
                elif severity >= thresholds['warning']:
                    level = 'warning'
                else:
                    level = 'stable'
                
                last_level = last_alert_state.get(room_id, 'stable')
                if level != last_level and level != 'stable':
                    alert = {
                        'room': room_id,
                        'level': level,
                        'severity': round(severity, 1),
                        'x': values['x'],
                        'y': values['y'],
                        'timestamp': current_time
                    }
                    alerts_ref.push(alert)
                    log(f"[ALERT] {room_id}: {level.upper()} - {severity:.1f} degrees")
                
                last_alert_state[room_id] = level
            
            # Save history periodically
            if update_count % HISTORY_SAVE_INTERVAL == 0:
                time_str = datetime.now().strftime("%H:%M:%S")
                history_data = {}
                for room_id, values in data.items():
                    point = {'t': time_str, 'x': values['x'], 'y': values['y']}
                    history_buffer[room_id].append(point)
                    history_data[room_id] = list(history_buffer[room_id])
                history_ref.set(history_data)
            
            # Log every 10 updates
            if update_count % 10 == 0:
                timestamp = datetime.now().strftime("%H:%M:%S")
                sample = data['room-1']
                log(f"[FIREBASE] [{timestamp}] Update #{update_count} | Room-1: x={sample['x']:+.1f} y={sample['y']:+.1f}")
            
            time.sleep(0.1)
            
    except KeyboardInterrupt:
        log("")
        log(f"[STOPPED] After {update_count} updates")
        log("")

if __name__ == "__main__":
    main()
