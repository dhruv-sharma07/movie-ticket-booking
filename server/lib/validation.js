// Pure validation, pricing, origin, and sanitization helpers shared across controllers and tests.

const SEAT_HOLD_MINUTES = 10
const STRIPE_MIN_EXPIRY_MINUTES = 30
const MAX_SEATS_PER_BOOKING = Math.max(1, Number(process.env.MAX_SEATS_PER_BOOKING) || 10)

const buildValidSeatSet = () => {
  const seats = new Set()
  // Rows A-B: 9 seats each (18 seats)
  for (const row of ['A', 'B']) {
    for (let num = 1; num <= 9; num += 1) {
      seats.add(`${row}${num}`)
    }
  }
  // Rows C-G: 18 seats each (90 seats)
  for (const row of ['C', 'D', 'E', 'F', 'G']) {
    for (let num = 1; num <= 18; num += 1) {
      seats.add(`${row}${num}`)
    }
  }
  return seats
}

const VALID_SEATS = buildValidSeatSet()

/**
 * Validates user-submitted seat IDs for a booking.
 * Returns { valid: true, seats: string[] } or { valid: false, message: string }.
 */
const validateSeats = (selectedSeats, maxSeats = MAX_SEATS_PER_BOOKING) => {
  if (!Array.isArray(selectedSeats) || selectedSeats.length === 0) {
    return { valid: false, message: 'Please select at least one seat.' }
  }
  if (selectedSeats.length > maxSeats) {
    return { valid: false, message: `You can book at most ${maxSeats} seats per transaction.` }
  }

  const normalized = []
  const seen = new Set()
  for (const raw of selectedSeats) {
    if (typeof raw !== 'string') {
      return { valid: false, message: 'Invalid seat identifier.' }
    }
    const seat = raw.trim().toUpperCase()
    if (!VALID_SEATS.has(seat)) {
      return { valid: false, message: `Seat "${seat}" does not exist.` }
    }
    if (seen.has(seat)) {
      return { valid: false, message: `Duplicate seat "${seat}" selected.` }
    }
    seen.add(seat)
    normalized.push(seat)
  }

  return { valid: true, seats: normalized }
}

/**
 * Computes Stripe-safe integer cent amounts to prevent floating-point drift
 * and ensure multi-seat bookings charge for all seats.
 */
const calculateBookingAmount = (showPrice, seatCount) => {
  const price = Number(showPrice)
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error('Invalid show price.')
  }
  if (!Number.isInteger(seatCount) || seatCount <= 0) {
    throw new Error('Invalid seat count.')
  }
  const unitAmountCents = Math.round(price * 100)
  const totalAmountCents = unitAmountCents * seatCount
  const totalAmount = totalAmountCents / 100
  return { unitAmountCents, totalAmountCents, totalAmount }
}

/**
 * Parses allowed CORS / redirect origins from env vars.
 */
const getAllowedOrigins = () => {
  const configured = []
  if (process.env.CLIENT_URL) configured.push(process.env.CLIENT_URL)
  if (process.env.ALLOWED_ORIGINS) {
    configured.push(...process.env.ALLOWED_ORIGINS.split(','))
  }
  const defaults =
    process.env.NODE_ENV === 'production'
      ? []
      : ['http://localhost:5173', 'http://localhost:4173', 'http://localhost:3000']

  return [...new Set([...configured, ...defaults].map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean))]
}

/**
 * Returns a safe redirect origin for Stripe success/cancel URLs (prevents open redirects).
 */
const resolveSafeOrigin = (requestOrigin) => {
  const allowed = getAllowedOrigins()
  const cleaned = typeof requestOrigin === 'string' ? requestOrigin.trim().replace(/\/+$/, '') : ''

  if (cleaned && allowed.includes(cleaned)) {
    return cleaned
  }
  if (process.env.CLIENT_URL) {
    return process.env.CLIENT_URL.trim().replace(/\/+$/, '')
  }
  if (allowed.length > 0) {
    return allowed[0]
  }
  return 'http://localhost:5173'
}

/**
 * Validates admin show creation payload.
 */
const validateShowInput = ({ movieId, showsInput, showPrice }) => {
  const normalizedMovieId = String(movieId ?? '').trim()
  if (!/^\d+$/.test(normalizedMovieId)) {
    return { valid: false, message: 'A valid numeric TMDB movieId is required.' }
  }

  const price = Number(showPrice)
  if (!Number.isFinite(price) || price <= 0 || price > 100000) {
    return { valid: false, message: 'Show price must be a positive number.' }
  }

  if (!Array.isArray(showsInput) || showsInput.length === 0) {
    return { valid: false, message: 'At least one show date/time is required.' }
  }

  const now = Date.now()
  const uniqueDates = new Map()
  for (const rawIso of showsInput) {
    const dt = new Date(rawIso)
    if (Number.isNaN(dt.getTime())) {
      return { valid: false, message: `Invalid show date/time: "${rawIso}".` }
    }
    if (dt.getTime() <= now) {
      return { valid: false, message: 'Show date/time must be in the future.' }
    }
    const iso = dt.toISOString()
    if (!uniqueDates.has(iso)) {
      uniqueDates.set(iso, dt)
    }
  }

  return {
    valid: true,
    movieId: normalizedMovieId,
    showPrice: Math.round(price * 100) / 100,
    showDates: Array.from(uniqueDates.values()),
  }
}

/**
 * Escapes HTML special characters to prevent HTML injection in email templates.
 */
const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

/**
 * Computes Stripe checkout session expiry (>= 30 minutes per Stripe API requirement).
 */
const getStripeExpiresAt = (nowMs = Date.now()) =>
  Math.floor(nowMs / 1000) + STRIPE_MIN_EXPIRY_MINUTES * 60

/**
 * Computes seat-hold expiry timestamp (10 minutes by default).
 */
const getSeatHoldExpiresAt = (nowMs = Date.now()) =>
  new Date(nowMs + SEAT_HOLD_MINUTES * 60 * 1000)

module.exports = {
  SEAT_HOLD_MINUTES,
  STRIPE_MIN_EXPIRY_MINUTES,
  MAX_SEATS_PER_BOOKING,
  VALID_SEATS,
  validateSeats,
  calculateBookingAmount,
  getAllowedOrigins,
  resolveSafeOrigin,
  validateShowInput,
  escapeHtml,
  getStripeExpiresAt,
  getSeatHoldExpiresAt,
}
