const bookingModel = require('../models/booking.model')
const showModel = require('../models/show.model')
const userModel = require('../models/user.model')

// Check if current user is admin (guarded by protectAdmin)
const isAdmin = async (req, res) => {
  return res.json({ success: true, isAdmin: true })
}

// Get admin dashboard summary KPIs and active upcoming shows
const getDashboardData = async (req, res) => {
  try {
    const now = new Date()
    const [paidBookings, activeShowsRaw, totalUser] = await Promise.all([
      bookingModel.find({ isPaid: true, status: { $nin: ['refunded', 'cancelled'] } }).lean(),
      showModel.find({ showDateTime: { $gte: now } }).populate('movie').sort({ showDateTime: 1 }).lean(),
      userModel.countDocuments(),
    ])

    const activeShows = activeShowsRaw.filter((show) => show.movie)
    const activeMoviesCount = new Set(activeShows.map((show) => String(show.movie._id))).size
    const totalRevenue = Math.round(paidBookings.reduce((acc, b) => acc + (Number(b.amount) || 0), 0) * 100) / 100

    return res.json({
      success: true,
      dashboardData: {
        totalBookings: paidBookings.length,
        totalRevenue,
        activeShows,
        activeShowsCount: activeShows.length,
        activeMoviesCount,
        totalUser,
      },
    })
  } catch (err) {
    console.error('[getDashboardData]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Get all upcoming shows with accurate PAID bookings & earnings (not inflated by unpaid holds)
const getAllShows = async (req, res) => {
  try {
    const now = new Date()
    const activeShowsRaw = await showModel
      .find({ showDateTime: { $gte: now } })
      .populate('movie')
      .sort({ showDateTime: 1 })
      .lean()

    const activeShows = activeShowsRaw.filter((show) => show.movie)
    const showIds = activeShows.map((s) => String(s._id))

    const stats =
      showIds.length > 0
        ? await bookingModel.aggregate([
            {
              $match: {
                show: { $in: showIds },
                isPaid: true,
                status: { $nin: ['refunded', 'cancelled'] },
              },
            },
            {
              $group: {
                _id: '$show',
                paidRevenue: { $sum: '$amount' },
                paidSeats: { $sum: { $size: { $ifNull: ['$bookedSeats', []] } } },
                paidBookings: { $sum: 1 },
              },
            },
          ])
        : []

    const statsByShow = new Map(stats.map((s) => [String(s._id), s]))

    const shows = activeShows.map((show) => {
      const s = statsByShow.get(String(show._id))
      const occupiedCount = Object.keys(show.occupiedSeats || {}).length
      const paidSeats = s?.paidSeats || 0
      return {
        ...show,
        paidBookingsCount: s?.paidBookings || 0,
        paidSeatsCount: paidSeats,
        heldSeatsCount: Math.max(0, occupiedCount - paidSeats),
        paidEarnings: Math.round((s?.paidRevenue || 0) * 100) / 100,
      }
    })

    return res.json({ success: true, shows })
  } catch (err) {
    console.error('[admin getAllShows]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Get bookings for admin view (supports optional ?status=paid|pending|expired|cancelled|refunded|all)
const getAllBookings = async (req, res) => {
  try {
    const allowedStatuses = ['pending', 'paid', 'expired', 'cancelled', 'refunded']
    const statusParam = String(req.query.status || 'all').toLowerCase()
    const filter = allowedStatuses.includes(statusParam) ? { status: statusParam } : {}

    const bookings = await bookingModel
      .find(filter)
      .populate('user')
      .populate({
        path: 'show',
        populate: {
          path: 'movie',
        },
      })
      .sort({ createdAt: -1 })
      .lean()

    return res.json({ success: true, bookings })
  } catch (err) {
    console.error('[admin getAllBookings]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

module.exports = {
  isAdmin,
  getDashboardData,
  getAllShows,
  getAllBookings,
}
