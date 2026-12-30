import { ArrowRight, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { showApi } from '../lib/api'
import { dummyShowsData } from '../assets/assets'
import { useAppContext } from '../context/Appcontext'
import { imageUrl } from '../lib/imageUrl'
import Loading from '../components/Loading'

const Releases = () => {
  const { isPreviewMode } = useAppContext()
  const [upcomingReleases, setUpcomingReleases] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    if (isPreviewMode) {
      Promise.resolve().then(() => {
        if (cancelled) return
        setUpcomingReleases(dummyShowsData.slice().reverse())
        setLoading(false)
      })
      return () => {
        cancelled = true
      }
    }
    showApi
      .getPublicUpcoming()
      .then((data) => {
        if (!cancelled && data.success) {
          const sorted = [...(data.movies || [])].sort(
            (a, b) => new Date(b.release_date || 0) - new Date(a.release_date || 0)
          )
          setUpcomingReleases(sorted)
        }
      })
      .catch((err) => console.warn('[Releases] Could not fetch upcoming releases.', err.message))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isPreviewMode])

  return (
    <main className="min-h-[80svh] bg-[var(--paper)] text-[var(--ink)] pt-32 pb-24 px-5 md:px-10">
      <section className="max-w-7xl mx-auto">
        <div className="mb-12 flex flex-col gap-3 max-w-2xl">
          <h1 className="ts-display text-4xl md:text-6xl">Upcoming releases</h1>
          <p className="text-[#6e635a] text-base md:text-lg">
            Upcoming theatrical films sourced live from TMDB.
          </p>
        </div>

        {loading ? (
          <Loading text="Loading upcoming releases..." subtitle="Checking the release calendar." />
        ) : upcomingReleases.length === 0 ? (
          <div className="rounded-2xl border border-[var(--line)] bg-white p-14 text-center text-[#6e635a]">
            No upcoming releases available at the moment.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {upcomingReleases.map((movie) => {
              const rating = Number(movie.vote_average) ? Number(movie.vote_average).toFixed(1) : null
              return (
                <Link
                  key={movie._id}
                  to={`/movie/${movie._id}`}
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="film-card group"
                >
                  <div className="m-zoom aspect-[2/3] w-full bg-[#1a1410]">
                    <img
                      src={imageUrl(movie.poster_path || movie.backdrop_path, 'w780') || ''}
                      alt={movie.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex flex-col gap-1.5 flex-1 justify-between">
                    <div>
                      <h2 className="text-[15px] font-semibold tracking-tight line-clamp-1">{movie.title}</h2>
                      <p className="text-xs text-[#6e635a] mt-0.5 tabular-nums">
                        {movie.release_date || 'Date TBA'}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2">
                      {rating ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums">
                          <Star size={11} fill="#e85a1c" className="text-[#e85a1c]" />
                          {rating}
                        </span>
                      ) : (
                        <span />
                      )}
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#e85a1c]">
                        Details
                        <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}

export default Releases
