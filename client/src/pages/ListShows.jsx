import { useState, useEffect, useCallback } from 'react'
import { Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import AdminShell from '../components/AdminShell'
import { adminApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'
import '../listshows.css'

const ListShows = () => {
  const { getToken, refreshKey, triggerRefresh, currency } = useAppContext()
  const [shows, setShows] = useState([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState(null)

  const fetchShows = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getToken()
      const res = await adminApi.getShows(token)
      if (res.success) {
        setShows(res.shows || [])
      } else {
        setError(res.message || 'Failed to load shows.')
      }
    } catch (err) {
      console.warn('[ListShows] Backend unreachable.', err.message)
      setError(err.message || 'Could not connect to server. Please ensure the backend is running.')
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const token = await getToken()
        const res = await adminApi.getShows(token)
        if (!active) return
        if (res.success) {
          setShows(res.shows || [])
          setError(null)
        } else {
          setError(res.message || 'Failed to load shows.')
        }
      } catch (err) {
        if (!active) return
        console.warn('[ListShows] Backend unreachable.', err.message)
        setError(err.message || 'Could not connect to server. Please ensure the backend is running.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [getToken, refreshKey])

  const handleDelete = async (show) => {
    if (!window.confirm(`Delete showtime for "${show.movie?.title}"?`)) return
    setDeletingId(show._id)
    try {
      const token = await getToken()
      const res = await adminApi.deleteShow(show._id, token)
      toast.success(res.message || 'Show deleted.')
      triggerRefresh()
      await fetchShows()
    } catch (err) {
      toast.error(err.message || 'Could not delete show.')
    } finally {
      setDeletingId(null)
    }
  }

  if (loading) {
    return (
      <AdminShell title="List Shows">
        <p className="admin-form__hint">Loading shows…</p>
      </AdminShell>
    )
  }

  if (error) {
    return (
      <AdminShell title="List Shows">
        <div className="admin-empty-state">
          <p>{error}</p>
          <button className="primary-button primary-button--small" type="button" onClick={fetchShows}>
            Retry
          </button>
        </div>
      </AdminShell>
    )
  }

  return (
    <AdminShell title="List Shows" subtitle="Review upcoming showtimes, confirmed seats, and verified earnings.">
      {shows.length > 0 ? (
        <section className="relative rounded-[32px] border border-white/10 bg-white/[0.03] backdrop-blur-xl overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.35)] p-6">
          <div className="max-h-[700px] overflow-x-auto overflow-y-auto p-4 pr-3 custom-scrollbar rounded-[32px] border border-white/10 bg-gradient-to-br from-[#111827] via-[#0B1120] to-[#09090F]">
            <table className="w-full border-separate border-spacing-y-4">
              <thead>
                <tr>
                  <th className="px-6 py-4 text-left text-xs uppercase tracking-[0.2em] text-pink-300 font-black">Movie Name</th>
                  <th className="px-6 py-4 text-left text-xs uppercase tracking-[0.2em] text-pink-300 font-black">Show Time</th>
                  <th className="px-6 py-4 text-left text-xs uppercase tracking-[0.2em] text-pink-300 font-black">Paid Seats</th>
                  <th className="px-6 py-4 text-left text-xs uppercase tracking-[0.2em] text-pink-300 font-black">Verified Earnings</th>
                  <th className="px-6 py-4 text-left text-xs uppercase tracking-[0.2em] text-pink-300 font-black">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shows.map((show) => {
                  const paidSeats = Number(show.paidSeatsCount ?? 0)
                  const heldSeats = Number(show.heldSeatsCount ?? 0)
                  const earnings = Number(show.paidEarnings ?? 0)

                  return (
                    <tr
                      key={show._id}
                      className="bg-white/[0.04] hover:bg-white/[0.07] transition-all duration-300"
                    >
                      <td className="px-6 py-5 rounded-l-2xl">
                        <p className="font-bold text-lg text-white leading-tight">{show.movie?.title || 'Unknown Movie'}</p>
                        <p className="text-zinc-400 text-sm mt-1">
                          Price: {currency}
                          {show.showPrice}
                        </p>
                      </td>
                      <td className="px-6 py-5 text-white font-medium">
                        {new Date(show.showDateTime).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-6 py-5">
                        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-pink-500/15 text-pink-300 text-sm font-bold border border-pink-500/20">
                          {paidSeats} Paid
                        </span>
                        {heldSeats > 0 && (
                          <span className="ml-2 inline-flex items-center px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-semibold border border-amber-500/20">
                            {heldSeats} Held
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-5">
                        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 text-emerald-300 text-sm font-bold border border-emerald-500/20">
                          {currency}
                          {earnings.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-6 py-5 rounded-r-2xl">
                        <button
                          type="button"
                          onClick={() => handleDelete(show)}
                          disabled={deletingId === show._id || paidSeats > 0}
                          title={paidSeats > 0 ? 'Cannot delete show with paid bookings' : 'Delete show'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/25 hover:bg-red-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition"
                        >
                          <Trash2 size={14} />
                          {deletingId === show._id ? 'Deleting...' : 'Delete'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="flex flex-col items-center justify-center min-h-[300px] text-center rounded-[32px] border border-white/10 bg-white/[0.03] backdrop-blur-xl">
          <div className="text-6xl mb-5">🎬</div>
          <h2 className="text-3xl font-black text-white mb-3">No Shows Available</h2>
          <p className="text-zinc-400 text-lg max-w-md">
            Add new screenings from the Add Shows page to start managing movie performances.
          </p>
        </div>
      )}
    </AdminShell>
  )
}

export default ListShows
