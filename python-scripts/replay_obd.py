import csv
import serial
import time
from pathlib import Path

CSV_FILE = "vehicle_data.csv"
ESP32_PORT = "/dev/cu.SLAB_USBtoUART"
BAUD_RATE = 115200
SEND_INTERVAL = 1.0

def sniff_delimiter(sample_path, n=1024):
    with open(sample_path, "r", encoding="utf-8", errors="ignore") as f:
        sample = f.read(n)
    dialect = csv.Sniffer().sniff(sample)
    return dialect.delimiter

def clean(val):
    return val.strip() if val else ""

def main():
    csv_path = Path(CSV_FILE)
    if not csv_path.exists():
        print("CSV file not found!")
        return

    delimiter = sniff_delimiter(csv_path)
    print("Detected delimiter:", delimiter)

    print("Opening serial port...")
    ser = serial.Serial(ESP32_PORT, BAUD_RATE, timeout=1)
    time.sleep(2)

    last_rpm = None
    last_speed = None
    last_temp = None

    with open(csv_path, "r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f, delimiter=delimiter)

        rpm_col   = "Engine RPM (rpm)"
        speed_col = "Vehicle speed (km/h)"
        temp_col  = "Engine coolant temperature (℃)"

        print("Streaming OBD data to ESP32...")

        for row in reader:

            rpm   = clean(row.get(rpm_col))
            speed = clean(row.get(speed_col))
            temp  = clean(row.get(temp_col))

            if rpm != "":
                last_rpm = rpm
            if speed != "":
                last_speed = speed
            if temp != "":
                last_temp = temp

            if last_rpm and last_speed and last_temp:
                payload = f"{last_rpm},{last_speed},{last_temp}\n"
                print("Sending:", payload.strip())
                ser.write(payload.encode())
                time.sleep(SEND_INTERVAL)

    print("Replay complete.")

if __name__ == "__main__":
    main()

