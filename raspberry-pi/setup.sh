#!/bin/bash
# Building Tilt Monitor - Raspberry Pi Setup Script

echo "=========================================="
echo "  Building Tilt Monitor Setup"
echo "=========================================="
echo ""

# Check if running on Raspberry Pi
if [ -f /etc/os-release ]; then
    . /etc/os-release
    echo "Detected: $PRETTY_NAME"
fi

echo ""
echo "Step 1: Installing system dependencies..."
sudo apt update
sudo apt install -y python3 python3-pip python3-venv

echo ""
echo "Step 2: Creating Python virtual environment..."
python3 -m venv venv
source venv/bin/activate

echo ""
echo "Step 3: Installing Python packages..."
pip install --upgrade pip
pip install -r requirements.txt

echo ""
echo "Step 4: Setting up configuration..."
if [ ! -f .env ]; then
    cp env.example.txt .env
    echo "Created .env file from template"
else
    echo ".env file already exists"
fi

echo ""
echo "Step 5: Adding user to dialout group (for serial access)..."
sudo usermod -a -G dialout $USER

echo ""
echo "=========================================="
echo "  Setup Complete!"
echo "=========================================="
echo ""
echo "Next steps:"
echo "1. Add serviceAccountKey.json from Firebase Console"
echo "2. Check/edit .env if serial port is different"
echo "3. Run: source venv/bin/activate && python main.py"
echo ""
echo "NOTE: Log out and back in for serial permissions to take effect"



