const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const compression = require('compression');
const morgan = require('morgan');
const winston = require('winston');
const nodemailer = require('nodemailer');
const twilio = require('twilio');
const AWS = require('aws-sdk');
const sharp = require('sharp');
const { PDFDocument } = require('pdf-lib');
const { v4: uuidv4 } = require('uuid');
const moment = require('moment');
const _ = require('lodash');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Enhanced logging configuration
const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json()
    ),
    defaultMeta: { service: 'secure-document-share' },
    transports: [
        new winston.transports.File({ 
            filename: process.env.LOG_FILE_PATH || 'logs/error.log', 
            level: 'error' 
        }),
        new winston.transports.File({ 
            filename: process.env.LOG_FILE_PATH || 'logs/combined.log' 
        })
    ]
});

if (NODE_ENV !== 'production') {
    logger.add(new winston.transports.Console({
        format: winston.format.simple()
    }));
}

// Enhanced security middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com", "https://fonts.googleapis.com"],
            scriptSrc: ["'self'", "https://www.gstatic.com", "https://cdnjs.cloudflare.com"],
            imgSrc: ["'self'", "data:", "https:", "blob:"],
            fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
            connectSrc: ["'self'", "https://firebase.googleapis.com", "https://identitytoolkit.googleapis.com"],
            frameSrc: ["'self'"],
            objectSrc: ["'none'"],
            upgradeInsecureRequests: []
        },
    },
    hsts: {
        maxAge: parseInt(process.env.HSTS_MAX_AGE) || 31536000,
        includeSubDomains: true,
        preload: true
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

// Compression middleware
app.use(compression());

// Rate limiting with enhanced configuration
const limiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100, // limit each IP to 100 requests per windowMs
    message: {
        error: 'Too many requests from this IP, please try again later.',
        retryAfter: Math.ceil((parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000) / 1000)
    },
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path.startsWith('/health') || req.path.startsWith('/metrics')
});

app.use('/api/', limiter);

// Body parsing middleware with enhanced limits
app.use(express.json({ 
    limit: process.env.MAX_FILE_SIZE || '10mb',
    verify: (req, res, buf) => {
        try {
            JSON.parse(buf);
        } catch (e) {
            res.status(400).json({ error: 'Invalid JSON' });
            throw new Error('Invalid JSON');
        }
    }
}));
app.use(express.urlencoded({ 
    extended: true, 
    limit: process.env.MAX_FILE_SIZE || '10mb' 
}));

// CORS configuration with enhanced security
app.use(cors({
    origin: NODE_ENV === 'production' 
        ? [process.env.BASE_URL || 'https://your-domain.com'] 
        : ['http://localhost:3000', 'http://localhost:5000'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['X-Total-Count', 'X-Page-Count']
}));

// Request logging
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: NODE_ENV,
        version: require('./package.json').version
    });
});

// Metrics endpoint for monitoring
app.get('/metrics', (req, res) => {
    res.status(200).json({
        timestamp: new Date().toISOString(),
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        uptime: process.uptime()
    });
});

// Enhanced file upload configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = process.env.UPLOAD_PATH || 'uploads/';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const fileExtension = path.extname(file.originalname);
        const fileName = path.basename(file.originalname, fileExtension);
        cb(null, `${fileName}-${uniqueSuffix}${fileExtension}`);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB limit
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = process.env.ALLOWED_FILE_TYPES?.split(',') || [
            'application/pdf',
            'image/jpeg',
            'image/png',
            'image/gif',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ];
        
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error(`Invalid file type. Allowed types: ${allowedTypes.join(', ')}`), false);
        }
    }
});

// In-memory storage for demo (use database in production)
let users = [];
let documents = [];
let familyGroups = [];
let auditLogs = [];

// Enhanced encryption utilities
const algorithm = 'aes-256-gcm';
const secretKey = process.env.ENCRYPTION_KEY || 'your-secret-key-32-chars-long!!';

function encrypt(text) {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher(algorithm, secretKey);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
}

