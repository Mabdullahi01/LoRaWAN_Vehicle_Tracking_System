#include <TinyGPS++.h>
#include <HardwareSerial.h>

TinyGPSPlus gps;
HardwareSerial GPS_Serial(1);

void setup() {
  Serial.begin(115200);
  GPS_Serial.begin(9600, SERIAL_8N1, 16, 17);
  Serial.println("GPS test starting...");
}

void loop() {
  while (GPS_Serial.available() > 0) {
    gps.encode(GPS_Serial.read());
  }

  if (gps.location.isUpdated()) {
    Serial.print("LAT: ");
    Serial.println(gps.location.lat(), 6);

    Serial.print("LNG: ");
    Serial.println(gps.location.lng(), 6);

    Serial.println("----------------------------");
  }
}
