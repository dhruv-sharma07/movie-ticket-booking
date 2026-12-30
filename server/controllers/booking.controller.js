const mongoose = require('mongoose')
const showModel = require('../models/show.model')
const bookingModel = require('../models/booking.model')
const { inngest } = require('../inngest')
const {
  validateSeats,
  calculateBookingAmount,
  resolveSafeOrigin,
  getStripeExpiresAt,
  getSeatHoldExpiresAt,
} = require('../lib/validation')
const {
  getStripeClient,
  releaseSeatsForBooking,
  expireStripeSessionSafely,
  markBookingPaidAtomic,
} = require('../lib/bookingService')

const CANCELLATION_CUTOFF_HOURS = Number(process.env.CANCELLATION_CUTOFF_HOURS ?? 2)

const buildStripeSession = async ({ origin, booking, showData }) => {
  const stripeInstance = getStripeClient()
  const currency = (booking.currency || process.env.STRIPE_CURRENCY || 'usd').toLowerCase()
  const { unitAmountCents } = calculateBookingAmount(showData.showPrice, booking.bookedSeats.length)
  const safeOrigin = resolveSafeOrigin(origin)

  const lineItems = [
    {
      price_data: {
        currency,
        product_data: {
          name: `${showData.movie.title} — Seats: ${booking.bookedSeats.join(', ')}`,
        },
        unit_amount: unitAmountCents,
      },
      quantity: booking.bookedSeats.length,
    },
  ]

  return stripeInstance.checkout.sessions.create({
    success_url: `${safeOrigin}/my-bookings?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${safeOrigin}/my-bookings?cancelled=true`,
    line_items: lineItems,
    mode: 'payment',
    metadata: {
      bookingId: booking._id.toString(),
    },
    // Stripe requires expires_at >= 30 min; seat hold expiry (10 min) is enforced
    // server-side via booking.expiresAt + Inngest calling sessions.expire()
    expires_at: getStripeExpiresAt(),
  })
}

const createBooking = async (req, res) => {
  let lockedShowId = null
  let lockedSeats = []
  let createdBooking = null

  try {
    const userId = req.userId
    const { showId, selectedSeats } = req.body || {}
    const { origin } = req.headers

    if (!showId || !mongoose.Types.ObjectId.isValid(showId)) {
      return res.status(400).json({ success: false, message: 'A valid showId is required.' })
    }

    const seatValidation = validateSeats(selectedSeats)
    if (!seatValidation.valid) {
      return res.status(400).json({ success: false, message: seatValidation.message })
    }
    const seats = seatValidation.seats

    // Atomic conditional lock: succeeds only if show is in the future AND none of the seats are occupied
    const lockFilter = {
      _id: showId,
      showDateTime: { $gt: new Date() },
    }
    const lockUpdate = { $set: {} }
    for (const seat of seats) {
      lockFilter[`occupiedSeats.${seat}`] = { $exists: false }
      lockUpdate.$set[`occupiedSeats.${seat}`] = userId
    }

    const showData = await showModel
      .findOneAndUpdate(lockFilter, lockUpdate, { new: true })
      .populate('movie')

    if (!showData) {
      const existingShow = await showModel.findById(showId).select('showDateTime')
      if (!existingShow) {
        return res.status(404).json({ success: false, message: 'Show not found.' })
      }
      if (new Date(existingShow.showDateTime) <= new Date()) {
        return res.status(400).json({ success: false, message: 'Cannot book seats for a past show.' })
      }
      return res.status(409).json({
        success: false,
        message: 'One or more selected seats were just booked by another user. Please pick different seats.',
      })
    }

    lockedShowId = showData._id
    lockedSeats = seats

    const { totalAmount } = calculateBookingAmount(showData.showPrice, seats.length)
    const currency = (process.env.STRIPE_CURRENCY || 'usd').toLowerCase()
    const expiresAt = getSeatHoldExpiresAt()

    createdBooking = await bookingModel.create({
      user: userId,
      show: String(showId),
      bookedSeats: seats,
      amount: totalAmount,
      currency,
      isPaid: false,
      status: 'pending',
      expiresAt,
    })

    const session = await buildStripeSession({ origin, booking: createdBooking, showData })
    createdBooking.paymentLink = session.url
    createdBooking.checkoutSessionId = session.id
    await createdBooking.save()

    // Non-fatal if Inngest dev server is offline locally; expiry is still enforced via expiresAt
    inngest
      .send({
        name: 'app/checkpayment',
        data: { bookingId: createdBooking._id.toString() },
      })
      .catch((err) => console.warn('[createBooking] Failed to enqueue checkpayment event:', err.message))

    return res.status(201).json({
      success: true,
      url: session.url,
      bookingId: createdBooking._id,
      expiresAt,
      amount: totalAmount,
    })
  } catch (err) {
    // Compensating rollback: release locked seats and mark failed booking expired
    if (lockedShowId && lockedSeats.length > 0) {
      const unsetFields = {}
      lockedSeats.forEach((seat) => {
        unsetFields[`occupiedSeats.${seat}`] = 1
      })
      await showModel.updateOne({ _id: lockedShowId }, { $unset: unsetFields }).catch(() => {})
    }
    if (createdBooking?._id) {
      await bookingModel
        .findByIdAndUpdate(createdBooking._id, { status: 'expired', cancelledAt: new Date() })
        .catch(() => {})
    }

    console.error('[createBooking]', err)
    return res.status(500).json({ success: false, message: err.message || 'Could not create booking.' })
  }
}

