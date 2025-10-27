require('dotenv').config();
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const cron = require('node-cron');
const { getPredictions } = require('./predictor');
const { getLastUnreadSummary, getGmailAuth, exchangeCodeForToken, revokeToken } = require('./emails');

const app = express();
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';

// CORS configuration
const corsOptions = {
  origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : ['http://localhost:3000'],
  credentials: true,
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'fallback-secret-key-change-in-production',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: NODE_ENV === 'production' }
}));

// Predictions
app.get('/api/predictions', async (req, res) => {
  try {
    const predictions = await getPredictions();
    res.json(predictions);
  } catch (err) {
    console.error('Prediction error:', err);
    res.status(500).json({ 
      error: err.message,
      message: 'Sensor data not fetched from Firebase'
    });
  }
});

// Health
app.get('/health', (req, res) => res.json({ status: 'OK', timestamp: new Date().toISOString() }));

// Summarised last unread
app.get('/api/emails/summarised', async (req, res) => {
  try {
    const result = await getLastUnreadSummary();
    if (result.summary) {
      res.json({ 
        summary: result.summary, 
        hasUnread: true,
        isUnread: true,
        status: result.summary.urgency || 'Low',
        timeReceived: result.summary.timestamp
      });
    } else {
      res.status(404).json({ 
        summary: null, 
        error: result.error, 
        hasUnread: false,
        isUnread: false,
        status: 'None',
        timeReceived: null
      });
    }
  } catch (err) {
    console.error('Summarised error:', err);
    if (err.message.includes('Run auth flow')) {
      const auth = getGmailAuth();
      const authUrl = auth.generateAuthUrl({ 
        access_type: 'offline', 
        prompt: 'consent',
        scope: ['https://www.googleapis.com/auth/gmail.readonly'] 
      });
      res.status(401).json({ error: err.message, authUrl });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

// IoT Display API - Simplified data for small screens
app.get('/api/iot/display', async (req, res) => {
  try {
    // Get sensor data
    const sensorData = await getPredictions();
    
    // Get email summary
    let emailData = null;
    try {
      const emailResult = await getLastUnreadSummary();
      if (emailResult.summary) {
        emailData = {
          summary: emailResult.summary.summary,
          from: emailResult.summary.from,
          subject: emailResult.summary.subject,
          urgency: emailResult.summary.urgency,
          timestamp: emailResult.summary.timestamp,
          isUnread: true
        };
      }
    } catch (emailErr) {
      console.log('No email data available');
    }

    // Return simplified data for IoT display
    res.json({
      temp: {
        current: sensorData.current.temperature,
        next30min: sensorData.next_30min.temperature,
        next1hour: sensorData.next_1hour.temperature
      },
      humidity: {
        current: sensorData.current.humidity,
        next30min: sensorData.next_30min.humidity,
        next1hour: sensorData.next_1hour.humidity
      },
      email: emailData,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('IoT display error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Revoke token
app.post('/api/emails/revoke', async (req, res) => {
  try {
    const revoked = revokeToken();
    if (revoked) {
      res.json({ success: true, message: 'Token revoked. Re-authenticate to connect new Gmail.' });
    } else {
      res.json({ success: false, message: 'No token to revoke.' });
    }
  } catch (err) {
    console.error('Revoke error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Callback
app.get('/callback', async (req, res) => {
  const code = req.query.code;
  const error = req.query.error;
  
  if (error) {
    return res.send(`Auth failed: ${error}. <a href="/">Back</a>`);
  }
  
  if (!code) {
    return res.send('No auth code received. <a href="/api/emails/summarised">Retry</a>');
  }
  
  try {
    await exchangeCodeForToken(code);
    // Send HTML that redirects to the frontend page
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Gmail Connected - AuraLink</title>
        <style>
          body { 
            font-family: Arial, sans-serif; 
            text-align: center; 
            padding: 50px; 
            background: #f5f5f5; 
          }
          .success { 
            background: white; 
            padding: 30px; 
            border-radius: 8px; 
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            max-width: 400px;
            margin: 0 auto;
          }
          .button { 
            background: #007bff; 
            color: white; 
            padding: 12px 24px; 
            text-decoration: none; 
            border-radius: 4px; 
            display: inline-block;
            margin-top: 20px;
          }
          .button:hover { background: #0056b3; }
        </style>
      </head>
      <body>
        <div class="success">
          <h2>✅ Gmail Connected Successfully!</h2>
          <p>Your Gmail account has been connected to AuraLink Dashboard.</p>
          <a href="file:///C:/Users/ASUS/Desktop/oijiwdkhwdkhd/auralink/Frontend/index.html" class="button">Go to Dashboard</a>
        </div>
        <script>
          // Auto-redirect after 3 seconds
          setTimeout(() => {
            window.location.href = 'file:///C:/Users/ASUS/Desktop/oijiwdkhwdkhd/auralink/Frontend/index.html';
          }, 3000);
        </script>
      </body>
      </html>
    `);
  } catch (err) {
    res.status(500).send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Gmail Connection Error - AuraLink</title>
        <style>
          body { 
            font-family: Arial, sans-serif; 
            text-align: center; 
            padding: 50px; 
            background: #f5f5f5; 
          }
          .error { 
            background: white; 
            padding: 30px; 
            border-radius: 8px; 
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            max-width: 400px;
            margin: 0 auto;
            color: #dc3545;
          }
          .button { 
            background: #007bff; 
            color: white; 
            padding: 12px 24px; 
            text-decoration: none; 
            border-radius: 4px; 
            display: inline-block;
            margin-top: 20px;
          }
        </style>
      </head>
      <body>
        <div class="error">
          <h2>❌ Connection Failed</h2>
          <p>Error: ${err.message}</p>
          <a href="file:///C:/Users/ASUS/Desktop/oijiwdkhwdkhd/auralink/Frontend/index.html" class="button">Back to Dashboard</a>
        </div>
      </body>
      </html>
    `);
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: NODE_ENV,
    version: require('./package.json').version
  });
});

// Cron for predictions
const predictionInterval = process.env.PREDICTION_INTERVAL_MINUTES || 10;
cron.schedule(`*/${predictionInterval} * * * *`, async () => {
  try {
    await getPredictions();
    console.log(`Cron prediction complete (every ${predictionInterval} minutes)`);
  } catch (err) {
    console.error('Cron error:', err);
  }
});

app.listen(PORT, () => {
  console.log('🚀 AuraLink Backend Started');
  console.log(`📍 Environment: ${NODE_ENV}`);
  console.log(`🌐 Server: http://localhost:${PORT}`);
  console.log(`📊 Predictions: http://localhost:${PORT}/api/predictions`);
  console.log(`📧 Email API: http://localhost:${PORT}/api/emails/summarised`);
  console.log(`🔧 IoT API: http://localhost:${PORT}/api/iot/display`);
  console.log(`⏰ Prediction interval: ${predictionInterval} minutes`);
  console.log(`🔒 CORS origins: ${corsOptions.origin.join(', ')}`);
});