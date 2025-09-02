# 🚀 Production Deployment Guide

This guide will help you deploy the Secure Document Share application to production with enterprise-grade security and performance.

## 📋 Prerequisites

- Node.js 16+ and npm 8+
- Firebase account
- Domain name (for production)
- SSL certificate
- Environment variables configured

## 🔧 Step 1: Environment Setup

### 1.1 Create Environment File
```bash
# Copy the example environment file
cp env.example .env

# Edit the .env file with your production values
nano .env
```

### 1.2 Required Environment Variables
```bash
# Application
NODE_ENV=production
PORT=5000
BASE_URL=https://your-domain.com

# Security
JWT_SECRET=your-super-secret-jwt-key-32-chars-minimum
ENCRYPTION_KEY=your-32-character-encryption-key-here
SESSION_SECRET=your-session-secret-key-here

# Firebase Configuration
FIREBASE_API_KEY=your-firebase-api-key
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project.appspot.com
FIREBASE_MESSAGING_SENDER_ID=your-sender-id
FIREBASE_APP_ID=your-app-id
FIREBASE_PRIVATE_KEY=your-private-key
FIREBASE_CLIENT_EMAIL=your-client-email
```

## 🔥 Step 2: Firebase Setup

### 2.1 Install Firebase CLI
```bash
npm install -g firebase-tools
```

### 2.2 Login to Firebase
```bash
firebase login
```

### 2.3 Initialize Firebase Project
```bash
firebase init
```

Select the following options:
- ✅ Hosting
- ✅ Firestore
- ✅ Storage
- ✅ Functions (optional)
- ✅ Emulators (for development)

### 2.4 Configure Firebase Services

#### Firestore Database
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project
3. Go to Firestore Database
4. Create database in production mode
5. Deploy security rules:
```bash
firebase deploy --only firestore:rules
```

#### Storage
1. Go to Storage in Firebase Console
2. Get started with default rules
3. Deploy storage rules:
```bash
firebase deploy --only storage
```

#### Authentication
1. Go to Authentication in Firebase Console
2. Enable Email/Password authentication
3. Configure authorized domains
4. Set up password reset templates

## 🏗️ Step 3: Build and Deploy

### 3.1 Install Dependencies
```bash
npm install
```

### 3.2 Build for Production
```bash
npm run build
```

### 3.3 Deploy to Firebase Hosting
```bash
npm run deploy:hosting
```

### 3.4 Deploy Backend (Optional)
If you want to use Firebase Functions instead of a separate server:
```bash
npm run deploy:functions
```

## 🌐 Step 4: Domain and SSL Setup

### 4.1 Custom Domain
1. Go to Firebase Hosting
2. Click "Add custom domain"
3. Enter your domain name
4. Follow DNS configuration instructions

### 4.2 SSL Certificate
Firebase automatically provides SSL certificates for custom domains.

### 4.3 DNS Configuration
Add these records to your domain provider:
```
Type: A
Name: @
Value: 151.101.1.195

Type: A
Name: @
Value: 151.101.65.195

Type: CNAME
Name: www
Value: your-project.firebaseapp.com
```

## 🔒 Step 5: Security Hardening

### 5.1 Update Firebase Security Rules
```bash
# Deploy updated security rules
firebase deploy --only firestore:rules,storage
```

### 5.2 Environment Security
- Use strong, unique secrets
- Rotate keys regularly
- Monitor access logs
- Enable Firebase App Check

### 5.3 Content Security Policy
Update the CSP in your HTML files:
```html
<meta http-equiv="Content-Security-Policy" 
      content="default-src 'self'; 
               script-src 'self' 'unsafe-inline' https://www.gstatic.com https://cdnjs.cloudflare.com;
               style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com;
               img-src 'self' data: https: blob:;
               font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com;
               connect-src 'self' https://firebase.googleapis.com https://identitytoolkit.googleapis.com;">
```

## 📊 Step 6: Monitoring and Analytics

### 6.1 Firebase Analytics
1. Enable Google Analytics in Firebase Console
2. Add tracking code to your app
3. Monitor user behavior and performance

### 6.2 Error Monitoring
1. Set up Firebase Crashlytics
2. Monitor application errors
3. Set up alerts for critical issues

### 6.3 Performance Monitoring
1. Enable Firebase Performance Monitoring
2. Track page load times
3. Monitor API response times

## 🚀 Step 7: Production Checklist

### 7.1 Security
- [ ] Environment variables configured
- [ ] Firebase security rules deployed
- [ ] SSL certificate active
- [ ] Content Security Policy implemented
- [ ] Rate limiting enabled
- [ ] Input validation active
- [ ] File upload restrictions set

### 7.2 Performance
- [ ] Assets minified and compressed
- [ ] CDN configured
- [ ] Caching headers set
- [ ] Images optimized
- [ ] Lazy loading implemented

### 7.3 Monitoring
- [ ] Error tracking enabled
- [ ] Performance monitoring active
- [ ] Analytics configured
- [ ] Logging set up
- [ ] Alerts configured

### 7.4 Backup
- [ ] Database backup strategy
- [ ] File storage backup
- [ ] Configuration backup
- [ ] Disaster recovery plan

## 🔧 Step 8: Maintenance

### 8.1 Regular Updates
```bash
# Update dependencies
npm update

# Security audit
npm audit

# Run tests
npm test

# Deploy updates
npm run deploy
```

### 8.2 Monitoring
- Check Firebase Console daily
- Monitor error logs
- Review performance metrics
- Check security events

### 8.3 Backup
- Export Firestore data monthly
- Backup Firebase Storage
- Document configuration changes
- Test restore procedures

## 🆘 Troubleshooting

### Common Issues

#### 1. Build Failures
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
npm run build
```

#### 2. Firebase Deploy Issues
```bash
# Check Firebase CLI version
firebase --version

# Re-login to Firebase
firebase logout
firebase login

# Clear Firebase cache
firebase use --clear
```

#### 3. Environment Variable Issues
```bash
# Verify environment file
cat .env

# Check if variables are loaded
node -e "console.log(process.env.NODE_ENV)"
```

#### 4. Security Rule Issues
```bash
# Test rules locally
firebase emulators:start

# Validate rules syntax
firebase deploy --only firestore:rules --dry-run
```

## 📞 Support

### Getting Help
1. Check Firebase documentation
2. Review error logs
3. Check GitHub issues
4. Contact support team

### Emergency Procedures
1. Rollback to previous version
2. Disable problematic features
3. Contact system administrator
4. Document incident details

## 🎯 Next Steps

After successful deployment:

1. **User Testing**: Test with real users
2. **Performance Optimization**: Monitor and optimize
3. **Feature Development**: Add new features
4. **Scaling**: Plan for growth
5. **Compliance**: Ensure regulatory compliance

## 📚 Additional Resources

- [Firebase Documentation](https://firebase.google.com/docs)
- [Firebase Security Rules](https://firebase.google.com/docs/rules)
- [Firebase Hosting](https://firebase.google.com/docs/hosting)
- [Node.js Production Best Practices](https://nodejs.org/en/docs/guides/nodejs-docker-webapp/)

---

**Remember**: Security is an ongoing process. Regularly review and update your security measures, monitor for threats, and keep your dependencies updated.
