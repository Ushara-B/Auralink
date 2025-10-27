# AuraLink Backend - Azure VM Deployment Guide

## 🚀 Quick Deployment Steps

### 1. Prepare Your Azure VM
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 18+
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PM2 for process management
sudo npm install -g pm2

# Install Git
sudo apt install git -y
```

### 2. Deploy Application
```bash
# Clone your repository
git clone <your-repo-url>
cd auralink

# Install dependencies
npm install --production

# Copy environment file
cp .env.example .env
nano .env  # Edit with your values
```

### 3. Configure Environment (.env)
```env
# Server Configuration
PORT=3001
NODE_ENV=production
SESSION_SECRET=your-super-secret-session-key-here

# Firebase Configuration
FIREBASE_DB_URL=https://your-project-id-default-rtdb.firebaseio.com/

# Gmail OAuth Configuration
GMAIL_CLIENT_ID=your-gmail-client-id.apps.googleusercontent.com
GMAIL_CLIENT_SECRET=your-gmail-client-secret

# Groq LLM Configuration
GROQ_API_KEY=your-groq-api-key-here

# CORS Configuration
ALLOWED_ORIGINS=https://yourdomain.com,http://your-ip:3000

# Prediction Configuration
PREDICTION_INTERVAL_MINUTES=10
```

### 4. Upload Firebase Service Account Key
```bash
# Upload your serviceAccountKey.json to the server
scp serviceAccountKey.json user@your-vm-ip:/path/to/auralink/
```

### 5. Start Application
```bash
# Start with PM2
pm2 start server.js --name "auralink-backend"

# Save PM2 configuration
pm2 save
pm2 startup

# Check status
pm2 status
pm2 logs auralink-backend
```

### 6. Configure Firewall
```bash
# Allow HTTP traffic
sudo ufw allow 3001
sudo ufw allow ssh
sudo ufw enable
```

### 7. Configure Nginx (Optional)
```bash
# Install Nginx
sudo apt install nginx -y

# Create configuration
sudo nano /etc/nginx/sites-available/auralink

# Add this configuration:
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}

# Enable site
sudo ln -s /etc/nginx/sites-available/auralink /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

## 🔧 Environment Variables Reference

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `PORT` | Server port | 3001 | No |
| `NODE_ENV` | Environment | development | No |
| `SESSION_SECRET` | Session secret key | fallback-secret | Yes |
| `FIREBASE_DB_URL` | Firebase database URL | - | Yes |
| `GMAIL_CLIENT_ID` | Gmail OAuth client ID | - | Yes |
| `GMAIL_CLIENT_SECRET` | Gmail OAuth client secret | - | Yes |
| `GROQ_API_KEY` | Groq API key | - | Yes |
| `ALLOWED_ORIGINS` | CORS allowed origins | localhost:3000 | No |
| `PREDICTION_INTERVAL_MINUTES` | Cron interval | 10 | No |

## 📊 API Endpoints

- `GET /api/predictions` - Sensor predictions
- `GET /api/emails/summarised` - Email summaries
- `GET /api/iot/display` - IoT display data
- `GET /health` - Health check
- `POST /api/emails/revoke` - Revoke Gmail access

## 🔍 Monitoring

```bash
# Check application status
pm2 status

# View logs
pm2 logs auralink-backend

# Restart application
pm2 restart auralink-backend

# Monitor resources
pm2 monit
```

## 🛠️ Troubleshooting

### Common Issues:
1. **Port already in use**: Change PORT in .env
2. **CORS errors**: Update ALLOWED_ORIGINS
3. **Firebase errors**: Check serviceAccountKey.json
4. **Gmail auth fails**: Verify OAuth credentials

### Logs:
```bash
# Application logs
pm2 logs auralink-backend

# System logs
sudo journalctl -u nginx
```

## 🔄 Updates

```bash
# Pull latest changes
git pull origin main

# Install new dependencies
npm install --production

# Restart application
pm2 restart auralink-backend
```
