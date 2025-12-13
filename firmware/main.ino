#include <lmic.h>
#include <hal/hal.h>
#include <SPI.h>
#include <TinyGPS++.h>
#include <HardwareSerial.h>

// LoRaWAN Credentials
static const u4_t DEVADDR = 0x00000000;
static uint8_t NWKSKEY[16] = { 
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
};
static uint8_t APPSKEY[16] = { 
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
};

// LoRa pins
const lmic_pinmap lmic_pins = {
    .nss = 18,
    .rxtx = LMIC_UNUSED_PIN,
    .rst = 14,
    .dio = {26, 35, 34}
};

// GPS
TinyGPSPlus gps;
HardwareSerial GPS_Serial(1);  // Using Serial1 for GPS

// Vehicle data structure
struct VehicleData {
    float latitude;
    float longitude;
    uint16_t rpm;           // 0-16383 RPM
    uint8_t speed;          // 0-255 km/h
    int8_t coolant_temp;    // -128 to +127 °C
    uint8_t satellites;     // GPS satellite count
    bool gps_valid;
    bool vehicle_valid;
} vehicleData;

void os_getArtEui (u1_t*) {}
void os_getDevEui (u1_t*) {}
void os_getDevKey (u1_t*) {}

static osjob_t sendjob;
const unsigned TX_INTERVAL = 60;  // Send every 60 seconds

bool dataReady = false;
unsigned long lastGPSUpdate = 0;
unsigned long lastVehicleUpdate = 0;

