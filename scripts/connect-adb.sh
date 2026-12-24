#!/bin/bash
# ADB persistent connection script
# Run once to establish Wi-Fi ADB connection

set -e

IP="${1:-192.168.1.100}"
PORT="${2:-5555}"

echo "=== Mobile Agent ADB Connection Script ==="
echo ""

# Step 1: Enable TCP/IP mode on device
echo "[1/4] Enabling TCP/IP mode on port $PORT..."
adb tcpip $PORT

# Step 2: Connect to device
echo "[2/4] Connecting to $IP:$PORT..."
adb connect $IP:$PORT

# Step 3: Verify connection
echo "[3/4] Verifying connection..."
adb devices

# Step 4: Set up auto-reconnect environment
echo "[4/4] Setting up auto-reconnect..."
export ADB_MDNS_AUTO_CONNECT=all
echo "ADB_MDNS_AUTO_CONNECT=all"

echo ""
echo "=== Connection established ==="
echo "Run: cd adb-bridge && npm start"
echo "To monitor: adb devices -l"