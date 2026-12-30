const express = require('express')
const router = express.Router()
const {
  getNowPlaying,
  addShow,
  deleteShow,
  getSingleShow,
  getAllShows,
  getPublicNowPlaying,
  getPublicUpcoming,
  getPublicTrailers,
  getPublicTrailerByMovie,
} = require('../controllers/show.controller')
const { protectAdmin } = require('../middlewares/auth.middlewares')

router.get('/nowplaying', protectAdmin, getNowPlaying)
router.get('/public/nowplaying', getPublicNowPlaying)
router.get('/public/upcoming', getPublicUpcoming)
router.get('/public/trailers', getPublicTrailers)
router.get('/public/trailers/:movieId', getPublicTrailerByMovie)
router.post('/add', protectAdmin, addShow)
router.delete('/:showId', protectAdmin, deleteShow)
router.get('/all', getAllShows)
router.get('/:movieId', getSingleShow)

module.exports = router
