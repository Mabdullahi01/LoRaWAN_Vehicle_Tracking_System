#Javascript decoder code 
/**
 * Vehicle Telematics Decoder
 */

// Check payload length
if (v.length < 14) {
    "ERROR: Payload too short";
} else {
    // Latitude (bytes 0-3)
    var lat = (v[0] << 24) | (v[1] << 16) | (v[2] << 8) | v[3];
    if (lat > 0x7FFFFFFF) lat = lat - 0x100000000;
    var latitude = lat / 1000000.0;
    
    // Longitude (bytes 4-7)
    var lon = (v[4] << 24) | (v[5] << 16) | (v[6] << 8) | v[7];
    if (lon > 0x7FFFFFFF) lon = lon - 0x100000000;
    var longitude = lon / 1000000.0;
    
    // RPM (bytes 8-9)
    var rpm = (v[8] << 8) | v[9];
    
    // Speed (byte 10)
    var speed = v[10];
    
    // Coolant temp (byte 11)
    var temp = v[11];
    if (temp > 127) temp = temp - 256;
    
    // Satellites (byte 12)
    var sats = v[12];
    
    // Status (byte 13)
    var status = v[13];
    var gps_ok = (status & 0x01) ? "YES" : "NO";
    var veh_ok = (status & 0x02) ? "YES" : "NO";
    
    // Return formatted string (last line is displayed)
    "Lat:" + latitude.toFixed(6) + " Lon:" + longitude.toFixed(6) + " | RPM:" + rpm + " Speed:" + speed + "km/h Temp:" + temp + "C | Sats:" + sats + " GPS:" + gps_ok + " VEH:" + veh_ok;
}

