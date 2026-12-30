import { ArrowRight, CalendarDays, Clock, Play, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { useAppContext } from '../context/Appcontext'
import { showApi } from '../lib/api'
import { imageUrl } from '../lib/imageUrl'
import Loading from '../components/Loading'

const formatRuntime = (runtime) => {
  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60
  return `${hours}h ${minutes}m`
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

const Home = () => {
  const [trailers, setTrailers] = useState([])
  const [currentTrailer, setCurrentTrailer] = useState(null)
  const [trailersLoading, setTrailersLoading] = useState(true)
  const [nowPlaying, setNowPlaying] = useState([])
  const { shows } = useAppContext()

  useEffect(() => {
    let cancelled = false
    const fetchTrailers = async () => {
      try {
        const data = await showApi.getPublicTrailers()
        if (!cancelled && data.success && data.trailers?.length > 0) {
          setTrailers(data.trailers)
          setCurrentTrailer(data.trailers[0])
        }
      } catch (err) {
        console.warn('[Home] Could not fetch trailers.', err.message)
      } finally {
        if (!cancelled) setTrailersLoading(false)
      }
    }
    fetchTrailers()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const fetchNowPlaying = async () => {
      try {
        const data = await showApi.getPublicNowPlaying()
        if (!cancelled && data.success) {
          setNowPlaying(data.movies || [])
        }
      } catch (err) {
        console.warn('[Home] Could not fetch now playing.', err.message)
      }
    }
    fetchNowPlaying()
    return () => {
      cancelled = true
    }
  }, [])

  const movieList = shows.length > 0 ? shows : nowPlaying
  const heroMovie = movieList[0] || null

  const featuredYear = heroMovie?.release_date ? new Date(heroMovie.release_date).getFullYear() : null
  const featuredGenres = Array.isArray(heroMovie?.genres)
    ? heroMovie.genres.slice(0, 3).map((g) => g.name).join(' | ')
    : ''
  const featuredDuration = heroMovie?.runtime ? formatRuntime(heroMovie.runtime) : null

  return (
    <main className="home-page">
      <section className="hero-section">
        <div className="hero-section__content">
          <h1>{heroMovie ? heroMovie.title : 'Discover Your Next Movie Night'}</h1>
          <div className="hero-section__meta">
            {featuredGenres && <span>{featuredGenres}</span>}
            {featuredYear && (
              <span>
                <CalendarDays size={16} />
                {featuredYear}
              </span>
            )}
            {featuredDuration && (
              <span>
                <Clock size={16} />
                {featuredDuration}
              </span>
            )}
          </div>
          <p>
            {heroMovie?.overview ||
              'Browse now-playing blockbusters, watch trailers, choose your preferred seats, and book tickets securely in seconds.'}
          </p>
          <Link
            to={heroMovie ? `/movie/${heroMovie._id}` : '/movies'}
            className="primary-button"
            onClick={() => window.scrollTo(0, 0)}
          >
            {heroMovie ? 'Book Tickets' : 'Explore Movies'}
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <section className="content-section now-showing">
        <div className="section-header">
          <h2>Now Showing</h2>
          <Link to="/movies" onClick={() => window.scrollTo(0, 0)}>
            View All
            <ArrowRight size={15} className="group-hover:translate-x-0.5 transition w-4.5 h-4.5" />
          </Link>
        </div>

        {movieList.length > 0 ? (
          <div className="movies-grid">
            {movieList.slice(0, 4).map((movie) => (
              <MovieCard key={movie._id} movie={movie} />
            ))}
          </div>
        ) : (
          <p className="admin-form__hint" style={{ textAlign: 'center', padding: '40px 0' }}>
            No active showtimes. Add shows from the admin panel.
          </p>
        )}

        <div className="show-more-wrap">
          <Link to="/movies" className="primary-button primary-button--wide" onClick={() => window.scrollTo(0, 0)}>
            Show more
          </Link>
        </div>
      </section>

      <section className="content-section trailers-section">
        <h2>Trailers</h2>
        {trailersLoading ? (
          <Loading text="🎬 Loading Trailers..." subtitle="Fetching the latest trailers for you." />
        ) : trailers.length > 0 && currentTrailer ? (
          <>
            <div className="w-full max-w-5xl mx-auto mt-6 aspect-video rounded-2xl overflow-hidden">
              <iframe
                width="100%"
                height="100%"
                src={currentTrailer.embedUrl || currentTrailer.videoUrl.replace('watch?v=', 'embed/')}
                title={currentTrailer.title || 'YouTube video player'}
                frameBorder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="rounded-2xl"
              />
            </div>

            <div className="trailer-thumbs">
              {trailers.slice(0, 4).map((trailer, index) => (
                <a
                  key={trailer.videoUrl}
                  href={trailer.videoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="trailer-thumb relative group-hover:not-hover:opacity-50 hover:-translate-y-1 duration-300 transition max-md:h-60 md:max-h-60"
                  aria-label={`Play trailer ${index + 1}: ${trailer.title || ''}`}
                  onClick={(e) => {
                    e.preventDefault()
                    setCurrentTrailer(trailer)
                  }}
                >
                  <img src={trailer.image} alt={trailer.title || ''} />
                  <span>
                    <Play size={15} fill="currentColor" />
                  </span>
                </a>
              ))}
            </div>
          </>
        ) : (
          <p className="admin-form__hint" style={{ textAlign: 'center', padding: '40px 0' }}>
            No trailers available right now.
          </p>
        )}
      </section>
    </main>
  )
}

export default Home
