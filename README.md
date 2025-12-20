# LoRaWAN_Vehicle_Tracking_System
Vehicle tracking and diagnostic data transmission using GPS,OBD ELM327, Python CSV replay and LoRA

# LoRaWAN Vehicle Telematics System

A low-cost LoRaWAN-based vehicle tracking and diagnostic monitoring system integrating GPS positioning with OBD-II engine data.

##  Project Overview

This system demonstrates the feasibility of using Low Power Wide Area Networks (LPWAN) for automotive telematics applications requiring long-range communication, minimal energy consumption, and low operational costs.

##  Hardware Components

- **Heltec ESP32 LoRa V2** - Main microcontroller with integrated SX1276 LoRa radio
- **NEO-6M GPS Module** - Position tracking (±2.5m accuracy)
- **ELM327 Bluetooth OBD-II Adapter** - Vehicle diagnostics interface
- **LoRaWAN Gateway** - University infrastructure (EU868 band)

##  System Features

- Real-time GPS tracking with coordinate transmission
- OBD-II diagnostic data acquisition (RPM, speed, temperature)
- Compact 14-byte LoRaWAN payloads via ABP activation
- Web-based dashboard with real-time visualization
- Interactive maps (Leaflet.js) and time-series charts (Chart.js)
- WebSocket integration with Loriot network server

##  Architecture
```
Vehicle → ELM327 → Data Logger → Python Bridge → ESP32 + GPS 
    → LoRaWAN Gateway → Loriot Server → Node.js Dashboard → Browser
```

## Project Structure

├── firmware/              # ESP32 Arduino code
├── dashboard/            # Web visualization
│   ├── server.js         # Node.js backend
│   ├── public/           # Frontend files
│   └── package.json
├── python-bridge/        # Data acquisition
└── docs/                 # Documentation




### Dashboard Setup

cd dashboard
npm install
node server.js
# Open http://localhost:3000


## Results

GPS accuracy: ±2.5m CEP
End-to-end latency: <2 seconds
Hardware cost: <€50
Successful LoRaWAN uplinks






