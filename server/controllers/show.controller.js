const mongoose = require('mongoose')
const { inngest } = require('../inngest')
const tmdb = require('../lib/tmdb')
const movieModel = require('../models/movies.model')
const showModel = require('../models/show.model')
const bookingModel = require('../models/booking.model')
const { validateShowInput } = require('../lib/validation')
const { expireStripeSessionSafely } = require('../lib/bookingService')

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500'

// Lightweight in-memory trailer cache (10 min) to avoid hammering TMDB
let trailerCache = { data: null, expiresAt: 0 }

const mapTmdbMovieSummary = (movie, genreMap) => ({
  _id: String(movie.id),
  title: movie.title,
  overview: movie.overview || '',
  poster_path: movie.poster_path ? `${TMDB_IMAGE_BASE}${movie.poster_path}` : null,
  backdrop_path: movie.backdrop_path ? `${TMDB_IMAGE_BASE}${movie.backdrop_path}` : null,
  genres: (movie.genre_ids || []).map((gid) => ({ id: gid, name: genreMap[gid] || 'Unknown' })),
  release_date: movie.release_date || '',
  original_language: movie.original_language || 'en',
  vote_average: movie.vote_average ?? 0,
  vote_count: movie.vote_count ?? 0,
})

const fetchGenreMap = async () => {
  const genreRes = await tmdb.get('/genre/movie/list')
  const genreMap = {}
  ;(genreRes.data.genres || []).forEach((g) => {
    genreMap[g.id] = g.name
  })
  return genreMap
}

// Fetch TMDB movie list endpoint, upsert summaries into MongoDB, return movies
const fetchAndUpsertTmdbList = async (endpoint) => {
  const [listRes, genreMap] = await Promise.all([tmdb.get(endpoint), fetchGenreMap()])
  const movies = (listRes.data.results || []).map((m) => mapTmdbMovieSummary(m, genreMap))

  if (movies.length > 0) {
    const ops = movies.map((m) => ({
      updateOne: {
        filter: { _id: m._id },
        update: { $setOnInsert: m },
        upsert: true,
      },
    }))
    movieModel.bulkWrite(ops).catch((err) => {
      console.error(`[fetchAndUpsertTmdbList:${endpoint}] bulkWrite failed:`, err.message)
    })
  }

  return movies
}

const getNowPlayingSafe = async () => {
  try {
    return await fetchAndUpsertTmdbList('/movie/now_playing')
  } catch (tmdbErr) {
    console.warn('[getNowPlayingSafe] TMDB unreachable, serving DB cache:', tmdbErr.code || tmdbErr.message)
    return movieModel.find({}).sort({ release_date: -1 }).limit(20).lean()
  }
}

const getUpcomingSafe = async () => {
  try {
    return await fetchAndUpsertTmdbList('/movie/upcoming')
  } catch (tmdbErr) {
    console.warn('[getUpcomingSafe] TMDB unreachable, serving DB cache:', tmdbErr.code || tmdbErr.message)
    return movieModel.find({}).sort({ release_date: -1 }).limit(20).lean()
  }
}