const createPaymentSession = async (req, res) => {
  try {
    const userId = req.userId
    const { bookingId } = req.params
    const { origin } = req.headers

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Invalid bookingId.' })
    }

    const booking = await bookingModel.findById(bookingId).populate({
      path: 'show',
      populate: { path: 'movie' },
    })

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' })
    }
    if (booking.user !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized.' })
    }
    if (booking.isPaid || booking.status === 'paid') {
      return res.status(400).json({ success: false, message: 'Booking is already paid.' })
    }
    if (booking.status === 'cancelled' || booking.status === 'refunded' || booking.status === 'expired') {
      return res.status(409).json({
        success: false,
        message: `Booking is ${booking.status}. Please select seats again.`,
      })
    }
    if (booking.expiresAt && new Date(booking.expiresAt) <= new Date()) {
      await bookingModel.findByIdAndUpdate(booking._id, { status: 'expired', cancelledAt: new Date() })
      await releaseSeatsForBooking(booking)
      await expireStripeSessionSafely(booking.checkoutSessionId)
      return res.status(409).json({
        success: false,
        message: 'Seat hold has expired. Please select seats again.',
      })
    }
    if (!booking.show || new Date(booking.show.showDateTime) <= new Date()) {
      return res.status(400).json({ success: false, message: 'Show has already started.' })
    }

    // Expire previous checkout session so two sessions cannot both be paid
    const previousSessionId = booking.checkoutSessionId
    const session = await buildStripeSession({ origin, booking, showData: booking.show })
    booking.paymentLink = session.url
    booking.checkoutSessionId = session.id
    await booking.save()

    if (previousSessionId && previousSessionId !== session.id) {
      await expireStripeSessionSafely(previousSessionId)
    }

    return res.status(200).json({ success: true, url: session.url })
  } catch (err) {
    console.error('[createPaymentSession]', err)
    return res.status(500).json({ success: false, message: err.message })
  }
}

const verifyPaymentSession = async (req, res) => {
  try {
    const userId = req.userId
    const { sessionId } = req.params

    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ success: false, message: 'A valid sessionId is required.' })
    }

    const stripeInstance = getStripeClient()
    const session = await stripeInstance.checkout.sessions.retrieve(sessionId)

    if (!session || session.payment_status !== 'paid') {
      return res.status(400).json({ success: false, message: 'Payment is not completed.' })
    }

    const bookingId = session.metadata?.bookingId
    if (!bookingId) {
      return res.status(400).json({ success: false, message: 'Missing booking metadata.' })
    }

    const existingBooking = await bookingModel.findById(bookingId)
    if (!existingBooking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' })
    }
    if (existingBooking.user !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized.' })
    }

    if (existingBooking.status === 'expired' || existingBooking.status === 'cancelled' || existingBooking.status === 'refunded') {
      return res.status(409).json({
        success: false,
        message: `Booking is already ${existingBooking.status}. If you were charged, a refund will be processed.`,
      })
    }

    const { transitioned } = await markBookingPaidAtomic({
      bookingId,
      checkoutSessionId: session.id,
    })

    if (transitioned) {
      inngest
        .send({
          name: 'app/show.booked',
          data: { bookingId: existingBooking._id.toString() },
        })
        .catch((err) => console.warn('[verifyPaymentSession] Failed to enqueue confirmation email:', err.message))
    }

    return res.status(200).json({ success: true })
  } catch (err) {
    console.error('[verifyPaymentSession]', err)
    return res.status(500).json({ success: false, message: err.message })
  }
}

