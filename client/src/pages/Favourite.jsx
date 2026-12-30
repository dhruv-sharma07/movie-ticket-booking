import { ArrowRight, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAppContext } from '../context/Appcontext'
import { imageUrl } from '../lib/imageUrl'

const formatRuntime = (runtime) => {
  if (!runtime) return ''
  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

const Favourite = () => {
  const { favouriteMovies } = useAppContext()

  return (
    <main className="min-h-[80svh] bg-[var(--paper)] text-[var(--ink)] pt-32 pb-24 px-5 md:px-10">
      <section className="max-w-7xl mx-auto">
        <div className="mb-12 flex flex-col gap-3 max-w-2xl">
          <h1 className="ts-display text-4xl md:text-6xl">Saved favourites</h1>
          <p className="text-[#6e635a] text-base md:text-lg">
            Your personal watchlist synced to your Clerk account.
          </p>
        </div>

        {favouriteMovies.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {favouriteMovies.map((movie) => {
              const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : ''
              const genres = Array.isArray(movie.genres)
                ? movie.genres.slice(0, 2).map((genre) => genre.name).join(', ')
                : ''
              const rating = Number(movie.vote_average) ? Number(movie.vote_average).toFixed(1) : null
              return (
                <Link
                  key={movie._id}
                  to={`/movie/${movie._id}`}
                  onClick={() => window.scrollTo(0, 0)}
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
                        <h2 className="text-[17px] font-semibold tracking-tight line-clamp-1">{movie.title}</h2>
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
                      <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--line)] bg-white p-14 text-center flex flex-col items-center gap-4">
            <h2 className="text-2xl font-semibold">No saved films yet</h2>
            <p className="text-[#6e635a] max-w-md text-sm">
              Tap the heart icon on any movie details page to keep it in your watchlist.
            </p>
            <Link to="/movies" className="btn-dark mt-2">
              Browse movies
              <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </section>
    </main>
  )
}

export default Favourite
