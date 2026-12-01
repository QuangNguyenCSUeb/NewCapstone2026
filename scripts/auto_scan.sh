#!/bin/bash
# Raspberry Pi auto-scan: collect diagnostics and copy them to the Ubuntu VM.
# INTERVAL=1 is 60 minutes. Use a smaller value only for testing.

INTERVAL=1
VM_USER="luser"
VM_HOST="172.20.10.4"
REMOTE_PATH="/home/luser/scan_output.txt"
LOCAL_PATH="/home/pi/scan_output.txt"

while true; do
  (uname -a && ip addr && lscpu && free -h && df -h && uptime) &> "$LOCAL_PATH"
  scp "$LOCAL_PATH" "${VM_USER}@${VM_HOST}:${REMOTE_PATH}"
  sleep $((INTERVAL * 60))
done
