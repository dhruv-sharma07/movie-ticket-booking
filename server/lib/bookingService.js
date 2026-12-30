const Stripe = require('stripe')
const bookingModel = require('../models/booking.model')
const showModel = require('../models/show.model')

const getStripeClient = () => {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is not configured.')
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY)
}

/**
 * Releases seats from a show document only if no other active (pending/paid)
 * booking currently claims them.
 */
const releaseSeatsForBooking = async (booking) => {
  if (!booking || !Array.isArray(booking.bookedSeats) || booking.bookedSeats.length === 0) {
    return
  }

  const unsetFields = {}
  for (const seat of booking.bookedSeats) {
    const claimedByOther = await bookingModel.exists({
      _id: { $ne: booking._id },
      show: String(booking.show),
      bookedSeats: seat,
      status: { $in: ['pending', 'paid'] },
    })
    if (!claimedByOther) {
      unsetFields[`occupiedSeats.${seat}`] = 1
    }
  }

  if (Object.keys(unsetFields).length > 0) {
    await showModel.updateOne({ _id: booking.show }, { $unset: unsetFields })
  }
}

/**
 * Best-effort expiry of an open Stripe Checkout session so users cannot pay
 * after a 10-minute seat hold has already expired or been cancelled.
 */
const expireStripeSessionSafely = async (checkoutSessionId) => {
  if (!checkoutSessionId || !process.env.STRIPE_SECRET_KEY) return
  try {
    const stripe = getStripeClient()
    const session = await stripe.checkout.sessions.retrieve(checkoutSessionId)
    if (session && session.status === 'open') {
      await stripe.checkout.sessions.expire(checkoutSessionId)
    }
  } catch (err) {
    console.warn(`[expireStripeSessionSafely] Could not expire ${checkoutSessionId}:`, err.message)
  }
}

/**
 * Atomically marks a pending booking as paid. Only the first caller flips
 * isPaid false -> true, preventing duplicate confirmation emails across
 * webhook + redirect verification races.
 */
const markBookingPaidAtomic = async ({ bookingId, checkoutSessionId }) => {
  const update = {
    isPaid: true,
    status: 'paid',
    paidAt: new Date(),
  }
  if (checkoutSessionId) {
    update.checkoutSessionId = checkoutSessionId
  }

  const updatedBooking = await bookingModel.findOneAndUpdate(
    {
      _id: bookingId,
      isPaid: false,
      status: { $in: ['pending', undefined, null] },
    },
    { $set: update },
    { new: true }
  )

  if (updatedBooking) {
    return { transitioned: true, booking: updatedBooking }
  }

  const existing = await bookingModel.findById(bookingId)
  return { transitioned: false, booking: existing }
}

/**
 * Atomically transitions an unpaid pending booking to 'expired',
 * releases its seats safely, and expires its Stripe Checkout session.
 */
const expirePendingBookingAtomic = async (bookingId) => {
  const expiredBooking = await bookingModel.findOneAndUpdate(
    {
      _id: bookingId,
      isPaid: false,
      status: { $in: ['pending', undefined, null] },
    },
    { $set: { status: 'expired', cancelledAt: new Date() } },
    { new: true }
  )

  if (!expiredBooking) {
    return null
  }

  await releaseSeatsForBooking(expiredBooking)
  await expireStripeSessionSafely(expiredBooking.checkoutSessionId)
  return expiredBooking
}

module.exports = {
  getStripeClient,
  releaseSeatsForBooking,
  expireStripeSessionSafely,
  markBookingPaidAtomic,
  expirePendingBookingAtomic,
}