function decrypt(text) {
    try {
        const textParts = text.split(':');
        const iv = Buffer.from(textParts[0], 'hex');
        const authTag = Buffer.from(textParts[1], 'hex');
        const encryptedText = textParts[2];
        const decipher = crypto.createDecipher(algorithm, secretKey);
        decipher.setAuthTag(authTag);
        let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (error) {
        logger.error('Decryption failed:', error);
        throw new Error('Decryption failed');
    }
}

// Enhanced authentication middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }

    jwt.verify(token, process.env.JWT_SECRET || 'your-jwt-secret', (err, user) => {
        if (err) {
            logger.warn('Invalid token attempt:', { ip: req.ip, userAgent: req.get('User-Agent') });
            return res.status(403).json({ error: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
};

// Audit logging middleware
const auditLog = (action, details = {}) => {
    const logEntry = {
        id: uuidv4(),
        timestamp: new Date(),
        action,
        details,
        ipAddress: req?.ip || 'unknown',
        userAgent: req?.get('User-Agent') || 'unknown'
    };
    auditLogs.push(logEntry);
    logger.info('Audit log:', logEntry);
};

// Enhanced API Routes

// User registration with enhanced validation
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password, fullName, governmentId, phone } = req.body;

        // Enhanced input validation
        if (!username || !email || !password || !fullName || !governmentId) {
            return res.status(400).json({ error: 'All required fields must be provided' });
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({ error: 'Invalid email format' });
        }

        // Password strength validation
        if (password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters long' });
        }

        // Check if user already exists
        const existingUser = users.find(u => u.email === email || u.username === username);
        if (existingUser) {
            return res.status(400).json({ error: 'User already exists with this email or username' });
        }

        // Hash password with enhanced security
        const hashedPassword = await bcrypt.hash(password, 12);

        // Create user with enhanced data
        const newUser = {
            id: uuidv4(),
            username,
            email,
            password: hashedPassword,
            fullName,
            governmentId: encrypt(governmentId),
            phone: phone || '',
            createdAt: new Date(),
            role: 'user',
            isVerified: false,
            lastLogin: null,
            failedLoginAttempts: 0,
            accountLocked: false,
            lockoutUntil: null
        };

        users.push(newUser);

        // Generate JWT token with enhanced security
        const token = jwt.sign(
            { 
                userId: newUser.id, 
                email: newUser.email,
                role: newUser.role,
                iat: Math.floor(Date.now() / 1000),
                exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60) // 24 hours
            },
            process.env.JWT_SECRET || 'your-jwt-secret',
            { 
                algorithm: 'HS256',
                issuer: 'secure-document-share',
                audience: 'secure-document-share-users'
            }
        );

        // Audit logging
        auditLog('user_registration', { userId: newUser.id, email: newUser.email });

        // Send welcome email (if configured)
        if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
            try {
                await sendWelcomeEmail(newUser.email, newUser.fullName);
            } catch (emailError) {
                logger.warn('Failed to send welcome email:', emailError);
            }
        }

        res.status(201).json({
            message: 'User registered successfully',
            token,
            user: {
                id: newUser.id,
                username: newUser.username,
                email: newUser.email,
                fullName: newUser.fullName,
                role: newUser.role,
                isVerified: newUser.isVerified
            }
        });

        logger.info('User registered successfully:', { userId: newUser.id, email: newUser.email });

    } catch (error) {
        logger.error('Registration error:', error);
        res.status(500).json({ error: 'Server error during registration' });
    }
});

