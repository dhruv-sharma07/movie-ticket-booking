import { useState, useEffect, useCallback } from 'react'
import { Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import AdminShell from '../components/AdminShell'
import { adminApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'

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
      if (res.success) setShows(res.shows || [])
      else setError(res.message || 'Failed to load shows.')
    } catch (err) {
      setError(err.message || 'Could not connect to server.')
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
        setError(err.message || 'Could not connect to server.')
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

  return (
    <AdminShell title="Shows" subtitle="Verified paid seats and audited earnings from confirmed bookings.">
      {loading ? (
        <p className="text-sm text-[#b6aaa0]">Loading shows…</p>
      ) : error ? (
        <div className="admin-empty-state">
          <p>{error}</p>
          <button className="btn-light" type="button" onClick={fetchShows}>
            Retry
          </button>
        </div>
      ) : shows.length === 0 ? (
        <div className="admin-empty-state">
          <p>No upcoming shows scheduled yet.</p>
        </div>
      ) : (
        <section className="admin-panel overflow-x-auto custom-scrollbar">
          <table className="w-full text-sm text-left min-w-[680px]">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#b6aaa0]">
                <th className="py-3 pr-4 font-medium">Movie</th>
                <th className="py-3 px-4 font-medium">Showtime</th>
                <th className="py-3 px-4 font-medium">Seats</th>
                <th className="py-3 px-4 font-medium">Verified earnings</th>
                <th className="py-3 pl-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {shows.map((show) => {
                const paidSeats = Number(show.paidSeatsCount ?? 0)
                const heldSeats = Number(show.heldSeatsCount ?? 0)
                const earnings = Number(show.paidEarnings ?? 0)

                return (
                  <tr key={show._id} className="border-b border-white/6 last:border-b-0">
                    <td className="py-4 pr-4">
                      <p className="font-semibold text-white">{show.movie?.title || 'Unknown movie'}</p>
                      <p className="text-xs text-[#b6aaa0] tabular-nums">
                        {currency}
                        {show.showPrice} / seat
                      </p>
                    </td>
                    <td className="py-4 px-4 text-[#d4c8be] tabular-nums">
                      {new Date(show.showDateTime).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-4 px-4">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 tabular-nums">
                        {paidSeats} paid
                      </span>
                      {heldSeats > 0 && (
                        <span className="ml-2 inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/25 tabular-nums">
                          {heldSeats} held
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4 font-semibold text-white tabular-nums">
                      {currency}
                      {earnings.toFixed(2)}
                    </td>
                    <td className="py-4 pl-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(show)}
                        disabled={deletingId === show._id || paidSeats > 0}
                        title={paidSeats > 0 ? 'Cannot delete show with paid bookings' : 'Delete show'}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/12 text-red-300 border border-red-500/25 hover:bg-red-500/20 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition"
                      >
                        <Trash2 size={13} />
                        {deletingId === show._id ? 'Deleting...' : 'Delete'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}
    </AdminShell>
  )
}

export default ListShows
