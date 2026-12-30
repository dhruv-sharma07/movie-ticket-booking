const { clerkClient } = require('@clerk/express')
const bookingmodel = require('../models/booking.model')
const movieModel = require('../models/movies.model')

// Get bookings for the authenticated user
const getUserBookings = async (req, res) => {
  try {
    const userId = req.userId
    const bookings = await bookingmodel
      .find({ user: userId })
      .populate({
        path: 'show',
        populate: {
          path: 'movie',
        },
      })
      .sort({ createdAt: -1 })
      .lean()

    return res.status(200).json({ success: true, bookings })
  } catch (err) {
    console.error('[getUserBookings]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Toggle a favourite movie ID inside Clerk privateMetadata
const updateFavouriteMovie = async (req, res) => {
  try {
    const movieId = String(req.body?.movieId ?? '').trim()
    if (!/^\d+$/.test(movieId)) {
      return res.status(400).json({ success: false, message: 'A valid numeric movieId is required.' })
    }

    const userId = req.userId
    const user = await clerkClient.users.getUser(userId)
    const current = Array.isArray(user.privateMetadata?.favourites)
      ? user.privateMetadata.favourites.map(String)
      : []

    let isFavourite
    let updated
    if (!current.includes(movieId)) {
      updated = [...current, movieId]
      isFavourite = true
    } else {
      updated = current.filter((id) => id !== movieId)
      isFavourite = false
    }

    await clerkClient.users.updateUserMetadata(userId, {
      privateMetadata: {
        ...(user.privateMetadata || {}),
        favourites: updated,
      },
    })

    return res.json({
      success: true,
      isFavourite,
      favourites: updated,
      message: isFavourite ? 'Added to favourites.' : 'Removed from favourites.',
    })
  } catch (err) {
    console.error('[updateFavouriteMovie]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Fetch movie documents for the authenticated user's favourites
const getFavourites = async (req, res) => {
  try {
    const userId = req.userId
    const user = await clerkClient.users.getUser(userId)
    const favIds = Array.isArray(user.privateMetadata?.favourites)
      ? user.privateMetadata.favourites.map(String).filter(Boolean)
      : []

    if (favIds.length === 0) {
      return res.json({ success: true, movies: [] })
    }

    const movies = await movieModel.find({ _id: { $in: favIds } }).lean()
    return res.json({ success: true, movies })
  } catch (err) {
    console.error('[getFavourites]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

module.exports = {
  getUserBookings,
  updateFavouriteMovie,
  getFavourites,
}
