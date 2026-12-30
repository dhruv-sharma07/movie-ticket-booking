const { inngest } = require('../inngest')
const connectDB = require('../config/db')
const bookingModel = require('../models/booking.model')
const {
  getStripeClient,
  markBookingPaidAtomic,
  expirePendingBookingAtomic,
} = require('../lib/bookingService')

/**
 * Stripe webhook handler
 * - Verifies signature over the raw request Buffer using STRIPE_WEBHOOK_SECRET
 * - Atomically transitions pending -> paid on checkout.session.completed
 * - Refunds automatically if payment arrives after the seat hold expired/cancelled
 * - Releases seats on checkout.session.expired
 */
const handleWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature']
  const rawBody = req.body
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!webhookSecret) {
    console.error('Missing STRIPE_WEBHOOK_SECRET env var')
    return res.status(500).send('Webhook not configured')
  }

  if (!Buffer.isBuffer(rawBody)) {
    console.error('Stripe webhook body is not a raw Buffer — ensure express.raw() runs before express.json()')
    return res.status(500).send('Webhook middleware misconfigured')
  }

  let stripe
  let event
  try {
    stripe = getStripeClient()
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret)
  } catch (err) {
    console.error('Stripe webhook signature verification failed:', err.message)
    return res.status(400).send(`Webhook Error: ${err.message}`)
  }

  try {
    await connectDB()
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object
        const bookingId = session.metadata?.bookingId
        if (!bookingId) break

        const { transitioned, booking } = await markBookingPaidAtomic({
          bookingId,
          checkoutSessionId: session.id,
        })

        if (transitioned) {
          console.log(`Booking ${bookingId} marked paid via webhook.`)
          await inngest
            .send({
              name: 'app/show.booked',
              data: { bookingId: booking._id.toString() },
            })
            .catch((err) => console.warn('[stripeWebhook] Failed to enqueue email event:', err.message))
        } else if (booking && ['expired', 'cancelled'].includes(booking.status) && session.payment_intent) {
          // Edge case: payment completed right after seat hold expired -> auto-refund
          console.warn(`Booking ${bookingId} is already ${booking.status}; issuing automatic refund.`)
          try {
            const refund = await stripe.refunds.create({
              payment_intent: session.payment_intent,
            })
            await bookingModel.findByIdAndUpdate(bookingId, {
              $set: { status: 'refunded', refundId: refund.id },
            })
          } catch (refundErr) {
            console.error(`Failed to auto-refund expired booking ${bookingId}:`, refundErr.message)
          }
        }
        break
      }

      case 'checkout.session.expired': {
        const session = event.data.object
        const bookingId = session.metadata?.bookingId
        if (bookingId) {
          const expired = await expirePendingBookingAtomic(bookingId)
          if (expired) {
            console.log(`Booking ${bookingId} expired and seats released via Stripe webhook.`)
          }
        }
        break
      }

      default:
        console.log(`Unhandled Stripe event type: ${event.type}`)
    }

    return res.status(200).json({ received: true })
  } catch (err) {
    console.error('Error processing webhook event:', err)
    return res.status(500).send('Server error')
  }
}

module.exports = {
  handleWebhook,
}
