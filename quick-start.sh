#!/bin/bash

# 🚀 Secure Document Share - Quick Start Script
# This script will help you set up and run the application quickly

echo "🚀 Welcome to Secure Document Share!"
echo "======================================"
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 16+ first."
    echo "   Download from: https://nodejs.org/"
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "❌ Node.js version 16+ is required. Current version: $(node -v)"
    echo "   Please upgrade Node.js from: https://nodejs.org/"
    exit 1
fi

echo "✅ Node.js $(node -v) detected"
echo "✅ npm $(npm -v) detected"
echo ""

# Check if .env file exists
if [ ! -f .env ]; then
    echo "📝 Creating environment file..."
    if [ -f env.example ]; then
        cp env.example .env
        echo "✅ Environment file created from env.example"
        echo "⚠️  Please edit .env file with your Firebase configuration"
    else
        echo "❌ env.example file not found. Please create .env manually."
        exit 1
    fi
else
    echo "✅ Environment file (.env) already exists"
fi

echo ""

# Install dependencies
echo "📦 Installing dependencies..."
npm install

if [ $? -eq 0 ]; then
    echo "✅ Dependencies installed successfully"
else
    echo "❌ Failed to install dependencies"
    exit 1
fi

echo ""

# Check if Firebase CLI is installed
if ! command -v firebase &> /dev/null; then
    echo "📥 Installing Firebase CLI..."
    npm install -g firebase-tools
    
    if [ $? -eq 0 ]; then
        echo "✅ Firebase CLI installed successfully"
    else
        echo "❌ Failed to install Firebase CLI"
        echo "   You can install it manually: npm install -g firebase-tools"
    fi
else
    echo "✅ Firebase CLI already installed"
fi

echo ""

# Check if .firebaserc exists
if [ ! -f .firebaserc ]; then
    echo "🔥 Firebase project not configured"
    echo "   Run 'firebase login' and 'firebase init' to set up your project"
    echo "   Or run this script with --demo flag to use demo mode"
else
    echo "✅ Firebase project configured"
fi

echo ""

# Check if user wants to run in demo mode
if [ "$1" = "--demo" ]; then
    echo "🎭 Starting in DEMO MODE..."
    echo "   This will run the application without Firebase setup"
    echo ""
    
    # Start development server
    echo "🚀 Starting development server..."
    npm run dev
else
    echo "🎯 Ready to start development!"
    echo ""
    echo "Next steps:"
    echo "1. Edit .env file with your Firebase configuration"
    echo "2. Run 'firebase login' to authenticate"
    echo "3. Run 'firebase init' to configure your project"
    echo "4. Run 'npm run dev' to start development server"
    echo "5. Run 'npm run build' to build for production"
    echo "6. Run 'npm run deploy' to deploy to Firebase"
    echo ""
    echo "For demo mode, run: ./quick-start.sh --demo"
    echo ""
    echo "📚 See DEPLOYMENT.md for detailed setup instructions"
fi

echo ""
echo "🎉 Setup complete! Happy coding! 🚀"
