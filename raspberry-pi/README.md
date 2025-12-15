# Building Tilt Monitor - Raspberry Pi Server

Python-based server that reads sensor data from Arduino and pushes to Firebase.

## Data Flow

```
6x MPU6050 sensors → TCA9548A → Arduino → USB Serial → Raspberry Pi (Python) → Firebase → React App
```

## Quick Setup

### 1. Install Dependencies

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Python 3 and pip (usually pre-installed)
sudo apt install -y python3 python3-pip python3-venv

# Create virtual environment (recommended)
python3 -m venv venv
source venv/bin/activate

# Install Python packages
pip install -r requirements.txt
```

### 2. Configure Firebase

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project → Project Settings → Service Accounts
3. Click "Generate new private key"
4. Save the file as `serviceAccountKey.json` in this folder

### 3. Configure Serial Port

Find your Arduino port:
```bash
ls /dev/ttyUSB* /dev/ttyACM*
```

Edit `.env` file (copy from `.env.example`):
```bash
cp .env.example .env
nano .env
```

Update `SERIAL_PORT` if needed (default: `/dev/ttyUSB0`)

### 4. Run the Server

```bash
python main.py
```

## Auto-Start on Boot (Optional)

### Using systemd (Recommended)

1. Create service file:
```bash
sudo nano /etc/systemd/system/building-tilt.service
```

2. Add this content:
```ini
[Unit]
Description=Building Tilt Monitor
After=network.target

[Service]
Type=simple
User=pi
WorkingDirectory=/home/pi/building-tilt-simulator/raspberry-pi
ExecStart=/home/pi/building-tilt-simulator/raspberry-pi/venv/bin/python main.py
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

3. Enable and start:
```bash
sudo systemctl daemon-reload
sudo systemctl enable building-tilt
sudo systemctl start building-tilt
```

4. Check status:
```bash
sudo systemctl status building-tilt
```

### View Logs
```bash
journalctl -u building-tilt -f
```

## Troubleshooting

### Serial Port Permission Denied
```bash
sudo usermod -a -G dialout $USER
# Then logout and login again
```

### No Arduino Found
- Check USB connection
- List available ports: `ls /dev/tty*`
- Update `SERIAL_PORT` in `.env`

### Firebase Errors
- Verify `serviceAccountKey.json` exists
- Check database URL matches your Firebase project
- Ensure Realtime Database rules allow write access

## Files

| File | Description |
|------|-------------|
| `main.py` | Main server script |
| `config.py` | Configuration settings |
| `requirements.txt` | Python dependencies |
| `.env.example` | Environment template |
| `serviceAccountKey.json` | Firebase credentials (you must create this) |



