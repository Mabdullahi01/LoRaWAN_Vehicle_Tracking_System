const express = require("express");
const cors = require("cors");
const axios = require("axios");
const WebSocket = require("ws");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// Store latest data
let latestData = {
  latitude: 0,
  longitude: 0,
  rpm: 0,
  speed: 0,
  coolant_temp: 0,
  satellites: 0,
  gps_valid: false,
  vehicle_valid: false,
  timestamp: null,
  frame_counter: 0,
};

let dataHistory = [];

// Decode payload function
function decodePayload(hexString) {
  // Remove any spaces or non-hex characters
  hexString = hexString.replace(/[^0-9a-fA-F]/g, "");

  // Convert hex string to byte array
  const bytes = [];
  for (let i = 0; i < hexString.length; i += 2) {
    bytes.push(parseInt(hexString.substring(i, i + 2), 16));
  }

  console.log("🔍 Decoding payload:", hexString);
  console.log("📦 Bytes:", bytes);
  console.log("📏 Length:", bytes.length);

  if (bytes.length < 14) {
    console.error("❌ Payload too short:", bytes.length, "bytes (need 14)");
    return null;
  }

  // Latitude (bytes 0-3)
  let lat = (bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3];
  if (lat > 0x7fffffff) lat = lat - 0x100000000;
  const latitude = lat / 1000000.0;

  // Longitude (bytes 4-7)
  let lon = (bytes[4] << 24) | (bytes[5] << 16) | (bytes[6] << 8) | bytes[7];
  if (lon > 0x7fffffff) lon = lon - 0x100000000;
  const longitude = lon / 1000000.0;

  // RPM (bytes 8-9)
  const rpm = (bytes[8] << 8) | bytes[9];

  // Speed (byte 10)
  const speed = bytes[10];

  // Coolant temp (byte 11)
  let temp = bytes[11];
  if (temp > 127) temp = temp - 256;

  // Satellites (byte 12)
  const satellites = bytes[12];

  // Status (byte 13)
  const status = bytes[13];
  const gps_valid = status & 0x01 ? true : false;
  const vehicle_valid = status & 0x02 ? true : false;

  const result = {
    latitude,
    longitude,
    rpm,
    speed,
    coolant_temp: temp,
    satellites,
    gps_valid,
    vehicle_valid,
  };

  console.log("✅ Decoded:", result);
  return result;
}

// Correctly parse Loriot token based on their format
function parseToken(encoded) {
    try {
        // Clean base64 (replace special characters)
        const revertCleanBase64 = (val) => {
            return val.replace(/\-/g, '+').replace(/\_/g, '/');
        };
        
        const buf = Buffer.from(revertCleanBase64(encoded), 'base64');
        
        // Backward compatibility check
        const tokenHex = buf.toString('hex');
        if (tokenHex.length === 32) {
            // Old format
            return {
                appId: 0,
                serverUrl: 'eu1.loriot.io',
                token: tokenHex,
                fullToken: encoded
            };
        }
        
        // New format parsing
        const appId = parseInt(buf.slice(0, 4).toString('hex'), 16);
        const serverUrlLength = buf.readUInt32BE(4);
        const serverUrl = buf.slice(8, 8 + serverUrlLength).toString('utf8');
        const token = buf.slice(8 + serverUrlLength).toString('hex');
        
        console.log('📋 Token parsed successfully:');
        console.log('   App ID:', appId);
        console.log('   Server:', serverUrl);
        
        return {
            appId,
            serverUrl,
            token,
            fullToken: encoded
        };
        
    } catch (error) {
        console.error('❌ Error parsing token:', error.message);
        return null;
    }
}





