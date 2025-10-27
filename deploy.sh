#!/bin/bash

# AuraLink Backend Deployment Script for Azure VM
echo "🚀 Starting AuraLink Backend Deployment..."

# Check if .env exists
if [ ! -f .env ]; then
    echo "❌ .env file not found!"
    echo "📝 Please copy .env.example to .env and configure it first:"
    echo "   cp .env.example .env"
    echo "   nano .env"
    exit 1
fi

# Check if serviceAccountKey.json exists
if [ ! -f serviceAccountKey.json ]; then
    echo "❌ serviceAccountKey.json not found!"
    echo "📝 Please upload your Firebase service account key:"
    echo "   scp serviceAccountKey.json user@your-vm-ip:/path/to/auralink/"
    exit 1
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm install --production

# Check if PM2 is installed
if ! command -v pm2 &> /dev/null; then
    echo "📦 Installing PM2..."
    sudo npm install -g pm2
fi

# Stop existing process if running
echo "🛑 Stopping existing processes..."
pm2 stop auralink-backend 2>/dev/null || true
pm2 delete auralink-backend 2>/dev/null || true

# Start application
echo "🚀 Starting application..."
pm2 start server.js --name "auralink-backend"

# Save PM2 configuration
pm2 save

echo "✅ Deployment complete!"
echo "📊 Check status: pm2 status"
echo "📝 View logs: pm2 logs auralink-backend"
echo "🌐 Application should be running on port $(grep PORT .env | cut -d '=' -f2 || echo '3001')"
