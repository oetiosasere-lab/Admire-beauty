const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');

dotenv.config();

const authRoutes = require('./routes/authRoutes');
const servicesRoutes = require('./routes/servicesRoutes');
const bookingsRoutes = require('./routes/bookingsRoutes');
const availabilityRoutes = require('./routes/availabilityRoutes');
const supportRoutes = require('./routes/supportRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { supabase, isConfigured } = require('./config/supabase');
const { sendTestEmail } = require('./services/emailService');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;

// Security Headers
app.use(helmet());

// CORS Configuration
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim())
  : ['http://localhost:5173', 'http://localhost:3000', 'https://admirebeauty.vercel.app'];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.indexOf(origin) !== -1 ||
        origin.endsWith('.vercel.app') ||
        process.env.NODE_ENV === 'development'
      ) {
        return callback(null, true);
      }
      return callback(new Error('Cross-Origin Request Blocked by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Logging
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Body Parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate Limiting (100 requests per 15 minutes)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: {
    success: false,
    message: 'Too many requests from this IP address, please try again in 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Admire Beauty Backend API',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    supabaseConnected: isConfigured,
  });
});

// Simple Database Connection Test Route
app.get('/api/test-db', async (req, res) => {
  if (!isConfigured || !supabase) {
    return res.status(503).json({
      success: false,
      connected: false,
      message: 'Supabase is not configured. Check SUPABASE_URL and SUPABASE_SECRET_KEY in backend/.env.',
    });
  }

  try {
    const { data, error } = await supabase
      .from('services')
      .select('id, name')
      .limit(5);

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(200).json({
          success: true,
          connected: true,
          tablesReady: false,
          message: 'Connected to Supabase! Next step: run backend/supabase_schema.sql in your Supabase SQL Editor to create the tables.',
        });
      }

      return res.status(500).json({
        success: false,
        connected: false,
        message: error.message,
      });
    }

    return res.json({
      success: true,
      connected: true,
      tablesReady: true,
      message: 'Successfully connected to Supabase and read from the database!',
      servicesCount: data.length,
      sampleServices: data,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      connected: false,
      message: err.message || 'Failed to connect to Supabase.',
    });
  }
});

// Safe Temporary Resend Test Route (rate-limited, fixed owner recipient only, never exposes API key)
const testEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: {
    success: false,
    message: 'Too many test email requests. Please wait 15 minutes before trying again.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.get('/api/test-email', testEmailLimiter, async (req, res) => {
  try {
    const result = await sendTestEmail();
    if (!result.configured) {
      return res.status(503).json(result);
    }
    return res.status(result.success ? 200 : 502).json(result);
  } catch (err) {
    return res.status(500).json({
      success: false,
      configured: Boolean((process.env.RESEND_API_KEY || '').trim()),
      accepted: false,
      message: err.message || 'Unexpected error while sending test email.',
    });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/availability', availabilityRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/admin', adminRoutes);

// 404 & Central Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(` ✨ Admire Beauty Backend running on port ${PORT}`);
    console.log(` 🌐 Health endpoint: http://localhost:${PORT}/api/health`);
    console.log(` 🔒 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`===============================================`);
  });
}

module.exports = app;
