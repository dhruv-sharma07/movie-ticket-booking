import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Clock,
  Heart,
  Star,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { showApi, userApi } from '../lib/api'
import { dummyShowsData, dummyTrailers } from '../assets/assets'
import { useAppContext } from '../context/Appcontext'
import { imageUrl } from '../lib/imageUrl'
import Loading from '../components/Loading'

const formatRuntime = (runtime) => {
  if (!runtime) return ''
  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

const parseDateKeyLocal = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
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
  const { user, openSignIn, isPreviewMode, getToken, favouriteMovies, fetchFavouriteMovies } = useAppContext()

  useEffect(() => {
    let cancelled = false
    if (isPreviewMode) {
      Promise.resolve().then(() => {
        if (cancelled) return
        const found = dummyShowsData.find((m) => String(m._id) === String(id)) || dummyShowsData[0]
        const today = new Date()
        const dateTime = {}
        for (let i = 0; i < 4; i += 1) {
          const d = new Date(today.getTime() + i * 24 * 60 * 60 * 1000)
          const key = d.toISOString().split('T')[0]
          dateTime[key] = [
            { time: `${key}T13:00:00.000Z`, showid: `demo-${found._id}-${i}-1`, showPrice: 12 },
            { time: `${key}T16:30:00.000Z`, showid: `demo-${found._id}-${i}-2`, showPrice: 14 },
            { time: `${key}T20:00:00.000Z`, showid: `demo-${found._id}-${i}-3`, showPrice: 16 },
          ]
        }
        setShow({ success: true, movie: found, dateTime })
        setRecommendations(dummyShowsData.filter((m) => String(m._id) !== String(found._id)).slice(0, 4))
        setError(null)
        setLoading(false)
      })
      return () => {
        cancelled = true
      }
    }
    showApi
      .getSingle(id)
      .then((data) => {
        if (cancelled) return
        if (data.success && data.movie) {
          setShow(data)
          setError(null)
        } else {
          setError('Movie not found or no active shows.')
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load movie details.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id, isPreviewMode])

  useEffect(() => {
    if (isPreviewMode) return undefined
    let cancelled = false
    showApi
      .getPublicNowPlaying()
      .then((data) => {
        if (!cancelled && data.success) {
          setRecommendations((data.movies || []).filter((m) => String(m._id) !== String(id)).slice(0, 4))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [id, isPreviewMode])

  const isFavorite =
    favOverride !== null
      ? favOverride
      : favouriteMovies.some((m) => String(m._id) === String(id))

  const dateKeys = show?.dateTime ? Object.keys(show.dateTime) : []
  const activeDate = selectedDate && dateKeys.includes(selectedDate) ? selectedDate : dateKeys[0] || null

  const handleTrailer = async () => {
    if (isPreviewMode) {
      const sample = dummyTrailers[0]
      if (sample?.videoUrl) {
        setTrailerUrl(sample.videoUrl.replace('watch?v=', 'embed/'))
        return
      }
    }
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
      if (!res.success) throw new Error(res.message || 'Could not update favourite.')
      setFavOverride(Boolean(res.isFavourite))
      toast.success(res.isFavourite ? 'Added to favourites' : 'Removed from favourites')
      await fetchFavouriteMovies()
      setFavOverride(null)
    } catch (err) {
      toast.error(err.message || 'Could not update favourites.')
    } finally {
      setFavPending(false)
    }
  }

  const scrollDates = (direction) => {
    dateScrollRef.current?.scrollBy({ left: direction * 220, behavior: 'smooth' })
  }

  const handleBookNow = () => {
    if (!activeDate) {
      toast.error('No show dates available for this movie.')
      return
    }
    navigate(`/movies/${id}/${activeDate}`)
    window.scrollTo(0, 0)
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0c0806] text-[#faf6f0] pt-28">
        <Loading text="Loading film..." subtitle="Fetching details and showtimes." />
      </main>
    )
  }

  if (error || !show?.movie) {
    return (
      <main className="min-h-screen bg-[#0c0806] text-[#faf6f0] flex flex-col items-center justify-center text-center px-6 py-28 gap-4">
        <h1 className="ts-h2 text-3xl">Movie not found</h1>
        <p className="text-[#b6aaa0]">{error || 'This movie has no active shows.'}</p>
        <Link to="/movies" className="btn-light mt-2">
          Browse movies
        </Link>
      </main>
    )
  }

  const movie = show.movie
  const cast = Array.isArray(movie.casts) ? movie.casts.slice(0, 8) : []
  const backdrop = imageUrl(movie.backdrop_path || movie.poster_path, 'w1280')

  return (
    <main className="bg-[#0c0806] text-[#faf6f0]">
      {/* Full-bleed atmospheric backdrop header */}
      <section className="relative pt-28 pb-16 px-5 md:px-10 overflow-hidden">
        {backdrop && (
          <img
            src={backdrop}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-30 scale-105"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,8,6,0.72) 0%, rgba(12,8,6,0.88) 60%, #0c0806 100%)',
          }}
        />

        <div className="relative max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-10 items-end">
          <div className="md:col-span-4 lg:col-span-3">
            <img
              src={imageUrl(movie.poster_path || movie.backdrop_path, 'w780') || ''}
              alt={movie.title}
              className="w-full max-w-[260px] rounded-2xl border border-white/15 shadow-[0_30px_70px_rgba(0,0,0,0.6)]"
            />
          </div>

          <div className="md:col-span-8 lg:col-span-9 flex flex-col gap-4">
            <h1 className="ts-display text-4xl md:text-6xl">{movie.title}</h1>
            <div className="flex flex-wrap items-center gap-4 text-sm text-[#d4c8be]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-white tabular-nums">
                <Star size={14} fill="#e85a1c" className="text-[#e85a1c]" />
                {Number(movie.vote_average || 0).toFixed(1)}
              </span>
              {movie.runtime > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={14} />
                  {formatRuntime(movie.runtime)}
                </span>
              )}
              {movie.release_date && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={14} />
                  {movie.release_date.split('-')[0]}
                </span>
              )}
              {movie.original_language && <span>{movie.original_language.toUpperCase()}</span>}
            </div>
            {Array.isArray(movie.genres) && movie.genres.length > 0 && (
              <p className="text-sm text-[#b6aaa0]">{movie.genres.map((g) => g.name).join(' · ')}</p>
            )}
            <p className="text-base text-[#e6ddd4] max-w-2xl leading-relaxed">{movie.overview}</p>

            <div className="flex flex-wrap items-center gap-3 pt-3">
              <a href="#choose-date" className="btn-primary">
                Select date &amp; 3D seats
                <ArrowRight size={16} />
              </a>
              <button type="button" className="btn-ghost-dark" onClick={handleTrailer} disabled={trailerLoading}>
                <CirclePlay size={16} />
                {trailerLoading ? 'Loading...' : 'Watch trailer'}
              </button>
              <button
                type="button"
                aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
                onClick={handleFavorite}
                disabled={favPending}
                className={`w-11 h-11 rounded-full border grid place-items-center transition cursor-pointer ${
                  isFavorite
                    ? 'border-[#e85a1c] bg-[#e85a1c]/20 text-[#ff9460]'
                    : 'border-white/15 bg-white/5 text-white hover:bg-white/12'
                }`}
              >
                <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Date selection strip */}
      <section id="choose-date" className="px-5 md:px-10 py-14 border-y border-white/10 bg-[#120b07]">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="w-full lg:w-auto flex-1 min-w-0">
            <h2 className="text-xl font-semibold mb-4">Choose show date</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Scroll dates left"
                onClick={() => scrollDates(-1)}
                className="w-10 h-10 rounded-full border border-white/15 grid place-items-center text-white hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <ChevronLeft size={18} />
              </button>
              <div ref={dateScrollRef} className="flex gap-2.5 overflow-x-auto no-scrollbar py-1">
                {dateKeys.length > 0 ? (
                  dateKeys.map((dateKey) => {
                    const date = parseDateKeyLocal(dateKey)
                    const dayName = date.toLocaleDateString('en-US', { weekday: 'short' })
                    const monthShort = date.toLocaleDateString('en-US', { month: 'short' })
                    const isActive = dateKey === activeDate
                    return (
                      <button
                        key={dateKey}
                        type="button"
                        onClick={() => setSelectedDate(dateKey)}
                        className={`min-w-[78px] px-4 py-3 rounded-2xl border flex flex-col items-center gap-0.5 transition cursor-pointer ${
                          isActive
                            ? 'border-[#e85a1c] bg-[#e85a1c] text-white'
                            : 'border-white/12 bg-white/5 text-[#d4c8be] hover:border-white/30'
                        }`}
                      >
                        <span className="text-[11px] uppercase opacity-80">{dayName}</span>
                        <strong className="text-lg font-bold tabular-nums">{date.getDate()}</strong>
                        <span className="text-[11px] opacity-80">{monthShort}</span>
                      </button>
                    )
                  })
                ) : (
                  <p className="text-[#b6aaa0] text-sm px-2">No upcoming showtimes scheduled yet.</p>
                )}
              </div>
              <button
                type="button"
                aria-label="Scroll dates right"
                onClick={() => scrollDates(1)}
                className="w-10 h-10 rounded-full border border-white/15 grid place-items-center text-white hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <button type="button" className="btn-light shrink-0" onClick={handleBookNow} disabled={!activeDate}>
            Open 3D seat map
            <ArrowRight size={16} />
          </button>
        </div>
      </section>

      {/* Cast */}
      {cast.length > 0 && (
        <section className="px-5 md:px-10 py-16">
          <div className="max-w-6xl mx-auto">
            <h2 className="ts-h2 text-2xl md:text-3xl mb-8">Cast</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-4">
              {cast.map((person, index) => (
                <article key={person.id || index} className="flex flex-col items-center text-center gap-2">
                  <div className="w-20 h-20 rounded-full overflow-hidden border border-white/12 bg-[#1a1410]">
                    {person.profile_path && (
                      <img
                        src={imageUrl(person.profile_path, 'w300') || ''}
                        alt={person.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <p className="text-xs font-medium text-[#e6ddd4] line-clamp-2">{person.name}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Recommendations */}
      {recommendations.length > 0 && (
        <section className="px-5 md:px-10 pb-24">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-end justify-between gap-4 mb-8">
              <h2 className="ts-h2 text-2xl md:text-3xl">More films playing</h2>
              <Link to="/movies" className="text-sm font-medium text-[#ff9460] hover:underline">
                View all
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {recommendations.map((rec) => (
                <Link
                  key={rec._id}
                  to={`/movie/${rec._id}`}
                  onClick={() => window.scrollTo(0, 0)}
                  className="film-card film-card--dark group"
                >
                  <div className="m-zoom aspect-[16/10] w-full bg-[#1a1410]">
                    <img
                      src={imageUrl(rec.backdrop_path || rec.poster_path, 'w780') || ''}
                      alt={rec.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="text-[15px] font-semibold truncate">{rec.title}</h3>
                    <p className="text-xs text-[#b6aaa0] mt-1">{rec.release_date?.split('-')[0]}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Embedded trailer modal */}
      {trailerUrl && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setTrailerUrl(null)}
        >
          <div
            className="relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close trailer"
              onClick={() => setTrailerUrl(null)}
              className="absolute top-3 right-3 z-10 p-2 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
            >
              <X size={20} />
            </button>
            <iframe
              width="100%"
              height="100%"
              src={`${trailerUrl}?autoplay=1`}
              title={`${movie.title} trailer`}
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