// Parse incoming vehicle data from Python script
void parseVehicleData(String data) {
    // Expected format: "rpm,speed,temp"
    // Example: "2500,80,95"
    
    int firstComma = data.indexOf(',');
    int secondComma = data.indexOf(',', firstComma + 1);
    
    if (firstComma > 0 && secondComma > 0) {
        String rpmStr = data.substring(0, firstComma);
        String speedStr = data.substring(firstComma + 1, secondComma);
        String tempStr = data.substring(secondComma + 1);
        
        vehicleData.rpm = rpmStr.toInt();
        vehicleData.speed = speedStr.toInt();
        vehicleData.coolant_temp = tempStr.toInt();
        vehicleData.vehicle_valid = true;
        
        lastVehicleUpdate = millis();
        
        Serial.println("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        Serial.println("📊 VEHICLE DATA UPDATED");
        Serial.print("   RPM: "); Serial.print(vehicleData.rpm); Serial.println(" rpm");
        Serial.print("   Speed: "); Serial.print(vehicleData.speed); Serial.println(" km/h");
        Serial.print("   Coolant: "); Serial.print(vehicleData.coolant_temp); Serial.println(" °C");
        Serial.println("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    }
}

// Create compact binary payload
void createPayload(uint8_t* payload, uint8_t* length) {
    // Payload structure (15 bytes total):
    // [0-3]   Latitude as int32 (degrees * 1,000,000)
    // [4-7]   Longitude as int32 (degrees * 1,000,000)
    // [8-9]   RPM as uint16
    // [10]    Speed as uint8 (km/h)
    // [11]    Coolant temp as int8 (°C)
    // [12]    Satellites as uint8
    // [13]    Status flags (bit 0: GPS valid, bit 1: Vehicle valid)
    
    int32_t lat = (int32_t)(vehicleData.latitude * 1000000.0);
    int32_t lon = (int32_t)(vehicleData.longitude * 1000000.0);
    
    // Latitude (4 bytes)
    payload[0] = (lat >> 24) & 0xFF;
    payload[1] = (lat >> 16) & 0xFF;
    payload[2] = (lat >> 8) & 0xFF;
    payload[3] = lat & 0xFF;
    
    // Longitude (4 bytes)
    payload[4] = (lon >> 24) & 0xFF;
    payload[5] = (lon >> 16) & 0xFF;
    payload[6] = (lon >> 8) & 0xFF;
    payload[7] = lon & 0xFF;
    
    // RPM (2 bytes)
    payload[8] = (vehicleData.rpm >> 8) & 0xFF;
    payload[9] = vehicleData.rpm & 0xFF;
    
    // Speed (1 byte)
    payload[10] = vehicleData.speed;
    
    // Coolant temperature (1 byte, signed)
    payload[11] = (uint8_t)vehicleData.coolant_temp;
    
    // Satellites (1 byte)
    payload[12] = vehicleData.satellites;
    
    // Status flags (1 byte)
    uint8_t status = 0;
    if (vehicleData.gps_valid) status |= 0x01;
    if (vehicleData.vehicle_valid) status |= 0x02;
    payload[13] = status;
    
    *length = 14;
}

void printPayloadHex(uint8_t* payload, uint8_t length) {
    Serial.print("📦 Payload (hex): ");
    for (int i = 0; i < length; i++) {
        if (payload[i] < 0x10) Serial.print("0");
        Serial.print(payload[i], HEX);
        Serial.print(" ");
    }
    Serial.println();
}

void do_send(osjob_t* j) {
    if (LMIC.opmode & OP_TXRXPEND) {
        Serial.println("⚠️  TX already in progress");
        return;
    }
    
    // Check if we have recent data
    unsigned long now = millis();
    bool gpsRecent = (now - lastGPSUpdate) < 10000;  // GPS updated in last 10 seconds
    bool vehicleRecent = (now - lastVehicleUpdate) < 30000;  // Vehicle data in last 30 seconds
    
    if (!gpsRecent && !vehicleRecent) {
        Serial.println("⚠️  No recent data to send");
        os_setTimedCallback(&sendjob, os_getTime() + sec2osticks(10), do_send);
        return;
    }
    
    
    
    // Create payload
    uint8_t payload[14];
    uint8_t payloadLength;
    createPayload(payload, &payloadLength);
    
    // Print current data
    Serial.println("\n📍 GPS DATA:");
    Serial.print("   Latitude:  "); Serial.println(vehicleData.latitude, 6);
    Serial.print("   Longitude: "); Serial.println(vehicleData.longitude, 6);
    Serial.print("   Satellites: "); Serial.println(vehicleData.satellites);
    Serial.print("   Valid: "); Serial.println(vehicleData.gps_valid ? "YES" : "NO");
    
    Serial.println("\n🚗 VEHICLE DATA:");
    Serial.print("   RPM: "); Serial.print(vehicleData.rpm); Serial.println(" rpm");
    Serial.print("   Speed: "); Serial.print(vehicleData.speed); Serial.println(" km/h");
    Serial.print("   Coolant: "); Serial.print(vehicleData.coolant_temp); Serial.println(" °C");
    Serial.print("   Valid: "); Serial.println(vehicleData.vehicle_valid ? "YES" : "NO");
    
    Serial.println();
    printPayloadHex(payload, payloadLength);
    Serial.print("📏 Payload size: "); Serial.print(payloadLength); Serial.println(" bytes");
    
    LMIC_setTxData2(1, payload, payloadLength, 0);
    Serial.println("\n✅ Queued for transmission\n");
}

void onEvent(ev_t ev) {
    switch(ev) {
        case EV_TXSTART:
            
            Serial.print("📻 Frequency: "); Serial.print(LMIC.freq / 1000000.0, 3); Serial.println(" MHz");
            Serial.print("📊 SF: SF"); Serial.println(12 - LMIC.datarate);
            Serial.print("⚡ Power: "); Serial.print(LMIC.txpow); Serial.println(" dBm");
            Serial.print("🔢 Frame Counter: "); Serial.println(LMIC.seqnoUp);
            Serial.println("════════════════════════════════════════\n");
            break;
            
        case EV_TXCOMPLETE:
            
            
            if (LMIC.txrxFlags & TXRX_ACK) {
                Serial.println("🎉 Received ACK from network!");
            }
            
            if (LMIC.dataLen) {
                Serial.print("📥 Downlink ("); Serial.print(LMIC.dataLen); Serial.print(" bytes): ");
                for (int i = 0; i < LMIC.dataLen; i++) {
                    if (LMIC.frame[LMIC.dataBeg + i] < 0x10) Serial.print("0");
                    Serial.print(LMIC.frame[LMIC.dataBeg + i], HEX);
                    Serial.print(" ");
                }
                Serial.println();
            }
            
            Serial.print("\n⏳ Next transmission in "); Serial.print(TX_INTERVAL); Serial.println(" seconds\n");
            Serial.println("════════════════════════════════════════\n");
            
            os_setTimedCallback(&sendjob, os_getTime() + sec2osticks(TX_INTERVAL), do_send);
            break;
            
        default:
            break;
    }
}

void setup() {
    Serial.begin(115200);  // For both debug output AND receiving vehicle data from Python
    delay(3000);
    
    
    // Initialize GPS on Serial1 (RX=16, TX=17)
    GPS_Serial.begin(9600, SERIAL_8N1, 16, 17);
    Serial.println("✅ GPS initialized (9600 baud, RX=16, TX=17)");
    
    // Initialize vehicle data
    vehicleData.latitude = 0.0;
    vehicleData.longitude = 0.0;
    vehicleData.rpm = 0;
    vehicleData.speed = 0;
    vehicleData.coolant_temp = 0;
    vehicleData.satellites = 0;
    vehicleData.gps_valid = false;
    vehicleData.vehicle_valid = false;
    
    Serial.println("✅ Vehicle data structure initialized");
    
    // Initialize LoRaWAN
    #ifdef CFG_eu868
    Serial.println("✅ LoRaWAN Region: EU868");
    #endif
    
    os_init();
    LMIC_reset();
    LMIC_setSession(0x13, DEVADDR, NWKSKEY, APPSKEY);
    LMIC_setSeqnoUp(0);
    LMIC_setLinkCheckMode(0);
    LMIC_setDrTxpow(DR_SF10, 14);
    LMIC_setAdrMode(0);
    
    Serial.println("✅ LoRaWAN initialized");
    Serial.print("   DevAddr: 0x"); Serial.println(DEVADDR, HEX);
    Serial.println("   SF10, 14 dBm");
    
    
    Serial.println("📡 Waiting for GPS fix...");
    Serial.println("📊 Waiting for vehicle data from Python...");
    Serial.println("🔄 Data will be sent every 60 seconds");
    Serial.println("\n");
    
    // Start transmission cycle
    os_setTimedCallback(&sendjob, os_getTime() + sec2osticks(5), do_send);
}

void loop() {
    // Process LoRaWAN
    os_runloop_once();
    
    // Process GPS data
    while (GPS_Serial.available() > 0) {
        char c = GPS_Serial.read();
        gps.encode(c);
    }
    
    // Update GPS data if new location available
    if (gps.location.isUpdated()) {
        vehicleData.latitude = gps.location.lat();
        vehicleData.longitude = gps.location.lng();
        vehicleData.satellites = gps.satellites.value();
        vehicleData.gps_valid = gps.location.isValid();
        
        lastGPSUpdate = millis();
        
        Serial.println("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        Serial.println("📍 GPS POSITION UPDATED");
        Serial.print("   Lat: "); Serial.println(vehicleData.latitude, 6);
        Serial.print("   Lon: "); Serial.println(vehicleData.longitude, 6);
        Serial.print("   Satellites: "); Serial.println(vehicleData.satellites);
    }
    
    // Process vehicle data from Serial (Python script)
    if (Serial.available() > 0) {
        String incoming = Serial.readStringUntil('\n');
        incoming.trim();
        
        // Check if it's vehicle data (contains commas) not debug output
        if (incoming.indexOf(',') > 0 && incoming.indexOf(',', incoming.indexOf(',') + 1) > 0) {
            parseVehicleData(incoming);
        }
    }
}