function connectToLoriotWebSocket() {
    const token = process.env.LORIOT_TOKEN;
    
    if (!token) {
        console.log('⚠️  No Loriot token configured');
        return;
    }
    
    // Parse token to get WebSocket URL
    const tokenData = parseToken(token);
    if (!tokenData) {
        console.error('❌ Failed to parse token');
        return;
    }
    
    // Loriot WebSocket URL format
    const wsUrl = `wss://${tokenData.serverUrl}/app?token=${token}`;
    
    console.log('🔌 Connecting to Loriot WebSocket...');
    console.log('   URL:', wsUrl);
    
    let loriotWs = null;
    
    try {
        loriotWs = new WebSocket(wsUrl);
        
        loriotWs.on('open', () => {
            console.log('✅ Connected to Loriot WebSocket!');
            console.log('   Listening for real-time data...');
        });
        
        loriotWs.on('message', (data) => {
            try {
                const message = JSON.parse(data.toString());
                console.log('📨 Message from Loriot:', message);
                
                // Loriot WebSocket sends different message types
                // Look for uplink messages (cmd: 'rx')
                if (message.cmd === 'rx' && message.data) {
                    console.log('📡 Uplink received!');
                    
                    const decoded = decodePayload(message.data);
                    if (decoded) {
                        latestData = {
                            ...decoded,
                            timestamp: message.ts || Date.now(),
                            frame_counter: message.fcnt || 0
                        };
                        
                        dataHistory.unshift({...latestData});
                        if (dataHistory.length > 50) {
                            dataHistory = dataHistory.slice(0, 50);
                        }
                        
                        broadcastToClients(latestData);
                        
                        console.log('✅ Dashboard updated with real-time data!');
                        console.log('   Lat:', latestData.latitude.toFixed(6));
                        console.log('   Lon:', latestData.longitude.toFixed(6));
                        console.log('   RPM:', latestData.rpm);
                        console.log('   Speed:', latestData.speed, 'km/h');
                    }
                }
                
            } catch (error) {
                console.error('❌ Error processing WebSocket message:', error);
            }
        });
        
        loriotWs.on('error', (error) => {
            console.error('❌ Loriot WebSocket error:', error.message);
        });
        
        loriotWs.on('close', (code, reason) => {
            console.log('⚠️  Loriot WebSocket closed');
            console.log('   Code:', code);
            console.log('   Reason:', reason.toString());
            console.log('   Reconnecting in 5 seconds...');
            
            // Reconnect after 5 seconds
            setTimeout(connectToLoriotWebSocket, 5000);
        });
        
    } catch (error) {
        console.error('❌ Error creating WebSocket:', error);
        setTimeout(connectToLoriotWebSocket, 5000);
    }
}

// Start WebSocket connection if token is available
if (process.env.LORIOT_TOKEN) {
    console.log('✅ Loriot WebSocket integration enabled');
    connectToLoriotWebSocket();
} else {
    console.log('ℹ️  Loriot integration disabled (no token in .env)');
}



// API Endpoints
app.get("/api/latest", (req, res) => {
  res.json(latestData);
});

app.get("/api/history", (req, res) => {
  res.json(dataHistory);
});

app.post("/api/simulate", (req, res) => {
  const { hexPayload, fcnt } = req.body;

  const decoded = decodePayload(hexPayload);
  if (decoded) {
    latestData = {
      ...decoded,
      timestamp: Date.now(),
      frame_counter: fcnt || latestData.frame_counter + 1,
    };

    dataHistory.unshift({ ...latestData });
    if (dataHistory.length > 50) {
      dataHistory = dataHistory.slice(0, 50);
    }

    broadcastToClients(latestData);
    res.json({ success: true, data: latestData });
  } else {
    res.status(400).json({ error: "Invalid payload" });
  }
});

// WebSocket Server
const wss = new WebSocket.Server({ noServer: true });
const clients = new Set();

wss.on("connection", (ws) => {
  console.log("✅ New WebSocket client connected");
  clients.add(ws);

  ws.send(JSON.stringify({ type: "initial", data: latestData }));

  ws.on("close", () => {
    console.log("❌ WebSocket client disconnected");
    clients.delete(ws);
  });

  ws.on("error", (error) => {
    console.error("WebSocket error:", error);
    clients.delete(ws);
  });
});

function broadcastToClients(data) {
  const message = JSON.stringify({ type: "update", data });
  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// Start server
const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Server running on port ${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}`);
});

// WebSocket upgrade
server.on("upgrade", (request, socket, head) => {
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit("connection", ws, request);
  });
});

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\n\n👋 Shutting down gracefully...");
  server.close(() => {
    console.log("✅ Server closed");
    process.exit(0);
  });
});
