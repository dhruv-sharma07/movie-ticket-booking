import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Heart,
  Star,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { useClerk } from '@clerk/react'
import toast from 'react-hot-toast'
import { showApi, userApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'
import { imageUrl } from '../lib/imageUrl'

const formatRuntime = (runtime) => {
  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60
  return `${hours}h ${minutes}m`
}

// Parse YYYY-MM-DD as local calendar date (avoids UTC midnight shifting day backwards)
const parseDateKeyLocal = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

const MovieCard = ({ movie }) => {
  const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : ''
  const genres = Array.isArray(movie.genres)
    ? movie.genres.slice(0, 2).map((genre) => genre.name).join(', ')
    : ''
  const rating = Number(movie.vote_average) ? Number(movie.vote_average).toFixed(1) : 'N/A'

  return (
    <article className="movie-card hover:-translate-y-1 transition duration-300">
      <img src={imageUrl(movie.backdrop_path || movie.poster_path) || ''} alt={movie.title} className="movie-card__image" />
      <div className="movie-card__body">
        <h3>{movie.title}</h3>
        <p>{[releaseYear, genres, movie.runtime ? formatRuntime(movie.runtime) : ''].filter(Boolean).join(' - ')}</p>
        <div className="movie-card__actions">
          <Link to={`/movie/${movie._id}`} className="primary-button primary-button--small" onClick={() => window.scrollTo(0, 0)}>
            Buy Ticket
          </Link>
          <span className="movie-card__rating">
            <Star size={16} fill="currentColor" />
            {rating}
          </span>
        </div>
      </div>
    </article>
  )
}

const MovieDetails = () => {
  const [show, setShow] = useState(null)
  const [selectedDate, setSelectedDate] = useState(null)
  const [favOverride, setFavOverride] = useState(null)
  const [favPending, setFavPending] = useState(false)
  const [recommendations, setRecommendations] = useState([])
  const [trailerUrl, setTrailerUrl] = useState(null)
  const [trailerLoading, setTrailerLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const dateScrollRef = useRef(null)

  const { id } = useParams()
  const navigate = useNavigate()
  const { openSignIn } = useClerk()
  const { user, getToken, favouriteMovies, fetchFavouriteMovies } = useAppContext()

  useEffect(() => {
    let cancelled = false
    const getShow = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await showApi.getSingle(id)
        if (!cancelled) {
          if (data.success && data.movie) {
            setShow(data)
          } else {
            setError('Movie not found or no active shows.')
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.warn('[MovieDetails] Backend unreachable.', err.message)
          setError(err.message || 'Could not load movie details. Please try again later.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    getShow()
    return () => {
      cancelled = true
    }
  }, [id])

  const isFavorite =
    favOverride !== null
      ? favOverride
      : favouriteMovies.some((m) => String(m._id) === String(id))

  useEffect(() => {
    let cancelled = false
    const fetchRecs = async () => {
      try {
        const data = await showApi.getPublicNowPlaying()
        if (!cancelled && data.success) {
          setRecommendations((data.movies || []).filter((m) => String(m._id) !== String(id)).slice(0, 4))
        }
      } catch (err) {
        console.warn('[MovieDetails] Could not fetch recommendations.', err.message)
      }
    }
    fetchRecs()
    return () => {
      cancelled = true
    }
  }, [id])

  const dateKeys = show?.dateTime ? Object.keys(show.dateTime) : []
  const activeDate = selectedDate && dateKeys.includes(selectedDate) ? selectedDate : dateKeys[0] || null

  const handleTrailer = async () => {
    setTrailerLoading(true)
    try {
      const data = await showApi.getTrailerByMovie(id)
      if (data.success && data.trailer?.embedUrl) {
        setTrailerUrl(data.trailer.embedUrl)
        return
      }
      throw new Error('No trailer available')
    } catch {
      toast('Opening movie page for trailer info.')
      window.open(`https://www.themoviedb.org/movie/${show?.movie?._id || id}`, '_blank', 'noreferrer')
    } finally {
      setTrailerLoading(false)
    }
  }

  const handleFavorite = async () => {
    if (!user) {
      toast.error('Please log in to save favourites.')
      openSignIn()
      return
    }
    if (favPending) return

    setFavPending(true)
    try {
      const token = await getToken()
      const res = await userApi.toggleFavourite(id, token)
      if (!res.success) {
        throw new Error(res.message || 'Could not update favourite.')
      }
      setFavOverride(Boolean(res.isFavourite))
      toast.success(res.isFavourite ? 'Added to favourites' : 'Removed from favourites')
      await fetchFavouriteMovies()
      setFavOverride(null)
    } catch (err) {
      console.error('[MovieDetails] Favourite toggle failed:', err.message)
      toast.error(err.message || 'Could not update favourites. Please try again.')
    } finally {
      setFavPending(false)
    }
  }

  const scrollDates = (direction) => {
    if (dateScrollRef.current) {
      dateScrollRef.current.scrollBy({ left: direction * 220, behavior: 'smooth' })
    }
  }

  const handleBookNow = () => {
    if (!activeDate) {
      toast.error('No show dates available for this movie.')
      return
    }
    navigate(`/movies/${id}/${activeDate}`)
    window.scrollTo(0, 80)
  }

  const cast = show?.movie?.casts?.slice(0, 7)

  if (loading) {
    return (
      <main className="movie-details-page">
        <div className="flex justify-center items-center min-h-[60vh]">
          <p>Loading movie details…</p>
        </div>
      </main>
    )
  }

  if (error || !show?.movie) {
    return (
      <main className="movie-details-page">
        <div className="flex justify-center items-center min-h-[60vh]">
          <div className="text-center">
            <h2 className="text-2xl font-bold mb-4">Movie not found</h2>
            <p className="mb-6">{error || "The movie you're looking for doesn't have any active shows."}</p>
            <Link to="/movies" className="primary-button">
              Browse Movies
            </Link>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="movie-details-page">
      <section className="movie-details-hero">
        <img
          src={imageUrl(show.movie.poster_path || show.movie.backdrop_path) || ''}
          alt={show.movie.title}
          className="movie-details-hero__poster"
        />
        <div className="movie-details-hero__content">
          <p className="movie-details-hero__language">{show.movie.original_language?.toUpperCase() || 'ENGLISH'}</p>
          <h1>{show.movie.title}</h1>
          <p className="movie-details-hero__rating">
            <Star size={16} fill="currentColor" />
            {Number(show.movie.vote_average || 0).toFixed(1)}
          </p>
          <p className="movie-details-hero__overview">{show.movie.overview}</p>
          <p className="movie-details-hero__meta">
            {show.movie.runtime ? formatRuntime(show.movie.runtime) : ''} &bull;{' '}
            {Array.isArray(show.movie.genres) ? show.movie.genres.map((genre) => genre.name).join(', ') : ''} &bull;{' '}
            {show.movie.release_date?.split('-')[0]}
          </p>
          <div className="movie-details-hero__actions">
            <button type="button" className="secondary-button" onClick={handleTrailer} disabled={trailerLoading}>
              <CirclePlay size={16} />
              {trailerLoading ? 'Loading...' : 'Watch Trailer'}
            </button>
            <a href="#choose-date" className="primary-button primary-button--detail">
              Buy Tickets
            </a>
            <button
              className="favorite-button"
              type="button"
              aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              onClick={handleFavorite}
              disabled={favPending}
            >
              <Heart size={22} fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </section>

      {cast && cast.length > 0 && (
        <section className="details-section favorite-cast-section">
          <h2>Cast</h2>
          <div className="cast-row">
            {cast.map((person, index) => (
              <article className="cast-card" key={person.id || index}>
                <img src={imageUrl(person.profile_path) || ''} alt={person.name} />
                <h3>{person.name}</h3>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="date-booking-panel" id="choose-date">
        <div className="date-booking-panel__dates">
          <h2>Choose Date</h2>
          <div className="date-picker">
            <button type="button" className="date-picker__arrow" aria-label="Previous dates" onClick={() => scrollDates(-1)}>
              <ChevronLeft size={28} />
            </button>
            <div ref={dateScrollRef} className="flex gap-3 overflow-x-auto no-scrollbar">
              {dateKeys.length > 0 ? (
                dateKeys.map((dateKey) => {
                  const date = parseDateKeyLocal(dateKey)
                  const dayName = date.toLocaleDateString('en-US', { weekday: 'short' })
                  const dayNumber = date.getDate()
                  const isActive = dateKey === activeDate
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      className={`date-button${isActive ? ' is-active' : ''}`}
                      onClick={() => setSelectedDate(dateKey)}
                    >
                      <span>{dayName}</span>
                      <strong>{dayNumber}</strong>
                    </button>
                  )
                })
              ) : (
                <p className="text-zinc-400 px-4 self-center">No upcoming showtimes scheduled yet.</p>
              )}
            </div>
            <button type="button" className="date-picker__arrow" aria-label="Next dates" onClick={() => scrollDates(1)}>
              <ChevronRight size={28} />
            </button>
          </div>
        </div>
        <button
          type="button"
          className="primary-button primary-button--book"
          onClick={handleBookNow}
          disabled={!activeDate}
        >
          Book Now
        </button>
      </section>

      {recommendations.length > 0 && (
        <section className="details-section recommendations-section">
          <div className="section-header">
            <h2>You May Also Like</h2>
            <Link to="/movies" onClick={() => window.scrollTo(0, 0)} className="primary-button primary-button--small">
              View All
              <ArrowRight size={15} />
            </Link>
          </div>
          <div className="movies-grid recommendations-grid">
            {recommendations.map((movie) => (
              <MovieCard key={movie._id} movie={movie} />
            ))}
          </div>
        </section>
      )}

      {trailerUrl && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setTrailerUrl(null)}
        >
          <div
            className="relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close trailer"
              onClick={() => setTrailerUrl(null)}
              className="absolute top-3 right-3 z-10 p-2 rounded-full bg-black/70 text-white hover:bg-black"
            >
              <X size={20} />
            </button>
            <iframe
              width="100%"
              height="100%"
              src={`${trailerUrl}?autoplay=1`}
              title={`${show.movie.title} trailer`}
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </main>
  )
}

export default MovieDetails
