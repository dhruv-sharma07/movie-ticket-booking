import { ArrowRight, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAppContext } from '../context/Appcontext'
import { useEffect, useState } from 'react'
import { showApi } from '../lib/api'
import { imageUrl } from '../lib/imageUrl'
import Loading from '../components/Loading'

const formatRuntime = (runtime) => {
  if (!runtime) return ''
  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

const MovieCard = ({ movie }) => {
  const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : ''
  const genres = Array.isArray(movie.genres)
    ? movie.genres.slice(0, 2).map((genre) => genre.name).join(', ')
    : ''
  const rating = Number(movie.vote_average) ? Number(movie.vote_average).toFixed(1) : null

  return (
    <Link
      to={`/movie/${movie._id}`}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="film-card group"
    >
      <div className="m-zoom aspect-[16/10] w-full bg-[#1a1410]">
        <img
          src={imageUrl(movie.backdrop_path || movie.poster_path, 'w780') || ''}
          alt={movie.title}
          loading="lazy"
          className="w-full h-full object-cover"
        />
      </div>
      <div className="p-5 flex flex-col gap-2 flex-1 justify-between">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[17px] font-semibold tracking-tight text-[#14100d] leading-snug line-clamp-1">
              {movie.title}
            </h2>
            {rating && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums shrink-0 mt-1">
                <Star size={12} fill="#e85a1c" className="text-[#e85a1c]" />
                {rating}
              </span>
            )}
          </div>
          <p className="text-sm text-[#6e635a] mt-1">
            {[releaseYear, genres, formatRuntime(movie.runtime)].filter(Boolean).join(' · ')}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-medium text-[#e85a1c] pt-2">
          Book seats
          <ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  )
}

const Movies = () => {
  const { shows } = useAppContext()
  const [nowPlaying, setNowPlaying] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    showApi
      .getPublicNowPlaying()
      .then((data) => {
        if (!cancelled && data.success) setNowPlaying(data.movies || [])
      })
      .catch((err) => console.warn('[Movies] Could not fetch now playing.', err.message))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const movieList = shows.length > 0 ? shows : nowPlaying

  return (
    <main className="min-h-[80svh] bg-[var(--paper)] text-[var(--ink)] pt-32 pb-24 px-5 md:px-10">
      <section className="max-w-7xl mx-auto">
        <div className="mb-12 flex flex-col gap-3 max-w-2xl">
          <h1 className="ts-display text-4xl md:text-6xl">All movies</h1>
          <p className="text-[#6e635a] text-base md:text-lg">
            {shows.length > 0
              ? 'Active screenings available to book right now.'
              : 'Currently playing films synced live from TMDB.'}
          </p>
        </div>

        {loading && movieList.length === 0 ? (
          <Loading text="Loading movies..." subtitle="Fetching active showtimes." />
        ) : movieList.length === 0 ? (
          <div className="rounded-2xl border border-[var(--line)] bg-white p-14 text-center">
            <h2 className="text-xl font-semibold">No movies available</h2>
            <p className="text-[#6e635a] mt-2 text-sm">Check back later for new showtimes.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {movieList.map((movie) => (
              <MovieCard key={movie._id} movie={movie} />
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

export default Movies
