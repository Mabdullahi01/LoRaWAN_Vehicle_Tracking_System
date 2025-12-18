// Dashboard JavaScript
let map, vehicleMarker, pathPolyline;
let rpmChart, speedTempChart;
let ws;
let packetCount = 0;
let dataHistory = [];
let pathPoints = [];

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    initMap();
    initCharts();
    connectWebSocket();
    fetchLatestData();
});

// Initialize Leaflet Map
function initMap() {
    // Default to Budapest
    map = L.map('map').setView([47.4979, 19.0402], 13);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
    
    pathPolyline = L.polyline([], {
        color: '#0000FF',
        weight: 6,
        opacity: 1.0
    }).addTo(map);
}

// Initialize Charts
function initCharts() {
    // RPM Chart
    const rpmCtx = document.getElementById('rpmChart').getContext('2d');
    rpmChart = new Chart(rpmCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Engine RPM',
                data: [],
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    title: { display: true, text: 'RPM' }
                }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
    
    // Speed & Temperature Chart
    const speedTempCtx = document.getElementById('speedTempChart').getContext('2d');
    speedTempChart = new Chart(speedTempCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Speed (km/h)',
                    data: [],
                    borderColor: '#4CAF50',
                    yAxisID: 'y',
                    tension: 0.4
                },
                {
                    label: 'Coolant Temp (°C)',
                    data: [],
                    borderColor: '#ff6384',
                    yAxisID: 'y1',
                    tension: 0.4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    type: 'linear',
                    position: 'left',
                    title: { display: true, text: 'Speed (km/h)' }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    title: { display: true, text: 'Temperature (°C)' },
                    grid: { drawOnChartArea: false }
                }
            }
        }
    });
}

// Connect WebSocket
function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    
    ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
        console.log('✅ WebSocket connected');
        updateConnectionStatus(true);
    };
    
    ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === 'update' || message.type === 'initial') {
            updateDashboard(message.data);
        }
    };
    
    ws.onclose = () => {
        console.log('❌ WebSocket disconnected');
        updateConnectionStatus(false);
        // Reconnect after 5 seconds
        setTimeout(connectWebSocket, 5000);
    };
    
    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        updateConnectionStatus(false);
    };
}

// Fetch latest data from API
async function fetchLatestData() {
    try {
        const response = await fetch('/api/latest');
        const data = await response.json();
        updateDashboard(data);
    } catch (error) {
        console.error('Error fetching data:', error);
    }
}

// Update connection status
function updateConnectionStatus(connected) {
    const statusEl = document.getElementById('connectionStatus');
    if (connected) {
        statusEl.textContent = '🟢 Connected';
        statusEl.className = 'status connected';
    } else {
        statusEl.textContent = '🔴 Disconnected';
        statusEl.className = 'status disconnected';
    }
}

// Update dashboard with new data
function updateDashboard(data) {
    if (!data || data.latitude === 0) return;
    
    packetCount++;
    
    // Update connection info
    document.getElementById('lastUpdate').textContent = 
        `Last Update: ${new Date(data.timestamp || Date.now()).toLocaleTimeString()}`;
    document.getElementById('frameCounter').textContent = data.frame_counter || '--';
    document.getElementById('packetCount').textContent = packetCount;
    
    // Update GPS data
    document.getElementById('latitude').textContent = data.latitude.toFixed(6);
    document.getElementById('longitude').textContent = data.longitude.toFixed(6);
    document.getElementById('satellites').textContent = data.satellites;
    document.getElementById('gpsStatus').textContent = data.gps_valid ? '✅ Valid' : '❌ Invalid';
    
    // Update vehicle data
    document.getElementById('rpmValue').textContent = `${data.rpm} rpm`;
    document.getElementById('speedValue').textContent = `${data.speed} km/h`;
    document.getElementById('tempValue').textContent = `${data.coolant_temp} °C`;
    document.getElementById('vehicleStatus').textContent = data.vehicle_valid ? '✅ Valid' : '❌ Invalid';
    
    // Update gauge bars
    updateGaugeBar('rpmBar', data.rpm, 6000);
    updateGaugeBar('speedBar', data.speed, 200);
    updateGaugeBar('tempBar', data.coolant_temp, 120);
    
    // Update map
    if (data.gps_valid && data.latitude !== 0) {
        updateMap(data.latitude, data.longitude);
    }
    
    // Update charts
    updateCharts(data);
    
    // Update table
    updateDataTable(data);
}

