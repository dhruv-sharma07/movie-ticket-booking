const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')

const {
  validateSeats,
  calculateBookingAmount,
  validateShowInput,
  resolveSafeOrigin,
  escapeHtml,
  getStripeExpiresAt,
  getSeatHoldExpiresAt,
  VALID_SEATS,
} = require('../lib/validation')

test('VALID_SEATS matches the 108-seat layout', () => {
  assert.equal(VALID_SEATS.size, 108)
  assert.equal(VALID_SEATS.has('A1'), true)
  assert.equal(VALID_SEATS.has('A9'), true)
  assert.equal(VALID_SEATS.has('A10'), false)
  assert.equal(VALID_SEATS.has('C18'), true)
  assert.equal(VALID_SEATS.has('G18'), true)
  assert.equal(VALID_SEATS.has('H1'), false)
})

test('validateSeats accepts valid seats and normalizes case', () => {
  const res = validateSeats(['a1', ' B2 ', 'C18'])
  assert.deepEqual(res, { valid: true, seats: ['A1', 'B2', 'C18'] })
})

test('validateSeats rejects empty, duplicate, unknown, and excessive seats', () => {
  assert.equal(validateSeats([]).valid, false)
  assert.equal(validateSeats(null).valid, false)
  assert.equal(validateSeats(['A1', 'A1']).valid, false)
  assert.equal(validateSeats(['Z99']).valid, false)
  assert.equal(validateSeats(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'B1', 'B2']).valid, false)
})

test('calculateBookingAmount computes exact multi-seat totals without floating-point drift', () => {
  const res = calculateBookingAmount(12.99, 3)
  assert.equal(res.unitAmountCents, 1299)
  assert.equal(res.totalAmountCents, 3897)
  assert.equal(res.totalAmount, 38.97)
})

test('calculateBookingAmount rejects invalid price or count', () => {
  assert.throws(() => calculateBookingAmount(0, 2))
  assert.throws(() => calculateBookingAmount(-10, 2))
  assert.throws(() => calculateBookingAmount(10, 0))
  assert.throws(() => calculateBookingAmount(10, 1.5))
})

test('validateShowInput accepts future deduplicated timestamps and rejects bad inputs', () => {
  const future1 = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  const future2 = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
  const past = new Date(Date.now() - 60 * 60 * 1000).toISOString()

  const ok = validateShowInput({ movieId: '12345', showsInput: [future1, future1, future2], showPrice: '15.5' })
  assert.equal(ok.valid, true)
  assert.equal(ok.showDates.length, 2)
  assert.equal(ok.showPrice, 15.5)

  assert.equal(validateShowInput({ movieId: 'abc', showsInput: [future1], showPrice: 10 }).valid, false)
  assert.equal(validateShowInput({ movieId: '123', showsInput: [past], showPrice: 10 }).valid, false)
  assert.equal(validateShowInput({ movieId: '123', showsInput: [future1], showPrice: -5 }).valid, false)
  assert.equal(validateShowInput({ movieId: '123', showsInput: [], showPrice: 10 }).valid, false)
})

test('resolveSafeOrigin blocks untrusted origins', () => {
  const prevClient = process.env.CLIENT_URL
  const prevAllowed = process.env.ALLOWED_ORIGINS
  process.env.CLIENT_URL = 'https://quickshow.example.com'
  process.env.ALLOWED_ORIGINS = 'https://preview.example.com'

  try {
    assert.equal(resolveSafeOrigin('https://quickshow.example.com/'), 'https://quickshow.example.com')
    assert.equal(resolveSafeOrigin('https://preview.example.com'), 'https://preview.example.com')
    assert.equal(resolveSafeOrigin('https://evil-phishing.example.net'), 'https://quickshow.example.com')
    assert.equal(resolveSafeOrigin(undefined), 'https://quickshow.example.com')
  } finally {
    if (prevClient === undefined) delete process.env.CLIENT_URL
    else process.env.CLIENT_URL = prevClient
    if (prevAllowed === undefined) delete process.env.ALLOWED_ORIGINS
    else process.env.ALLOWED_ORIGINS = prevAllowed
  }
})

test('escapeHtml neutralizes HTML injection characters', () => {
  assert.equal(
    escapeHtml('<script>alert("x")</script> & \'y\''),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;'
  )
})

test('expiry helpers respect 10-min seat hold and >=30-min Stripe minimum', () => {
  const now = 1_700_000_000_000
  const hold = getSeatHoldExpiresAt(now)
  const stripeExp = getStripeExpiresAt(now)
  assert.equal(hold.getTime() - now, 10 * 60 * 1000)
  assert.equal(stripeExp - Math.floor(now / 1000), 30 * 60)
})

test('server preserves raw Buffer for Stripe webhook and exposes /api/health', async () => {
  const prevSecret = process.env.STRIPE_WEBHOOK_SECRET
  const prevKey = process.env.STRIPE_SECRET_KEY
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret'
  process.env.STRIPE_SECRET_KEY = 'sk_test_dummy'

  const app = require('../server')
  const server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, resolve))
  const { port } = server.address()

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`)
    assert.equal(healthRes.status, 200)
    const healthJson = await healthRes.json()
    assert.equal(healthJson.status, 'ok')

    // 2. Stripe webhook receives raw body -> fails signature verification (400), NOT 500 JSON-parsed bug
    const hookRes = await fetch(`http://127.0.0.1:${port}/api/booking/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': 't=123,v1=invalid',
      },
      body: JSON.stringify({ id: 'evt_test', type: 'checkout.session.completed' }),
    })
    assert.equal(hookRes.status, 400)
    const hookText = await hookRes.text()
    assert.match(hookText, /Webhook Error/i)

    // 3. Unknown API route returns 404 JSON
    const notFoundRes = await fetch(`http://127.0.0.1:${port}/api/does-not-exist`)
    assert.equal(notFoundRes.status, 404)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    if (prevSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET
    else process.env.STRIPE_WEBHOOK_SECRET = prevSecret
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY
    else process.env.STRIPE_SECRET_KEY = prevKey
  }
})
