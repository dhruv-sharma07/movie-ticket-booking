const mongoose = require('mongoose')

const bookingSchema = new mongoose.Schema(
  {
    user: { type: String, required: true, ref: 'user' },
    // Stored as String for compatibility with existing documents; Mongo casts on populate
    show: { type: String, required: true, ref: 'show' },
    amount: { type: Number, required: true, min: 0 },
    bookedSeats: { type: [String], required: true },
    isPaid: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['pending', 'paid', 'expired', 'cancelled', 'refunded'],
      default: 'pending',
    },
    currency: { type: String, default: 'usd' },
    paymentLink: { type: String },
    checkoutSessionId: { type: String },
    expiresAt: { type: Date },
    paidAt: { type: Date },
    cancelledAt: { type: Date },
    refundId: { type: String },
  },
  { timestamps: true }
)

bookingSchema.index({ user: 1, createdAt: -1 })
bookingSchema.index({ show: 1, status: 1 })
bookingSchema.index({ checkoutSessionId: 1 })
bookingSchema.index({ status: 1, isPaid: 1 })

const bookingmodel = mongoose.models.booking || mongoose.model('booking', bookingSchema)
module.exports = bookingmodel
