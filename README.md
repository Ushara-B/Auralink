# AuraLink Backend

IoT Backend for Sensor Predictions & Email Intelligence

## 🚀 Quick Start

### Local Development
```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit configuration
nano .env

# Start development server
npm run dev
```

### Production Deployment (Azure VM)
```bash
# Run deployment script
chmod +x deploy.sh
./deploy.sh

# Or follow manual steps in deploy-azure.md
```

## 📋 Prerequisites

- Node.js 16+
- Firebase project with Realtime Database
- Gmail OAuth credentials
- Groq API key

## 🔧 Configuration

Copy `.env.example` to `.env` and configure:

```env
# Server
PORT=3001
NODE_ENV=production
SESSION_SECRET=your-secret-key

# Firebase
FIREBASE_DB_URL=https://your-project.firebaseio.com/

# Gmail OAuth
GMAIL_CLIENT_ID=your-client-id
GMAIL_CLIENT_SECRET=your-client-secret

# Groq LLM
GROQ_API_KEY=your-groq-key

# CORS
ALLOWED_ORIGINS=https://yourdomain.com
```

## 📊 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/predictions` | GET | Sensor predictions |
| `/api/emails/summarised` | GET | Email summaries |
| `/api/iot/display` | GET | IoT display data |
| `/health` | GET | Health check |
| `/callback` | GET | Gmail OAuth callback |

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   IoT Device    │    │   Frontend      │    │   Mobile App    │
│   (Small LCD)   │    │   (Dashboard)   │    │   (Future)      │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                    ┌─────────────▼─────────────┐
                    │     AuraLink Backend      │
                    │   (Express.js Server)     │
                    └─────────────┬─────────────┘
                                  │
                    ┌─────────────┼─────────────┐
                    │             │             │
            ┌───────▼───────┐ ┌───▼───┐ ┌───────▼───────┐
            │   Firebase    │ │ Groq  │ │   Gmail API   │
            │   (Sensors)   │ │ (LLM) │ │   (Emails)    │
            └───────────────┘ └───────┘ └───────────────┘
```

## 🔄 Data Flow

1. **Sensor Data**: Firebase → ARIMA Model → Predictions API
2. **Email Data**: Gmail API → Groq LLM → Summary API
3. **IoT Display**: Combined data for small screen display

## 📱 IoT Display Format

```
┌─────────────────────────┐
│ Temp: 31.1°C → 31.2°C   │
│ Hum: 67.3% → 67.3%      │
│ 1hr: 31.1°C, 67.3%      │
│                         │
│ 📧 SE interview         │
│    2025/11/1 at 2pm     │
│    [High]               │
└─────────────────────────┘
```

## 🛠️ Development

```bash
# Install dev dependencies
npm install

# Start with auto-reload
npm run dev

# Check logs
pm2 logs auralink-backend
```

## 📝 License

MIT License - see LICENSE file for details.