const cancelBooking = async (req, res) => {
  try {
    const userId = req.userId
    const { bookingId } = req.params

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Invalid bookingId.' })
    }

    const booking = await bookingModel.findById(bookingId).populate('show')
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' })
    }
    if (booking.user !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized.' })
    }
    if (['cancelled', 'refunded', 'expired'].includes(booking.status)) {
      return res.status(400).json({ success: false, message: `Booking is already ${booking.status}.` })
    }

    // Paid bookings require cancellation before cutoff and trigger a Stripe refund
    if (booking.isPaid || booking.status === 'paid') {
      if (booking.show?.showDateTime) {
        const hoursUntilShow = (new Date(booking.show.showDateTime).getTime() - Date.now()) / (1000 * 60 * 60)
        if (hoursUntilShow < CANCELLATION_CUTOFF_HOURS) {
          return res.status(400).json({
            success: false,
            message: `Tickets can only be cancelled at least ${CANCELLATION_CUTOFF_HOURS} hours before showtime.`,
          })
        }
      }

      let refundId = null
      if (booking.checkoutSessionId) {
        const stripe = getStripeClient()
        const session = await stripe.checkout.sessions.retrieve(booking.checkoutSessionId)
        if (session?.payment_intent) {
          const refund = await stripe.refunds.create({
            payment_intent: session.payment_intent,
          })
          refundId = refund.id
        }
      }

      const updated = await bookingModel.findOneAndUpdate(
        { _id: booking._id, status: 'paid' },
        {
          $set: {
            status: refundId ? 'refunded' : 'cancelled',
            cancelledAt: new Date(),
            ...(refundId ? { refundId } : {}),
          },
        },
        { new: true }
      )

      if (updated) {
        await releaseSeatsForBooking(updated)
      }

      return res.status(200).json({
        success: true,
        message: refundId ? 'Booking cancelled and refund initiated.' : 'Booking cancelled.',
        status: updated?.status || 'cancelled',
        refundId,
      })
    }

    // Pending unpaid booking: atomically cancel, release seats, expire Stripe session
    const updated = await bookingModel.findOneAndUpdate(
      { _id: booking._id, isPaid: false, status: { $in: ['pending', undefined, null] } },
      { $set: { status: 'cancelled', cancelledAt: new Date() } },
      { new: true }
    )

    if (!updated) {
      return res.status(409).json({ success: false, message: 'Booking state changed. Please refresh.' })
    }

    await releaseSeatsForBooking(updated)
    await expireStripeSessionSafely(updated.checkoutSessionId)

    return res.status(200).json({
      success: true,
      message: 'Pending booking cancelled and seats released.',
      status: 'cancelled',
    })
  } catch (err) {
    console.error('[cancelBooking]', err)
    return res.status(500).json({ success: false, message: err.message })
  }
}

const getOccupiedSeats = async (req, res) => {
  try {
    const { showId } = req.params
    if (!showId || !mongoose.Types.ObjectId.isValid(showId)) {
      return res.status(400).json({ success: false, message: 'Invalid showId.' })
    }

    const showData = await showModel.findById(showId).select('occupiedSeats')
    if (!showData) {
      return res.status(404).json({ success: false, message: 'Show not found.' })
    }

    const occupiedSeats = Object.keys(showData.occupiedSeats || {})
    return res.json({ success: true, occupiedSeats })
  } catch (err) {
    console.error('[getOccupiedSeats]', err)
    return res.status(500).json({ success: false, message: err.message })
  }
}

module.exports = {
  createBooking,
  createPaymentSession,
  verifyPaymentSession,
  cancelBooking,
  getOccupiedSeats,
}
