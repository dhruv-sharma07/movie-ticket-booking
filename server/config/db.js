const mongoose = require('mongoose')
const dns = require('dns')

// Allow optional custom DNS override only when explicitly configured via env
if (process.env.CUSTOM_DNS) {
  dns.setServers(process.env.CUSTOM_DNS.split(',').map((s) => s.trim()).filter(Boolean))
}

let cached = global.__mongooseCache
if (!cached) {
  cached = global.__mongooseCache = { conn: null, promise: null }
}

const connectDB = async () => {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn
  }

  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI environment variable is not configured.')
  }

  if (!cached.promise) {
    mongoose.connection.on('connected', () => {
      console.log('MongoDB connected')
    })
    mongoose.connection.on('error', (err) => {
      console.error('MongoDB connection error:', err.message)
    })

    cached.promise = mongoose
      .connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 10000,
      })
      .then((m) => {
        cached.conn = m
        return m
      })
      .catch((err) => {
        cached.promise = null
        throw err
      })
  }

  return cached.promise
}

module.exports = connectDB
