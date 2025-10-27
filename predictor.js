require('dotenv').config();
const admin = require('firebase-admin');
const ARIMA = require('arima');

// Init Firebase
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert('./serviceAccountKey.json'),
    databaseURL: process.env.FIREBASE_DB_URL || 'https://auralink-iot-default-rtdb.firebaseio.com/'
  });
}
const db = admin.database();

// Fetch data
async function fetchData(field, numPoints = 144) {
  try {
    const snapshot = await db.ref('sensors')
      .limitToLast(numPoints)
      .once('value');
    
    if (!snapshot.exists()) {
      console.error(`No sensor data found in Firebase for field: ${field}`);
      return [];
    }
    
    const data = [];
    snapshot.forEach((child) => {
      const val = child.val();
      if (val && typeof val[field] === 'number' && !isNaN(val[field])) {
        data.unshift(val[field]);  // Oldest first
      }
    });
    
    if (data.length === 0) {
      console.error(`No valid ${field} data found in Firebase`);
      return [];
    }
    
    console.log(`Fetched ${data.length} points for ${field}: Latest=${data[data.length-1]}, Oldest=${data[0]}`);
    return data;
  } catch (err) {
    console.error(`Firebase fetch error for ${field}:`, err);
    throw new Error(`Failed to fetch sensor data from Firebase: ${err.message}`);
  }
}

// Robust ARIMA with fallback
function forecastARIMA(data, steps = 12) {
  if (data.length < 5) {
    throw new Error('Insufficient data for forecasting');
  }
  
  try {
    const model = new ARIMA({ p: 1, d: 1, q: 1 });
    model.train(data);
    const predictions = model.predict(steps);
    
    // Validate
    const forecast = predictions.map(p => {
      if (isNaN(p.pred) || p.pred === undefined) return NaN;
      return p.pred;
    });
    const confidence = predictions.map(p => isNaN(p.se) ? 0 : p.se);
    
    if (forecast.some(isNaN)) {
      console.warn('ARIMA produced NaN—falling back to moving average.');
      return movingAverageFallback(data, steps);
    }
    
    console.log('ARIMA success: Next forecast sample', forecast.slice(0, 3));
    return { forecast, confidence };
  } catch (err) {
    console.warn('ARIMA failed:', err.message, '—falling back to moving average.');
    return movingAverageFallback(data, steps);
  }
}

// Fallback
function movingAverageFallback(data, steps) {
  const avg = data.slice(-5).reduce((a, b) => a + b, 0) / 5;
  const trend = (data[data.length - 1] - data[data.length - 5]) / 4;
  const forecast = Array.from({ length: steps }, (_, i) => avg + trend * (i + 1));
  return { forecast, confidence: Array(steps).fill(0.5) };
}

// Get predictions
async function getPredictions() {
  try {
    console.log('Fetching sensor data from Firebase...');
    const tempData = await fetchData('temperature');
    const humData = await fetchData('humidity');

    if (tempData.length === 0 || humData.length === 0) {
      throw new Error('Sensor data not fetched from Firebase');
    }

    console.log(`Temperature data points: ${tempData.length}, Humidity data points: ${humData.length}`);

    const tempForecast = forecastARIMA(tempData);
    const humForecast = forecastARIMA(humData);

    // Get the LATEST values (last element in array since it's sorted oldest first)
    const currentTemp = tempData[tempData.length - 1];
    const currentHum = humData[humData.length - 1];
    const nextTemp = tempForecast.forecast[0];
    const nextHum = humForecast.forecast[0];

    console.log(`Current: Temp=${currentTemp}°C, Hum=${currentHum}%`);
    console.log(`Next 30min: Temp=${nextTemp.toFixed(1)}°C, Hum=${nextHum.toFixed(1)}%`);
    
    // Get 1-hour predictions (2nd forecast point = 60 minutes)
    const next1HourTemp = tempForecast.forecast[1];
    const next1HourHum = humForecast.forecast[1];
    console.log(`Next 1hour: Temp=${next1HourTemp.toFixed(1)}°C, Hum=${next1HourHum.toFixed(1)}%`);

  let alert = null;
  if (nextHum > 80 || Math.abs(nextTemp - currentTemp) > 3) {
    alert = `Potential issue: Humidity rising to ${nextHum.toFixed(1)}% or temp shift of ${(nextTemp - currentTemp).toFixed(1)}°C.`;
  }

  // Store forecasts
  const now = Date.now();
  const updates = {};
  let skipped = 0;
  for (let i = 0; i < tempForecast.forecast.length; i++) {
    const timestamp = now + (i + 1) * 10 * 60 * 1000;
    const receivedAt = new Date(timestamp).toISOString();
    const refId = db.ref('forecasts').push().key;

    const tempValue = tempForecast.forecast[i];
    if (isNaN(tempValue) || tempValue === undefined) {
      skipped++;
      continue;
    }
    updates[`forecasts/${refId}`] = {
      type: 'temperature',
      value: tempValue,
      confidence: tempForecast.confidence[i] || 0,
      received_at: receivedAt,
      timestamp: i + 1
    };

    const humValue = humForecast.forecast[i];
    if (isNaN(humValue) || humValue === undefined) {
      skipped++;
      continue;
    }
    const humRefId = db.ref('forecasts').push().key;
    updates[`forecasts/${humRefId}`] = {
      type: 'humidity',
      value: humValue,
      confidence: humForecast.confidence[i] || 0,
      received_at: receivedAt,
      timestamp: i + 1
    };
  }
  
  if (Object.keys(updates).length > 0) {
    await db.ref().update(updates);
    console.log(`Stored ${Object.keys(updates).length / 2} forecast points (skipped ${skipped}).`);
  } else {
    console.warn('No valid forecasts to store.');
  }

    return {
      timestamp: new Date().toISOString(),
      current: { temperature: currentTemp.toFixed(1), humidity: currentHum.toFixed(1) },
      next_30min: { temperature: nextTemp.toFixed(1), humidity: nextHum.toFixed(1) },
      next_1hour: { temperature: next1HourTemp.toFixed(1), humidity: next1HourHum.toFixed(1) },
      full_forecast: {
        temperature: tempForecast.forecast.slice(0, 6).map(v => isNaN(v) ? 'N/A' : v.toFixed(1)),
        humidity: humForecast.forecast.slice(0, 6).map(v => isNaN(v) ? 'N/A' : v.toFixed(1))
      },
      confidence: {
        temperature_next: tempForecast.confidence[0].toFixed(2),
        humidity_next: humForecast.confidence[0].toFixed(2),
        temperature_1hour: tempForecast.confidence[1].toFixed(2),
        humidity_1hour: humForecast.confidence[1].toFixed(2)
      },
      alert,
      data_points_used: { temperature: tempData.length, humidity: humData.length }
    };
  } catch (err) {
    console.error('Prediction error:', err);
    throw new Error(`Prediction failed: ${err.message}`);
  }
}

module.exports = { getPredictions };