require('dotenv').config();
const admin = require('firebase-admin');

// Init
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert('./serviceAccountKey.json'),
    databaseURL: process.env.FIREBASE_DB_URL || 'https://auralink-iot-default-rtdb.firebaseio.com/'
  });
}
const db = admin.database();

async function testFirebase() {
  try {
    console.log('Fetching from Firebase RTDB (/sensors) with correct fields...');
    
    const snapshot = await db.ref('sensors')
      .limitToLast(10)  // Recent entries (keys auto-order by push time)
      .once('value');
    
    const data = [];
    snapshot.forEach((child) => {
      const val = child.val();
      if (val && typeof val.temperature === 'number' && typeof val.humidity === 'number') {
        const receivedAt = val.received_at ? new Date(val.received_at).toISOString() : 'Unknown';
        data.push({
          temperature: val.temperature,
          humidity: val.humidity,
          received_at: receivedAt
        });
      }
    });
    
    if (data.length > 0) {
      console.log('✅ Success! Last sensor readings:');
      data.forEach((entry, i) => {
        console.log(`Entry ${i+1}: Temp=${entry.temperature.toFixed(1)}°C, Hum=${entry.humidity.toFixed(1)}% at ${entry.received_at}`);
      });
      console.log(`Total points: ${data.length}`);
      console.log('Latest: Temp=' + data[data.length - 1].temperature.toFixed(1) + '°C, Hum=' + data[data.length - 1].humidity.toFixed(1) + '%');
    } else {
      console.log('❌ No matching data (despite entries). Check fields in Console.');
    }
  } catch (err) {
    console.error('❌ Error:', err.message);
    if (err.code === 'PERMISSION_DENIED') console.log('Fix: Set rules { ".read": true } in Console.');
  }
}

testFirebase().then(() => {
  console.log('Test complete.');
  process.exit(0);
});