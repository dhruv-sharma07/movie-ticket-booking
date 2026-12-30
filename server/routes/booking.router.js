const express = require('express')
const { protectUser } = require('../middlewares/auth.middlewares')
const {
  createBooking,
  createPaymentSession,
  verifyPaymentSession,
  cancelBooking,
  getOccupiedSeats,
} = require('../controllers/booking.controller')

const bookingRouter = express.Router()

bookingRouter.post('/create', protectUser, createBooking)
bookingRouter.post('/pay/:bookingId', protectUser, createPaymentSession)
bookingRouter.get('/verify/:sessionId', protectUser, verifyPaymentSession)
bookingRouter.post('/cancel/:bookingId', protectUser, cancelBooking)
bookingRouter.get('/seats/:showId', getOccupiedSeats)

module.exports = bookingRouter