// Update gauge bar
function updateGaugeBar(elementId, value, max) {
    const percentage = Math.min((value / max) * 100, 100);
    document.getElementById(elementId).style.width = `${percentage}%`;
}

// Update map with vehicle position
function updateMap(lat, lon) {
    const latlng = [lat, lon];
    
    if (!vehicleMarker) {
        vehicleMarker = L.marker(latlng, {
            icon: L.divIcon({
                className: 'vehicle-marker',
                html: '🚗',
                iconSize: [30, 30]
            })
        }).addTo(map);
        map.setView(latlng, 15);
    } else {
        vehicleMarker.setLatLng(latlng);
    }
    
    // Update path
    pathPoints.push(latlng);
    if (pathPoints.length > 50) pathPoints.shift();
    pathPolyline.setLatLngs(pathPoints);
}

// Update charts
function updateCharts(data) {
    const timestamp = new Date(data.timestamp || Date.now()).toLocaleTimeString();
    
    // RPM Chart
    rpmChart.data.labels.push(timestamp);
    rpmChart.data.datasets[0].data.push(data.rpm);
    if (rpmChart.data.labels.length > 20) {
        rpmChart.data.labels.shift();
        rpmChart.data.datasets[0].data.shift();
    }
    rpmChart.update('none');
    
    // Speed & Temp Chart
    speedTempChart.data.labels.push(timestamp);
    speedTempChart.data.datasets[0].data.push(data.speed);
    speedTempChart.data.datasets[1].data.push(data.coolant_temp);
    if (speedTempChart.data.labels.length > 20) {
        speedTempChart.data.labels.shift();
        speedTempChart.data.datasets[0].data.shift();
        speedTempChart.data.datasets[1].data.shift();
    }
    speedTempChart.update('none');
}

// Update data table
function updateDataTable(data) {
    dataHistory.unshift({
        time: new Date(data.timestamp || Date.now()).toLocaleTimeString(),
        ...data
    });
    
    if (dataHistory.length > 10) dataHistory.pop();
    
    const tbody = document.getElementById('dataTable');
    tbody.innerHTML = dataHistory.map(row => `
        <tr>
            <td>${row.time}</td>
            <td>${row.latitude.toFixed(6)}</td>
            <td>${row.longitude.toFixed(6)}</td>
            <td>${row.rpm}</td>
            <td>${row.speed} km/h</td>
            <td>${row.coolant_temp} °C</td>
            <td>${row.satellites}</td>
        </tr>
    `).join('');
}

// ============================================
// REAL GPS ROUTE: Nagy Diófa utca → Deák Ferenc tér
// ============================================
const realDriveRoute = [
    {lat: 47.496450186596405, lon: 19.06596540136586},
    {lat: 47.49634760254087, lon: 19.066045615124853},
    {lat: 47.496263889931974, lon: 19.066115085969695},
    {lat: 47.49613130437078, lon: 19.06623110944253},
    {lat: 47.49606621834578, lon: 19.06628473378712},
    {lat: 47.49601912860619, lon: 19.066328479383664},
    {lat: 47.495946490095285, lon: 19.06616239440696},
    {lat: 47.495882868693116, lon: 19.06597629021791},
    {lat: 47.495882868693116, lon: 19.06597629021791},
    {lat: 47.49562587752964, lon: 19.065073944558772},
    {lat: 47.49547909643463, lon: 19.06452230511678},
    {lat: 47.49532580243192, lon: 19.063902452216862},
    {lat: 47.49512641936688, lon: 19.063134309145944},
    {lat: 47.49493054229946, lon: 19.06235133704548},
    {lat: 47.494709115173706, lon: 19.06143638670949},
    {lat: 47.49448030197184, lon: 19.06042491497579},
    {lat: 47.49448030197184, lon: 19.06042491497579},
    {lat: 47.4945011994513, lon: 19.060041032310263},
    {lat: 47.49456512110148, lon: 19.059908219824084},
    {lat: 47.4946536278733, lon: 19.059857278048565},
    {lat: 47.49474654145029, lon: 19.059796603140644},
    {lat: 47.494821227969695, lon: 19.059734316423036},
    {lat: 47.4951561220632, lon: 19.05950384210471},
    {lat: 47.49546099579636, lon: 19.05929974734574},
    {lat: 47.495885001845984, lon: 19.05891516059589},
    {lat: 47.49626210168964, lon: 19.058194581251247},
    {lat: 47.49639718157184, lon: 19.057921066548175},
    {lat: 47.4970087119893, lon: 19.056628060771427},
    {lat: 47.49744896817722, lon: 19.055617243900038},
    {lat: 47.497746407455104, lon: 19.055051440822915},
    {lat: 47.49779794910814, lon: 19.05497674210206},
    {lat: 47.49788170418642, lon: 19.054776485956783},
    {lat: 47.497876335275166, lon: 19.05463662452199}
];

