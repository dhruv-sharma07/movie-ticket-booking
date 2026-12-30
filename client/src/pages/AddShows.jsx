import { useState, useEffect, useCallback } from 'react'
import { Check, Loader2, Plus, Star, X } from 'lucide-react'
import AdminShell from '../components/AdminShell'
import { kConverter } from '../lib/kConverter'
import { adminApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'
import { imageUrl } from '../lib/imageUrl'
import Loading from '../components/Loading'

const getMinDateTimeLocal = () => {
  const now = new Date(Date.now() + 5 * 60 * 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
}

const AddShows = () => {
  const { getToken, triggerRefresh, currency } = useAppContext()

  const [nowPlayingMovies, setNowPlayingMovies] = useState([])
  const [selectedMovie, setSelectedMovie] = useState(null)
  const [showPrice, setShowPrice] = useState('')
  const [dateTime, setDateTime] = useState('')
  const [dateTimeSelection, setDateTimeSelection] = useState([])
  const [loadingMovies, setLoadingMovies] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitMessage, setSubmitMessage] = useState(null)

  const fetchNowPlayingMovies = useCallback(async () => {
    setLoadingMovies(true)
    setLoadError(null)
    try {
      const token = await getToken()
      const res = await adminApi.getNowPlayingMovies(token)
      if (res.success) setNowPlayingMovies(res.movies || [])
      else setLoadError(res.message || 'Failed to load movies.')
    } catch (err) {
      setLoadError(err.message || 'Could not load movies from server.')
      setNowPlayingMovies([])
    } finally {
      setLoadingMovies(false)
    }
  }, [getToken])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const token = await getToken()
        const res = await adminApi.getNowPlayingMovies(token)
        if (!active) return
        if (res.success) {
          setNowPlayingMovies(res.movies || [])
          setLoadError(null)
        } else {
          setLoadError(res.message || 'Failed to load movies.')
        }
      } catch (err) {
        if (!active) return
        setLoadError(err.message || 'Could not load movies from server.')
        setNowPlayingMovies([])
      } finally {
        if (active) setLoadingMovies(false)
      }
    })()
    return () => {
      active = false
    }
  }, [getToken])

  const handleAddTime = () => {
    if (!dateTime) return
    const parsed = new Date(dateTime)
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      setSubmitMessage({ type: 'error', text: 'Please select a future date and time.' })
      return
    }
    if (dateTimeSelection.includes(dateTime)) return
    setSubmitMessage(null)
    setDateTimeSelection((prev) => [...prev, dateTime])
    setDateTime('')
  }

  const handleSubmit = async () => {
    if (!selectedMovie) {
      setSubmitMessage({ type: 'error', text: 'Select a movie first.' })
      return
    }
    if (!showPrice || Number(showPrice) <= 0) {
      setSubmitMessage({ type: 'error', text: 'Enter a valid positive show price.' })
      return
    }
    if (dateTimeSelection.length === 0) {
      setSubmitMessage({ type: 'error', text: 'Add at least one future date & time.' })
      return
    }

    setSubmitting(true)
    setSubmitMessage(null)

    try {
      const token = await getToken()
      const res = await adminApi.createShow(
        {
          movieId: String(selectedMovie._id),
          showsInput: dateTimeSelection.map((iso) => new Date(iso).toISOString()),
          showPrice: Number(showPrice),
        },
        token
      )
      if (!res.success) throw new Error(res.message || 'Failed to create show.')
      const extra = res.skippedDuplicates > 0 ? ` (${res.skippedDuplicates} duplicate skipped)` : ''
      setSubmitMessage({
        type: 'success',
        text: `${res.createdCount ?? dateTimeSelection.length} show(s) created for "${selectedMovie.title}"${extra}.`,
      })
      setSelectedMovie(null)
      setShowPrice('')
      setDateTime('')
      setDateTimeSelection([])
      triggerRefresh()
    } catch (err) {
      setSubmitMessage({ type: 'error', text: err.message || 'Failed to create show.' })
    } finally {
      setSubmitting(false)
    }
  }

  const formatDT = (iso) =>
    new Date(iso).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

  return (
    <AdminShell title="Add shows" subtitle="Select a TMDB now-playing film, set pricing, and schedule future slots.">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 admin-panel">
          <h2 className="text-sm font-semibold text-white mb-4">Now playing catalog</h2>
          {loadingMovies ? (
            <Loading text="Loading catalog..." subtitle="Fetching now-playing films from TMDB." />
          ) : loadError ? (
            <div className="admin-empty-state">
              <p>{loadError}</p>
              <button className="btn-light" type="button" onClick={fetchNowPlayingMovies}>
                Retry
              </button>
            </div>
          ) : (
            <div className="max-h-[560px] overflow-y-auto pr-2 custom-scrollbar grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {nowPlayingMovies.map((movie) => {
                const isSelected = selectedMovie?._id === movie._id
                return (
                  <button
                    key={movie._id}
                    type="button"
                    onClick={() => setSelectedMovie((prev) => (prev?._id === movie._id ? null : movie))}
                    className={`relative text-left rounded-xl overflow-hidden border transition cursor-pointer ${
                      isSelected ? 'border-[#e85a1c] ring-2 ring-[#e85a1c]' : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="aspect-[2/3] w-full bg-[#1e1510]">
                      <img
                        src={imageUrl(movie.poster_path || movie.backdrop_path, 'w500') || ''}
                        alt={movie.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-2.5 bg-[#110d0a]">
                      <p className="text-xs font-semibold text-white truncate">{movie.title}</p>
                      <div className="flex items-center justify-between text-[11px] text-[#b6aaa0] mt-1 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Star size={10} fill="#e85a1c" className="text-[#e85a1c]" />
                          {Number(movie.vote_average || 0).toFixed(1)}
                        </span>
                        <span>{kConverter(movie.vote_count ?? 0)}</span>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#e85a1c] text-white grid place-items-center">
                        <Check size={14} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <aside className="xl:col-span-4 admin-panel flex flex-col gap-5">
          <div>
            <p className="text-xs text-[#b6aaa0]">Selected movie</p>
            <p className="text-base font-semibold text-white mt-1 truncate">
              {selectedMovie ? selectedMovie.title : 'None selected'}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="show-price" className="text-xs font-medium text-[#d4c8be]">
              Ticket price ({currency})
            </label>
            <input
              id="show-price"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="e.g. 12.50"
              value={showPrice}
              onChange={(e) => setShowPrice(e.target.value)}
              className="h-11 px-3.5 rounded-xl border border-white/15 bg-[#0d0a08] text-white text-sm outline-none focus:border-[#e85a1c]"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="show-date-time" className="text-xs font-medium text-[#d4c8be]">
              Show date &amp; time
            </label>
            <div className="flex gap-2">
              <input
                id="show-date-time"
                type="datetime-local"
                min={getMinDateTimeLocal()}
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTime())}
                className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-white/15 bg-[#0d0a08] text-white text-sm outline-none focus:border-[#e85a1c]"
              />
              <button
                type="button"
                onClick={handleAddTime}
                disabled={!dateTime}
                className="btn-light !min-h-[44px] !px-3.5"
                aria-label="Add time slot"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-[#d4c8be]">
              Scheduled slots ({dateTimeSelection.length})
            </p>
            {dateTimeSelection.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {dateTimeSelection.map((time) => (
                  <span
                    key={time}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/8 border border-white/12 text-white"
                  >
                    {formatDT(time)}
                    <button
                      type="button"
                      onClick={() => setDateTimeSelection((prev) => prev.filter((t) => t !== time))}
                      aria-label={`Remove ${formatDT(time)}`}
                      className="text-[#b6aaa0] hover:text-white cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#85786f]">No slots added yet.</p>
            )}
          </div>

          {submitMessage && (
            <p
              className={`px-3.5 py-2.5 rounded-xl text-xs font-medium border ${
                submitMessage.type === 'success'
                  ? 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30'
                  : 'bg-red-500/12 text-red-300 border-red-500/30'
              }`}
            >
              {submitMessage.text}
            </p>
          )}

          <button type="button" className="btn-primary w-full" onClick={handleSubmit} disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Publishing...
              </>
            ) : (
              'Publish shows'
            )}
          </button>
        </aside>
      </div>
    </AdminShell>
  )
}

export default AddShows