// Enhanced user login with security features
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Find user
        const user = users.find(u => u.email === email);
        if (!user) {
            return res.status(400).json({ error: 'Invalid credentials' });
        }

        // Check if account is locked
        if (user.accountLocked && user.lockoutUntil && new Date() < user.lockoutUntil) {
            const remainingTime = Math.ceil((user.lockoutUntil - new Date()) / 1000 / 60);
            return res.status(423).json({ 
                error: `Account is temporarily locked. Try again in ${remainingTime} minutes.` 
            });
        }

        // Check password
        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            // Increment failed login attempts
            user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
            
            // Lock account after 5 failed attempts
            if (user.failedLoginAttempts >= 5) {
                user.accountLocked = true;
                user.lockoutUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
                logger.warn('Account locked due to multiple failed login attempts:', { 
                    userId: user.id, 
                    email: user.email,
                    ip: req.ip 
                });
            }
            
            return res.status(400).json({ error: 'Invalid credentials' });
        }

        // Reset failed login attempts on successful login
        user.failedLoginAttempts = 0;
        user.accountLocked = false;
        user.lockoutUntil = null;
        user.lastLogin = new Date();

        // Generate JWT token
        const token = jwt.sign(
            { 
                userId: user.id, 
                email: user.email,
                role: user.role,
                iat: Math.floor(Date.now() / 1000),
                exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60) // 24 hours
            },
            process.env.JWT_SECRET || 'your-jwt-secret',
            { 
                algorithm: 'HS256',
                issuer: 'secure-document-share',
                audience: 'secure-document-share-users'
            }
        );

        // Audit logging
        auditLog('user_login', { userId: user.id, email: user.email, ip: req.ip });

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                fullName: user.fullName,
                role: user.role,
                isVerified: user.isVerified,
                lastLogin: user.lastLogin
            }
        });

        logger.info('User login successful:', { userId: user.id, email: user.email, ip: req.ip });

    } catch (error) {
        logger.error('Login error:', error);
        res.status(500).json({ error: 'Server error during login' });
    }
});

// Enhanced family group creation
app.post('/api/family-groups', authenticateToken, (req, res) => {
    try {
        const { name, description, memberEmails, permissions } = req.body;
        const userId = req.user.userId;

        if (!name || !memberEmails || !Array.isArray(memberEmails)) {
            return res.status(400).json({ error: 'Valid name and member emails are required' });
        }

        const newGroup = {
            id: uuidv4(),
            name,
            description: description || '',
            ownerId: userId,
            members: [userId, ...memberEmails],
            permissions: permissions || ['read', 'download'],
            createdAt: new Date(),
            documents: [],
            isActive: true
        };

        familyGroups.push(newGroup);

        // Audit logging
        auditLog('family_group_created', { 
            userId, 
            groupId: newGroup.id, 
            memberCount: memberEmails.length 
        });

        res.status(201).json({
            message: 'Family group created successfully',
            group: newGroup
        });

        logger.info('Family group created:', { 
            groupId: newGroup.id, 
            ownerId: userId, 
            memberCount: memberEmails.length 
        });

    } catch (error) {
        logger.error('Family group creation error:', error);
        res.status(500).json({ error: 'Server error during family group creation' });
    }
});

