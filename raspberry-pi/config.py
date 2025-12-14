"""
Configuration for Building Tilt Monitor
"""
import os
from dotenv import load_dotenv

load_dotenv()

# Serial Configuration
# Common Raspberry Pi Arduino ports:
# - /dev/ttyUSB0 (most USB-to-serial adapters)
# - /dev/ttyACM0 (Arduino Uno, Mega, etc.)
# For Windows: COM3, COM4, etc.
SERIAL_PORT = os.getenv('SERIAL_PORT', '/dev/ttyUSB0')
BAUD_RATE = int(os.getenv('BAUD_RATE', '115200'))

# Firebase Configuration
DATABASE_URL = os.getenv(
    'DATABASE_URL', 
    'https://building-tilt-default-rtdb.asia-southeast1.firebasedatabase.app'
)

# Path to Firebase service account key
SERVICE_ACCOUNT_KEY = os.getenv('SERVICE_ACCOUNT_KEY', 'serviceAccountKey.json')

# Update settings
UPDATE_LOG_INTERVAL = 20  # Log every N updates
RECONNECT_DELAY = 5  # Seconds to wait before reconnecting
HEALTH_CHECK_INTERVAL = 10  # Seconds between health checks