// ============================================
// REAL VEHICLE DATA from your actual drive
// Extracted from Python replay output
// ============================================
const realVehicleData = [
    {rpm: 0,    speed: 4,  temp: 59}, // Engine starting/idle
    {rpm: 0,    speed: 4,  temp: 59}, // Idle
    {rpm: 933,  speed: 4,  temp: 59}, // Accelerating
    {rpm: 933,  speed: 7,  temp: 59}, // Moving
    {rpm: 933,  speed: 7,  temp: 59}, // Moving
    {rpm: 933,  speed: 7,  temp: 59}, // Steady
    {rpm: 1446, speed: 7,  temp: 59}, // Accelerating
    {rpm: 1446, speed: 9,  temp: 59}, // Faster
    {rpm: 1446, speed: 9,  temp: 59}, // Cruising
    {rpm: 1446, speed: 9,  temp: 59}, // Cruising
    {rpm: 1446, speed: 9,  temp: 59}, // Cruising
    {rpm: 1729, speed: 9,  temp: 59}, // Higher RPM
    {rpm: 1729, speed: 9,  temp: 59}, // Maintaining
    {rpm: 1729, speed: 9,  temp: 59}, // Maintaining
    {rpm: 1729, speed: 9,  temp: 59}, // Maintaining
    {rpm: 1466, speed: 9,  temp: 59}, // Slight deceleration
    {rpm: 1466, speed: 9,  temp: 59}, // Coasting
    {rpm: 1466, speed: 9,  temp: 59}, // Coasting
    {rpm: 1466, speed: 9,  temp: 59}, // Coasting
    {rpm: 1466, speed: 9,  temp: 59}, // Coasting
    {rpm: 1228, speed: 9,  temp: 59}, // Slowing
    {rpm: 1228, speed: 7,  temp: 59}, // Slower
    {rpm: 1228, speed: 7,  temp: 59}, // Slower
    {rpm: 1228, speed: 7,  temp: 59}, // Slower
    {rpm: 1146, speed: 7,  temp: 59}, // Traffic
    {rpm: 1146, speed: 5,  temp: 59}, // Slowing
    {rpm: 1146, speed: 5,  temp: 59}, // Slowing
    {rpm: 1146, speed: 5,  temp: 59}, // Slowing
    {rpm: 1146, speed: 5,  temp: 59}, // Slowing
    {rpm: 1180, speed: 5,  temp: 59}, // Moving again
    {rpm: 1180, speed: 5,  temp: 59}, // Steady
    {rpm: 1180, speed: 5,  temp: 59}, // Steady
    {rpm: 1180, speed: 5,  temp: 59}, // Steady
    {rpm: 1164, speed: 5,  temp: 59}, // Light traffic
];

let currentDataIndex = 0;

// Function to get next real data point
function getNextRealDataPoint() {
    // Get GPS and vehicle data in sync
    const gpsIndex = currentDataIndex % realDriveRoute.length;
    const vehicleIndex = currentDataIndex % realVehicleData.length;
    
    const gps = realDriveRoute[gpsIndex];
    const vehicle = realVehicleData[vehicleIndex];
    
    // Add small GPS noise (±3 meters) for realism
    const lat = gps.lat + (Math.random() - 0.5) * 0.00003;
    const lon = gps.lon + (Math.random() - 0.5) * 0.00003;
    
    currentDataIndex++;
    
    return {
        latitude: lat,
        longitude: lon,
        rpm: vehicle.rpm,
        speed: vehicle.speed,
        coolant_temp: vehicle.temp,
        satellites: Math.floor(Math.random() * 3) + 4, // 4-6 satellites as requested
        gps_valid: true,
        vehicle_valid: true,
        timestamp: Date.now(),
        frame_counter: currentDataIndex
    };
}

