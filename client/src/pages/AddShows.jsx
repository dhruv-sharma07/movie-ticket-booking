import { useState, useEffect, useCallback } from 'react'
import { Star, Check, X, Plus, Loader2 } from 'lucide-react'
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
      if (res.success) {
        setNowPlayingMovies(res.movies || [])
      } else {
        setLoadError(res.message || 'Failed to load movies.')
      }
    } catch (err) {
      console.error('[AddShows] Failed to load movies:', err.message)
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
        console.error('[AddShows] Failed to load movies:', err.message)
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

  const handleSelectMovie = (movie) => {
    setSelectedMovie((prev) => (prev?._id === movie._id ? null : movie))
  }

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

  const removeTime = (timeToRemove) => {
    setDateTimeSelection((prev) => prev.filter((t) => t !== timeToRemove))
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleAddTime()
    }
  }

  const handleSubmit = async () => {
    if (!selectedMovie) {
      setSubmitMessage({ type: 'error', text: 'Please select a movie first.' })
      return
    }
    if (!showPrice || Number(showPrice) <= 0) {
      setSubmitMessage({ type: 'error', text: 'Please enter a valid positive show price.' })
      return
    }
    if (dateTimeSelection.length === 0) {
      setSubmitMessage({ type: 'error', text: 'Please add at least one future date & time.' })
      return
    }

    setSubmitting(true)
    setSubmitMessage(null)

    const showsInput = dateTimeSelection.map((iso) => new Date(iso).toISOString())
    const payload = {
      movieId: String(selectedMovie._id),
      showsInput,
      showPrice: Number(showPrice),
    }

    try {
      const token = await getToken()
      const res = await adminApi.createShow(payload, token)
      if (!res.success) {
        throw new Error(res.message || 'Failed to create show.')
      }
      const extra =
        res.skippedDuplicates > 0 ? ` (${res.skippedDuplicates} duplicate skipped)` : ''
      setSubmitMessage({
        type: 'success',
        text: `${res.createdCount ?? dateTimeSelection.length} show(s) created for "${selectedMovie.title}"${extra}!`,
      })
      setSelectedMovie(null)
      setShowPrice('')
      setDateTime('')
      setDateTimeSelection([])
      triggerRefresh()
    } catch (err) {
      setSubmitMessage({ type: 'error', text: err.message || 'Failed to create show. Please try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  const formatDateTime = (iso) =>
    new Date(iso).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

  return (
    <AdminShell title="Add Shows" subtitle="Create new screenings for now-playing movies.">
      <section className="admin-add-shows">
        <p className="admin-section-label">Now Playing Movies</p>
        {loadingMovies ? (
          <Loading text="🎬 Loading Movies..." subtitle="Fetching currently playing movies for selection." />
        ) : loadError ? (
          <div className="admin-empty-state">
            <p>{loadError}</p>
            <button className="primary-button primary-button--small" type="button" onClick={fetchNowPlayingMovies}>
              Retry
            </button>
          </div>
        ) : (
          <div className="max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
            <div className="admin-movie-cards">
              {nowPlayingMovies.length > 0 ? (
                nowPlayingMovies.map((movie) => {
                  const isSelected = selectedMovie?._id === movie._id
                  const genres = Array.isArray(movie.genres) ? movie.genres : []
                  return (
                    <article
                      key={movie._id}
                      className={`admin-show-card admin-show-card--small${isSelected ? ' is-selected' : ''}`}
                      onClick={() => handleSelectMovie(movie)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && handleSelectMovie(movie)}
                    >
                      <img src={imageUrl(movie.backdrop_path || movie.poster_path) || ''} alt={movie.title} />
                      <div>
                        <p>{movie.title}</p>
                        <div className="admin-movie-meta">
                          <span>
                            <Star size={12} /> {Number(movie.vote_average || 0).toFixed(1)}
                          </span>
                          <span>{kConverter(movie.vote_count ?? 0)} votes</span>
                        </div>
                        <span className="admin-movie-genres">
                          {genres.slice(0, 2).map((g) => g.name).join(', ')}
                        </span>
                      </div>
                      {isSelected && (
                        <span className="admin-movie-check">
                          <Check size={18} />
                        </span>
                      )}
                    </article>
                  )
                })
              ) : (
                <div className="admin-empty-state">
                  <p>No movies available right now.</p>
                  <button className="primary-button primary-button--small" type="button" onClick={fetchNowPlayingMovies}>
                    Refresh
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="admin-show-form">
          <label htmlFor="show-price">Show Price</label>
          <input
            id="show-price"
            type="number"
            min="0.01"
            step="0.01"
            placeholder={`${currency} Enter show price`}
            value={showPrice}
            onChange={(e) => setShowPrice(e.target.value)}
          />

          <label htmlFor="show-date-time">Select Date and Time</label>
          <div className="datetime-row">
            <input
              id="show-date-time"
              type="datetime-local"
              min={getMinDateTimeLocal()}
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button className="primary-button primary-button--small" type="button" onClick={handleAddTime} disabled={!dateTime}>
              <Plus size={14} /> Add Time
            </button>
          </div>

          <div className="selected-times">
            <p>
              Selected Date-Time
              {dateTimeSelection.length > 0 && <span className="selected-times__count"> ({dateTimeSelection.length})</span>}
            </p>
            {dateTimeSelection.length > 0 ? (
              <div className="selected-times__list">
                {dateTimeSelection.map((time) => (
                  <span key={time} className="selected-time-pill">
                    {formatDateTime(time)}
                    <button type="button" onClick={() => removeTime(time)} aria-label={`Remove ${formatDateTime(time)}`}>
                      <X size={14} />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="admin-form__hint">No times selected yet.</p>
            )}
          </div>

          {submitMessage && (
            <p className={`admin-form__message admin-form__message--${submitMessage.type}`}>
              {submitMessage.text}
            </p>
          )}

          <button className="primary-button" type="button" onClick={handleSubmit} disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 size={16} className="spin-icon" /> Creating…
              </>
            ) : (
              'Add Show'
            )}
          </button>
        </div>
      </section>

      <style>{`
        .admin-section-label { margin: 0 0 14px; color: #fff; font-size: 15px; font-weight: 800; }
        .admin-movie-meta { display: flex; gap: 10px; align-items: center; margin: 6px 0 4px; color: rgba(255,255,255,0.72); font-size: 11px; font-weight: 600; }
        .admin-movie-meta span { display: inline-flex; gap: 4px; align-items: center; }
        .admin-movie-meta svg { color: var(--accent); }
        .admin-movie-genres { color: rgba(255,255,255,0.56); font-size: 11px; font-weight: 500; }
        .admin-show-card--small.is-selected { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
        .admin-show-card--small { cursor: pointer; transition: border-color 160ms ease, box-shadow 160ms ease; position: relative; }
        .admin-show-card--small:hover { border-color: rgba(255,63,108,0.5); }
        .admin-movie-check { position: absolute; top: 8px; right: 8px; display: grid; width: 28px; height: 28px; place-items: center; border-radius: 50%; background: var(--accent); color: #fff; box-shadow: 0 4px 12px rgba(255,63,108,0.4); }
        .selected-times__count { color: var(--accent); font-weight: 700; }
        .admin-form__message { padding: 10px 16px; border-radius: 8px; font-size: 13px; font-weight: 600; margin: 0; }
        .admin-form__message--success { background: rgba(34,197,94,0.12); color: #22c55e; border: 1px solid rgba(34,197,94,0.24); }
        .admin-form__message--error { background: rgba(239,68,68,0.1); color: #ef4444; border: 1px solid rgba(239,68,68,0.22); }
        .admin-empty-state { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 64px 24px; color: rgba(255,255,255,0.64); font-size: 14px; }
        .spin-icon { animation: spin 0.8s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .primary-button:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
      `}</style>
    </AdminShell>
  )
}

export default AddShows