// Admin: get now playing movies from TMDB
const getNowPlaying = async (req, res) => {
  try {
    const movies = await getNowPlayingSafe()
    return res.json({ success: true, movies })
  } catch (err) {
    console.error('[getNowPlaying]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Admin: add one or more showtimes for a TMDB movie
const addShow = async (req, res) => {
  const validation = validateShowInput(req.body || {})
  if (!validation.valid) {
    return res.status(400).json({ success: false, message: validation.message })
  }

  const { movieId, showsInput: _raw, showPrice, showDates } = { ...req.body, ...validation }

  try {
    const [movieDetailsResponse, movieCreditResponse] = await Promise.all([
      tmdb.get(`/movie/${movieId}`),
      tmdb.get(`/movie/${movieId}/credits`),
    ])

    const movieApiData = movieDetailsResponse.data
    const movieCreditApiData = movieCreditResponse.data

    const movieData = {
      title: movieApiData.title,
      overview: movieApiData.overview || 'No overview available.',
      poster_path: movieApiData.poster_path ? `${TMDB_IMAGE_BASE}${movieApiData.poster_path}` : null,
      backdrop_path: movieApiData.backdrop_path ? `${TMDB_IMAGE_BASE}${movieApiData.backdrop_path}` : null,
      genres: movieApiData.genres || [],
      casts: (movieCreditApiData.cast || []).map((c) => ({
        ...c,
        profile_path: c.profile_path ? `${TMDB_IMAGE_BASE}${c.profile_path}` : null,
      })),
      release_date: movieApiData.release_date || '',
      original_language: movieApiData.original_language || 'en',
      tagline: movieApiData.tagline || '',
      vote_average: movieApiData.vote_average ?? 0,
      vote_count: movieApiData.vote_count ?? 0,
      runtime: movieApiData.runtime || 0,
    }

    await movieModel.findOneAndUpdate(
      { _id: movieId },
      { $set: movieData },
      { upsert: true, new: true }
    )

    // Skip exact duplicate showtimes for the same movie
    const existing = await showModel
      .find({
        movie: movieId,
        showDateTime: { $in: showDates },
      })
      .select('showDateTime')
      .lean()

    const existingTimes = new Set(existing.map((s) => new Date(s.showDateTime).toISOString()))
    const showsToCreate = showDates
      .filter((dt) => !existingTimes.has(dt.toISOString()))
      .map((dt) => ({
        movie: movieId,
        showDateTime: dt,
        showPrice,
        occupiedSeats: {},
      }))

    if (showsToCreate.length === 0) {
      return res.status(409).json({
        success: false,
        message: 'All selected showtimes already exist for this movie.',
      })
    }

    await showModel.insertMany(showsToCreate)

    inngest
      .send({
        name: 'app/show.added',
        data: { movieTitle: movieData.title, movieId },
      })
      .catch((err) => console.warn('[addShow] Failed to enqueue notification event:', err.message))

    return res.status(201).json({
      success: true,
      message: `${showsToCreate.length} show(s) added successfully.`,
      createdCount: showsToCreate.length,
      skippedDuplicates: showDates.length - showsToCreate.length,
    })
  } catch (err) {
    if (err.response?.status === 404) {
      return res.status(404).json({ success: false, message: 'Movie not found on TMDB.' })
    }
    console.error('[addShow]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Admin: delete a show if it has no paid bookings
const deleteShow = async (req, res) => {
  try {
    const { showId } = req.params
    if (!showId || !mongoose.Types.ObjectId.isValid(showId)) {
      return res.status(400).json({ success: false, message: 'Invalid showId.' })
    }

    const show = await showModel.findById(showId)
    if (!show) {
      return res.status(404).json({ success: false, message: 'Show not found.' })
    }

    const paidCount = await bookingModel.countDocuments({
      show: String(showId),
      status: 'paid',
    })
    if (paidCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete show with ${paidCount} paid booking(s). Refund or cancel bookings first.`,
      })
    }

    // Expire any remaining pending bookings and their Stripe sessions
    const pendingBookings = await bookingModel.find({
      show: String(showId),
      isPaid: false,
      status: { $in: ['pending', undefined, null] },
    })

    for (const b of pendingBookings) {
      await bookingModel.findByIdAndUpdate(b._id, {
        $set: { status: 'cancelled', cancelledAt: new Date() },
      })
      await expireStripeSessionSafely(b.checkoutSessionId)
    }

    await showModel.findByIdAndDelete(showId)
    return res.json({ success: true, message: 'Show deleted successfully.' })
  } catch (err) {
    console.error('[deleteShow]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Public: unique movies that have at least one upcoming show
const getAllShows = async (req, res) => {
  try {
    const now = new Date()
    const futureShows = await showModel
      .find({ showDateTime: { $gte: now } })
      .populate('movie')
      .sort({ showDateTime: 1 })

    // Explicit Map deduplication by movie _id (safer than Set object reference equality)
    const uniqueMovies = new Map()
    for (const show of futureShows) {
      if (show.movie && show.movie._id && !uniqueMovies.has(String(show.movie._id))) {
        uniqueMovies.set(String(show.movie._id), show.movie)
      }
    }

    return res.json({ success: true, shows: Array.from(uniqueMovies.values()) })
  } catch (err) {
    console.error('[getAllShows]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Public: single movie details + upcoming showtimes grouped by ISO date
const getSingleShow = async (req, res) => {
  try {
    const movieId = String(req.params.movieId ?? '').trim()
    if (!/^\d+$/.test(movieId)) {
      return res.status(400).json({ success: false, message: 'Invalid movieId.' })
    }

    let movie = await movieModel.findById(movieId)
    if (!movie || !Array.isArray(movie.casts) || movie.casts.length === 0) {
      try {
        const [{ data: movieApiData }, { data: creditData }] = await Promise.all([
          tmdb.get(`/movie/${movieId}`),
          tmdb.get(`/movie/${movieId}/credits`),
        ])
        movie = await movieModel.findOneAndUpdate(
          { _id: movieId },
          {
            $set: {
              title: movieApiData.title,
              overview: movieApiData.overview || 'No overview available.',
              poster_path: movieApiData.poster_path ? `${TMDB_IMAGE_BASE}${movieApiData.poster_path}` : null,
              backdrop_path: movieApiData.backdrop_path ? `${TMDB_IMAGE_BASE}${movieApiData.backdrop_path}` : null,
              genres: movieApiData.genres || [],
              casts: (creditData.cast || []).map((c) => ({
                ...c,
                profile_path: c.profile_path ? `${TMDB_IMAGE_BASE}${c.profile_path}` : null,
              })),
              release_date: movieApiData.release_date || '',
              original_language: movieApiData.original_language || 'en',
              tagline: movieApiData.tagline || '',
              vote_average: movieApiData.vote_average ?? 0,
              vote_count: movieApiData.vote_count ?? 0,
              runtime: movieApiData.runtime || 0,
            },
          },
          { upsert: true, new: true }
        )
      } catch (tmdbErr) {
        if (!movie) {
          if (tmdbErr.response?.status === 404) {
            return res.status(404).json({ success: false, message: 'Movie not found.' })
          }
          console.warn('[getSingleShow] TMDB fetch failed for', movieId, tmdbErr.code || tmdbErr.message)
        }
      }
    }

    if (!movie) {
      return res.status(404).json({ success: false, message: 'Movie not found.' })
    }

    // Only return future/upcoming shows (never fall back to expired past shows)
    const shows = await showModel
      .find({
        movie: movieId,
        showDateTime: { $gte: new Date() },
      })
      .sort({ showDateTime: 1 })

    const dateTime = {}
    shows.forEach((show) => {
      const dateObj = show.showDateTime instanceof Date ? show.showDateTime : new Date(show.showDateTime)
      if (Number.isNaN(dateObj.getTime())) return

      const date = dateObj.toISOString().split('T')[0]
      if (!dateTime[date]) {
        dateTime[date] = []
      }
      dateTime[date].push({
        time: dateObj.toISOString(),
        showid: show._id,
        showPrice: show.showPrice,
      })
    })

    return res.json({ success: true, dateTime, movie })
  } catch (err) {
    console.error('[getSingleShow]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Public: now playing movies from TMDB
const getPublicNowPlaying = async (req, res) => {
  try {
    const movies = await getNowPlayingSafe()
    return res.json({ success: true, movies })
  } catch (err) {
    console.error('[getPublicNowPlaying]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Public: upcoming releases from TMDB (/movie/upcoming)
const getPublicUpcoming = async (req, res) => {
  try {
    const movies = await getUpcomingSafe()
    return res.json({ success: true, movies })
  } catch (err) {
    console.error('[getPublicUpcoming]', err.message)
    return res.status(500).json({ success: false, message: err.message })
  }
}

// Public: YouTube trailers for top now-playing movies (10-min cache)
const getPublicTrailers = async (req, res) => {
  try {
    if (trailerCache.data && trailerCache.expiresAt > Date.now()) {
      return res.json({ success: true, trailers: trailerCache.data })
    }

    const { data } = await tmdb.get('/movie/now_playing')
    const topMovies = (data.results || []).slice(0, 6)

    const trailerResults = await Promise.allSettled(
      topMovies.map(async (movie) => {
        const { data: videoData } = await tmdb.get(`/movie/${movie.id}/videos`)
        const videos = videoData.results || []
        const trailer =
          videos.find((v) => v.type === 'Trailer' && v.site === 'YouTube') ||
          videos.find((v) => v.site === 'YouTube')

        return trailer
          ? {
              image: `https://img.youtube.com/vi/${trailer.key}/maxresdefault.jpg`,
              videoUrl: `https://www.youtube.com/watch?v=${trailer.key}`,
              embedUrl: `https://www.youtube.com/embed/${trailer.key}`,
              title: movie.title,
            }
          : null
      })
    )

    const trailers = trailerResults
      .filter((r) => r.status === 'fulfilled' && r.value)
      .map((r) => r.value)

    if (trailers.length > 0) {
      trailerCache = { data: trailers, expiresAt: Date.now() + 10 * 60 * 1000 }
    }

    return res.json({ success: true, trailers })
  } catch (err) {
    console.error('[getPublicTrailers]', err.message)
    return res.json({ success: true, trailers: [] })
  }
}

// Public: YouTube trailer for a specific movie
const getPublicTrailerByMovie = async (req, res) => {
  try {
    const movieId = String(req.params.movieId ?? '').trim()
    if (!/^\d+$/.test(movieId)) {
      return res.status(400).json({ success: false, message: 'Invalid movieId.' })
    }

    const { data: videoData } = await tmdb.get(`/movie/${movieId}/videos`)
    const videos = videoData.results || []
    const trailer =
      videos.find((v) => v.type === 'Trailer' && v.site === 'YouTube') ||
      videos.find((v) => v.site === 'YouTube')

    if (!trailer) {
      return res.status(404).json({ success: false, message: 'No trailer found for this movie.' })
    }

    return res.json({
      success: true,
      trailer: {
        key: trailer.key,
        name: trailer.name,
        videoUrl: `https://www.youtube.com/watch?v=${trailer.key}`,
        embedUrl: `https://www.youtube.com/embed/${trailer.key}`,
      },
    })
  } catch (err) {
    console.error('[getPublicTrailerByMovie]', err.message)
    return res.status(500).json({ success: false, message: 'Could not fetch trailer.' })
  }
}

module.exports = {
  getNowPlaying,
  addShow,
  deleteShow,
  getAllShows,
  getSingleShow,
  getPublicNowPlaying,
  getPublicUpcoming,
  getPublicTrailers,
  getPublicTrailerByMovie,
}
