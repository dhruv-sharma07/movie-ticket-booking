const express = require('express')
const { protectUser } = require('../middlewares/auth.middlewares')
const {
  getUserBookings,
  updateFavouriteMovie,
  getFavourites,
} = require('../controllers/user.controller')

const userRouter = express.Router()

userRouter.get('/bookings', protectUser, getUserBookings)
userRouter.post('/update-favourite', protectUser, updateFavouriteMovie)
userRouter.get('/favourites', protectUser, getFavourites)

module.exports = userRouter