// Enhanced document upload with processing
app.post('/api/documents/upload', authenticateToken, upload.single('document'), async (req, res) => {
    try {
        const { title, description, familyGroupId, accessLevel, category, tags } = req.body;
        const userId = req.user.userId;
        const file = req.file;

        if (!file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        if (!title || !category) {
            return res.status(400).json({ error: 'Title and category are required' });
        }

        // Process file based on type
        let processedFile = file;
        let thumbnailPath = null;

        if (file.mimetype.startsWith('image/')) {
            // Generate thumbnail for images
            try {
                const thumbnail = await sharp(file.path)
                    .resize(200, 200, { fit: 'inside', withoutEnlargement: true })
                    .jpeg({ quality: 80 })
                    .toBuffer();
                
                thumbnailPath = path.join(path.dirname(file.path), `thumb_${path.basename(file.path)}`);
                fs.writeFileSync(thumbnailPath, thumbnail);
            } catch (sharpError) {
                logger.warn('Failed to generate thumbnail:', sharpError);
            }
        }

        // Encrypt file content
        const fileContent = fs.readFileSync(file.path);
        const encryptedContent = encrypt(fileContent.toString('base64'));

        // Save encrypted file
        const encryptedFilePath = file.path + '.encrypted';
        fs.writeFileSync(encryptedFilePath, encryptedContent);

        // Remove original file
        fs.unlinkSync(file.path);

        const newDocument = {
            id: uuidv4(),
            title,
            description: description || '',
            originalName: file.originalname,
            encryptedPath: encryptedFilePath,
            thumbnailPath,
            uploadedBy: userId,
            familyGroupId: familyGroupId || null,
            accessLevel: accessLevel || 'private',
            category: category || 'other',
            tags: tags ? tags.split(',').map(tag => tag.trim()) : [],
            uploadedAt: new Date(),
            lastAccessed: new Date(),
            fileSize: file.size,
            mimeType: file.mimetype,
            isActive: true,
            version: 1
        };

        documents.push(newDocument);

        // Audit logging
        auditLog('document_uploaded', { 
            userId, 
            documentId: newDocument.id, 
            fileName: file.originalname,
            fileSize: file.size 
        });

        res.status(201).json({
            message: 'Document uploaded successfully',
            document: {
                id: newDocument.id,
                title: newDocument.title,
                description: newDocument.description,
                originalName: newDocument.originalName,
                uploadedAt: newDocument.uploadedAt,
                category: newDocument.category,
                accessLevel: newDocument.accessLevel
            }
        });

        logger.info('Document uploaded successfully:', { 
            documentId: newDocument.id, 
            userId, 
            fileName: file.originalname 
        });

    } catch (error) {
        logger.error('Document upload error:', error);
        res.status(500).json({ error: 'Server error during document upload' });
    }
});

// Enhanced document retrieval with pagination and filtering
app.get('/api/documents', authenticateToken, (req, res) => {
    try {
        const userId = req.user.userId;
        const { page = 1, limit = 10, category, search, sortBy = 'uploadedAt', sortOrder = 'desc' } = req.query;

        let userDocuments = documents.filter(doc => 
            doc.uploadedBy === userId || 
            doc.accessLevel === 'public' ||
            (doc.accessLevel === 'family' && doc.familyGroupId && 
             familyGroups.some(group => 
                 group.id === doc.familyGroupId && 
                 group.members.includes(userId)
             ))
        );

        // Apply filters
        if (category) {
            userDocuments = userDocuments.filter(doc => doc.category === category);
        }

        if (search) {
            const searchLower = search.toLowerCase();
            userDocuments = userDocuments.filter(doc => 
                doc.title.toLowerCase().includes(searchLower) ||
                doc.description.toLowerCase().includes(searchLower) ||
                doc.tags.some(tag => tag.toLowerCase().includes(searchLower))
            );
        }

        // Apply sorting
        userDocuments.sort((a, b) => {
            let aVal = a[sortBy];
            let bVal = b[sortBy];
            
            if (sortBy === 'uploadedAt' || sortBy === 'lastAccessed') {
                aVal = new Date(aVal);
                bVal = new Date(bVal);
            }
            
            if (sortOrder === 'asc') {
                return aVal > bVal ? 1 : -1;
            } else {
                return aVal < bVal ? 1 : -1;
            }
        });

        // Apply pagination
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + parseInt(limit);
        const paginatedDocuments = userDocuments.slice(startIndex, endIndex);

        const documentsList = paginatedDocuments.map(doc => ({
            id: doc.id,
            title: doc.title,
            description: doc.description,
            originalName: doc.originalName,
            uploadedAt: doc.uploadedAt,
            lastAccessed: doc.lastAccessed,
            accessLevel: doc.accessLevel,
            category: doc.category,
            tags: doc.tags,
            fileSize: doc.fileSize,
            mimeType: doc.mimeType,
            hasThumbnail: !!doc.thumbnailPath
        }));

        res.json({
            documents: documentsList,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(userDocuments.length / limit),
                totalDocuments: userDocuments.length,
                hasNextPage: endIndex < userDocuments.length,
                hasPrevPage: page > 1
            }
        });

    } catch (error) {
        logger.error('Document retrieval error:', error);
        res.status(500).json({ error: 'Server error during document retrieval' });
    }
});

