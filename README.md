# LoRaWAN_Vehicle_Tracking_System
Vehicle tracking and diagnostic data transmission using GPS,OBD ELM327, Python CSV replay and LoRA.
A low-cost LoRaWAN-based vehicle tracking and diagnostic monitoring system integrating GPS positioning with OBD-II engine data.

##  Project Overview

This system demonstrates the feasibility of using Low Power Wide Area Networks (LPWAN) for automotive telematics applications requiring long-range communication, minimal energy consumption, and low operational costs.

##  Hardware Components

- **Heltec ESP32 LoRa V2** - Main microcontroller with integrated SX1276 LoRa radio
- **NEO-6M GPS Module** - Position tracking (±2.5m accuracy)
- **ELM327 Bluetooth OBD-II Adapter / MCP2515 CAN Bus Module** - Vehicle diagnostics interface
- **LoRaWAN Gateway** - University infrastructure (EU868 band)

##  System Features

### Real-Time GPS Tracking
- **±2.5m accuracy** using NEO-6M GPS module
- Live position updates on interactive web map
- Historical route playback
- Geofencing capabilities (planned)

### OBD-II Diagnostics
- Engine RPM monitoring
- Vehicle speed tracking
- Coolant temperature readings
- Expandable to 70+ OBD-II PIDs

### LoRaWAN Communication
- **Long-range:** Up to 10km in urban areas
- **Low power:** Months of operation on battery
- **Compact payloads:** 14 bytes per transmission
- **EU868 frequency band** compliance

### Web Dashboard
- **Real-time updates** via WebSocket
- **Interactive maps** powered by Leaflet.js
- **Time-series charts** using Chart.js
- **Responsive design** (desktop & mobile)
- **Deployed on Heroku** for 24/7 access

##  Architecture
```
Vehicle → ELM327 → Data Logger → Python Bridge → ESP32 + GPS data
    → LoRaWAN Gateway → Loriot Server → Node.js Dashboard → Browser
```

### Data Flow
1. **Vehicle** → OBD-II diagnostic data via CAN bus
2. **ELM327** → Bluetooth transmission to data logger
3. **Data Logger** → CSV export of RPM, speed, temperature
4. **Python Script** → Serial replay to ESP32
5. **ESP32** → Combines GPS + diagnostics, encodes 14-byte payload
6. **LoRaWAN Gateway** → Forwards to Loriot cloud server
7. **Node.js Server** → Receives via WebSocket, decodes payload
8. **Web Browser** → Real-time visualization on maps & charts







## Results

- GPS accuracy: ±2.5m CEP
- End-to-end latency: <2 seconds
- Hardware cost: <€50
- Successful LoRaWAN uplinks


##  Acknowledgments

- **[Obuda University]** - LoRaWAN infrastructure and support
- **Loriot** - Network server platform
- **LMIC Library** - Arduino LoRaWAN implementation
- **OpenStreetMap** - Map tile data
- **Heltec Automation** - ESP32 hardware support
- **[Doniz Borsos, Varga Arpad]** - Academic guidance and gateway access



