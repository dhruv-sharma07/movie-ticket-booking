require('dotenv').config()
const express = require('express')
const cors = require('cors')
const mongoose = require('mongoose')
const { clerkMiddleware } = require('@clerk/express')
const { serve } = require('inngest/express')
const { inngest, functions } = require('./inngest/index.js')
const showRouter = require('./routes/show.router')
const connectDB = require('./config/db')
const bookingRouter = require('./routes/booking.router.js')
const stripeWebhooks = require('./controllers/stripeWebhooks')
const adminrouter = require('./routes/admin.router.js')
const userRouter = require('./routes/user.router.js')
const theatersRouter = require('./routes/theater.router.js')
const { getAllowedOrigins } = require('./lib/validation')

const app = express()
const port = Number(process.env.PORT) || 3000

app.disable('x-powered-by')

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  next()
})

// Restricted CORS allowlist (allows requests with no Origin header such as webhooks/CLI)
const allowedOrigins = getAllowedOrigins()
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true)
      const normalized = origin.replace(/\/+$/, '')
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true)
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`))
    },
    credentials: true,
  })
)

// Ensure MongoDB is connected for DB-backed routes (cached across serverless invocations)
const ensureDB = async (req, res, next) => {
  try {
    await connectDB()
    return next()
  } catch (err) {
    console.error('[DB middleware]', err.message)
    return res.status(503).json({ success: false, message: 'Database unavailable.' })
  }
}

// Liveness & health endpoints (no Clerk / DB hard dependency)
app.get('/', (req, res) => {
  res.send('server is Live')
})

app.get('/api/health', (req, res) => {
  const readyStates = ['disconnected', 'connected', 'connecting', 'disconnecting']
  res.json({
    success: true,
    status: 'ok',
    db: readyStates[mongoose.connection.readyState] || 'unknown',
  })
})

// Stripe webhook MUST be registered BEFORE express.json() so req.body stays a raw Buffer,
// and BEFORE clerkMiddleware() because it authenticates via Stripe HMAC signature.
app.post(
  '/api/booking/webhook',
  express.raw({ type: 'application/json' }),
  stripeWebhooks.handleWebhook
)

app.use(express.json({ limit: '1mb' }))

// Inngest uses its own signing key (does not use Clerk auth)
app.use('/api/inngest', ensureDB, serve({ client: inngest, functions }))

// Public theatres proxy (does not require MongoDB or Clerk)
app.use('/api/theatres', theatersRouter)

// Clerk auth middleware for authenticated/app REST routes
const authAndDB = [clerkMiddleware(), ensureDB]
app.use('/api/shows', authAndDB, showRouter)
app.use('/api/booking', authAndDB, bookingRouter)
app.use('/api/admin', authAndDB, adminrouter)
app.use('/api/user', authAndDB, userRouter)

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` })
})

// Centralized error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err && typeof err.message === 'string' && err.message.includes('not allowed by CORS')) {
    return res.status(403).json({ success: false, message: err.message })
  }
  console.error('[Unhandled Error]', err)
  const isProd = process.env.NODE_ENV === 'production'
  return res.status(err.status || 500).json({
    success: false,
    message: isProd ? 'Internal server error' : err.message || 'Internal server error',
  })
})

if (require.main === module) {
  connectDB()
    .then(() => {
      app.listen(port, () => {
        console.log(`Server is running on port ${port}`)
      })
    })
    .catch((err) => {
      console.error('Failed to connect to MongoDB:', err.message)
      process.exit(1)
    })
}

module.exports = app