// Enhanced document download with access control
app.get('/api/documents/:id/download', authenticateToken, (req, res) => {
    try {
        const documentId = req.params.id;
        const userId = req.user.userId;

        const document = documents.find(doc => doc.id === documentId);
        if (!document) {
            return res.status(404).json({ error: 'Document not found' });
        }

        // Enhanced access control
        const hasAccess = document.uploadedBy === userId || 
                         document.accessLevel === 'public' ||
                         (document.accessLevel === 'family' && document.familyGroupId && 
                          familyGroups.some(group => 
                              group.id === document.familyGroupId && 
                              group.members.includes(userId)
                          ));

        if (!hasAccess) {
            logger.warn('Unauthorized document access attempt:', { 
                userId, 
                documentId, 
                ip: req.ip 
            });
            return res.status(403).json({ error: 'Access denied' });
        }

        // Read and decrypt file
        const encryptedContent = fs.readFileSync(document.encryptedPath, 'utf8');
        const decryptedContent = decrypt(encryptedContent);
        const fileBuffer = Buffer.from(decryptedContent, 'base64');

        // Update last accessed time
        document.lastAccessed = new Date();

        // Audit logging
        auditLog('document_downloaded', { 
            userId, 
            documentId, 
            fileName: document.originalName 
        });

        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${document.originalName}"`);
        res.setHeader('Content-Length', fileBuffer.length);
        res.send(fileBuffer);

        logger.info('Document downloaded:', { 
            documentId, 
            userId, 
            fileName: document.originalName 
        });

    } catch (error) {
        logger.error('Document download error:', error);
        res.status(500).json({ error: 'Server error during document download' });
    }
});

// Enhanced user profile endpoint
app.get('/api/profile', authenticateToken, (req, res) => {
    try {
        const userId = req.user.userId;
        const user = users.find(u => u.id === userId);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Get user statistics
        const userDocuments = documents.filter(doc => doc.uploadedBy === userId);
        const userFamilyGroups = familyGroups.filter(group => group.ownerId === userId);

        const profile = {
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                fullName: user.fullName,
                role: user.role,
                createdAt: user.createdAt,
                lastLogin: user.lastLogin,
                isVerified: user.isVerified
            },
            statistics: {
                totalDocuments: userDocuments.length,
                totalFamilyGroups: userFamilyGroups.length,
                documentsByCategory: _.countBy(userDocuments, 'category'),
                totalFileSize: userDocuments.reduce((sum, doc) => sum + (doc.fileSize || 0), 0),
                lastUpload: userDocuments.length > 0 ? 
                    Math.max(...userDocuments.map(doc => new Date(doc.uploadedAt))) : null
            }
        };

        res.json(profile);

    } catch (error) {
        logger.error('Profile retrieval error:', error);
        res.status(500).json({ error: 'Server error during profile retrieval' });
    }
});

// Document search endpoint
app.get('/api/documents/search', authenticateToken, (req, res) => {
    try {
        const userId = req.user.userId;
        const { q, category, dateFrom, dateTo, accessLevel } = req.query;

        let searchResults = documents.filter(doc => 
            doc.uploadedBy === userId || 
            doc.accessLevel === 'public' ||
            (doc.accessLevel === 'family' && doc.familyGroupId && 
             familyGroups.some(group => 
                 group.id === doc.familyGroupId && 
                 group.members.includes(userId)
             ))
        );

        // Apply search query
        if (q) {
            const query = q.toLowerCase();
            searchResults = searchResults.filter(doc => 
                doc.title.toLowerCase().includes(query) ||
                doc.description.toLowerCase().includes(query) ||
                doc.tags.some(tag => tag.toLowerCase().includes(query)) ||
                doc.originalName.toLowerCase().includes(query)
            );
        }

        // Apply category filter
        if (category) {
            searchResults = searchResults.filter(doc => doc.category === category);
        }

        // Apply date range filter
        if (dateFrom || dateTo) {
            searchResults = searchResults.filter(doc => {
                const uploadDate = new Date(doc.uploadedAt);
                if (dateFrom && uploadDate < new Date(dateFrom)) return false;
                if (dateTo && uploadDate > new Date(dateTo)) return false;
                return true;
            });
        }

        // Apply access level filter
        if (accessLevel) {
            searchResults = searchResults.filter(doc => doc.accessLevel === accessLevel);
        }

        const results = searchResults.map(doc => ({
            id: doc.id,
            title: doc.title,
            description: doc.description,
            category: doc.category,
            accessLevel: doc.accessLevel,
            uploadedAt: doc.uploadedAt,
            fileSize: doc.fileSize,
            mimeType: doc.mimeType
        }));

        res.json({
            query: q || '',
            results,
            totalResults: results.length,
            searchTime: new Date().toISOString()
        });

    } catch (error) {
        logger.error('Document search error:', error);
        res.status(500).json({ error: 'Server error during document search' });
    }
});