// Test with REAL data from your actual drive
async function testWithSampleData() {
    const realData = getNextRealDataPoint();
    
    // Encode to hex payload
    const payload = encodePayload(
        realData.latitude, 
        realData.longitude, 
        realData.rpm, 
        realData.speed, 
        realData.coolant_temp, 
        realData.satellites
    );
    
    console.log(`📍 Real Drive Data - Point ${currentDataIndex}:`, {
        route: `${(currentDataIndex - 1) % realDriveRoute.length + 1}/${realDriveRoute.length}`,
        lat: realData.latitude.toFixed(6),
        lon: realData.longitude.toFixed(6),
        rpm: realData.rpm,
        speed: realData.speed + ' km/h',
        temp: realData.coolant_temp + '°C',
        sats: realData.satellites
    });
    
    try {
        const response = await fetch('/api/simulate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                hexPayload: payload,
                fcnt: currentDataIndex
            })
        });
        
        const result = await response.json();
        
        if (result.error) {
            console.error('❌ Server error:', result.error);
        }
    } catch (error) {
        console.error('❌ Error sending test data:', error);
    }
}

// Helper function to encode data to hex
function encodePayload(lat, lon, rpm, speed, temp, sats) {
    const bytes = [];
    
    const latInt = Math.floor(lat * 1000000);
    bytes.push((latInt >> 24) & 0xFF);
    bytes.push((latInt >> 16) & 0xFF);
    bytes.push((latInt >> 8) & 0xFF);
    bytes.push(latInt & 0xFF);
    
    const lonInt = Math.floor(lon * 1000000);
    bytes.push((lonInt >> 24) & 0xFF);
    bytes.push((lonInt >> 16) & 0xFF);
    bytes.push((lonInt >> 8) & 0xFF);
    bytes.push(lonInt & 0xFF);
    
    bytes.push((rpm >> 8) & 0xFF);
    bytes.push(rpm & 0xFF);
    bytes.push(speed & 0xFF);
    bytes.push(temp & 0xFF);
    bytes.push(sats & 0xFF);
    bytes.push(0x03); // GPS and vehicle valid
    
    return bytes.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Auto-test function
let autoTestInterval = null;

function startAutoTest() {
    if (autoTestInterval) {
        clearInterval(autoTestInterval);
        autoTestInterval = null;
        console.log('⏸️ Real drive replay stopped');
        console.log(`   Completed ${currentDataIndex} data points from actual drive`);
        return 'Stopped';
    } else {
        // Reset to start of route
        currentDataIndex = 0;
        console.log('▶️ Starting REAL drive replay');
        console.log('   Route: Nagy Diófa utca → Deák Ferenc tér');
        console.log('   Data: Actual vehicle telemetry from recorded drive');
        console.log('   34 GPS waypoints + 34 vehicle data points');
        
        testWithSampleData(); // Send first immediately
        autoTestInterval = setInterval(testWithSampleData, 3000); // Every 3 seconds
        return 'Started - Playing back real drive data';
    }
}

window.startAutoTest = startAutoTest;

// Clear history
function clearHistory() {
    if (confirm('Clear all history data?')) {
        dataHistory = [];
        pathPoints = [];
        packetCount = 0;
        
        rpmChart.data.labels = [];
        rpmChart.data.datasets[0].data = [];
        rpmChart.update();
        
        speedTempChart.data.labels = [];
        speedTempChart.data.datasets[0].data = [];
        speedTempChart.data.datasets[1].data = [];
        speedTempChart.update();
        
        pathPolyline.setLatLngs([]);
        
        document.getElementById('dataTable').innerHTML = 
            '<tr><td colspan="7" class="no-data">Waiting for data...</td></tr>';
        
        document.getElementById('packetCount').textContent = '0';
        
        console.log('✅ History cleared');
    }
}