// Audit logs endpoint (admin only)
app.get('/api/audit-logs', authenticateToken, (req, res) => {
    try {
        const user = users.find(u => u.id === req.user.userId);
        
        if (user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { page = 1, limit = 50, action, userId, dateFrom, dateTo } = req.query;

        let filteredLogs = [...auditLogs];

        // Apply filters
        if (action) {
            filteredLogs = filteredLogs.filter(log => log.action === action);
        }

        if (userId) {
            filteredLogs = filteredLogs.filter(log => log.details.userId === userId);
        }

        if (dateFrom || dateTo) {
            filteredLogs = filteredLogs.filter(log => {
                const logDate = new Date(log.timestamp);
                if (dateFrom && logDate < new Date(dateFrom)) return false;
                if (dateTo && logDate > new Date(dateTo)) return false;
                return true;
            });
        }

        // Sort by timestamp (newest first)
        filteredLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        // Apply pagination
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + parseInt(limit);
        const paginatedLogs = filteredLogs.slice(startIndex, endIndex);

        res.json({
            logs: paginatedLogs,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(filteredLogs.length / limit),
                totalLogs: filteredLogs.length
            }
        });

    } catch (error) {
        logger.error('Audit logs retrieval error:', error);
        res.status(500).json({ error: 'Server error during audit logs retrieval' });
    }
});

// Email utility function
async function sendWelcomeEmail(email, fullName) {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        return;
    }

    const transporter = nodemailer.createTransporter({
        host: process.env.EMAIL_HOST,
        port: process.env.EMAIL_PORT,
        secure: false,
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        }
    });

    const mailOptions = {
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: email,
        subject: 'Welcome to Secure Document Share',
        html: `
            <h2>Welcome to Secure Document Share!</h2>
            <p>Hello ${fullName},</p>
            <p>Your account has been created successfully. You can now start uploading and sharing your government documents securely.</p>
            <p>Best regards,<br>The Secure Document Share Team</p>
        `
    };

    await transporter.sendMail(mailOptions);
}

// Serve static files in production
if (NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, 'dist')));
    
    app.get('*', (req, res) => {
        res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
}

// Enhanced error handling middleware
app.use((error, req, res, next) => {
    logger.error('Unhandled error:', {
        error: error.message,
        stack: error.stack,
        url: req.url,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent')
    });

    if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ 
            error: 'File too large. Maximum size allowed is 10MB.' 
        });
    }

    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({ 
            error: 'Unexpected file field in upload.' 
        });
    }

    res.status(500).json({ 
        error: NODE_ENV === 'production' ? 'Internal server error' : error.message 
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

// Graceful shutdown
process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down gracefully');
    process.exit(0);
});

process.on('SIGINT', () => {
    logger.info('SIGINT received, shutting down gracefully');
    process.exit(0);
});

// Start server
app.listen(PORT, () => {
    logger.info(`Server running on port ${PORT} in ${NODE_ENV} mode`);
    console.log(`🚀 Secure Document Share Server running on port ${PORT}`);
    console.log(`🌍 Environment: ${NODE_ENV}`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    console.log(`📈 Metrics: http://localhost:${PORT}/metrics`);
}); 