import { useState, useEffect, useCallback } from 'react'
import AdminShell from '../components/AdminShell'
import { adminApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'

const STATUS_FILTERS = ['all', 'paid', 'pending', 'expired', 'cancelled', 'refunded']

const STATUS_BADGE = {
  paid: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25',
  pending: 'bg-amber-500/15 text-amber-300 border border-amber-500/25',
  expired: 'bg-white/10 text-[#b6aaa0] border border-white/15',
  cancelled: 'bg-red-500/15 text-red-300 border border-red-500/25',
  refunded: 'bg-sky-500/15 text-sky-300 border border-sky-500/25',
}

const ListBookings = () => {
  const { getToken, refreshKey, currency } = useAppContext()
  const [bookings, setBookings] = useState([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchBookings = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getToken()
      const res = await adminApi.getBookings(token, statusFilter)
      if (res.success) setBookings(res.bookings || [])
      else setError(res.message || 'Failed to load bookings.')
    } catch (err) {
      setError(err.message || 'Could not connect to server.')
    } finally {
      setLoading(false)
    }
  }, [getToken, statusFilter])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const token = await getToken()
        const res = await adminApi.getBookings(token, statusFilter)
        if (!active) return
        if (res.success) {
          setBookings(res.bookings || [])
          setError(null)
        } else {
          setError(res.message || 'Failed to load bookings.')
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
  }, [getToken, statusFilter, refreshKey])

  return (
    <AdminShell title="Bookings" subtitle="Filter all reservations by payment lifecycle status.">
      <div className="flex flex-wrap gap-2 mb-6">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium capitalize border cursor-pointer transition ${
              statusFilter === status
                ? 'bg-white text-[#14100d] border-white'
                : 'bg-white/5 text-[#d4c8be] border-white/10 hover:border-white/25'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[#b6aaa0]">Loading bookings…</p>
      ) : error ? (
        <div className="admin-empty-state">
          <p>{error}</p>
          <button className="btn-light" type="button" onClick={fetchBookings}>
            Retry
          </button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="admin-empty-state">
          <p>No {statusFilter === 'all' ? '' : `${statusFilter} `}bookings found.</p>
        </div>
      ) : (
        <section className="admin-panel overflow-x-auto custom-scrollbar">
          <table className="w-full text-sm text-left min-w-[680px]">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#b6aaa0]">
                <th className="py-3 pr-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Movie</th>
                <th className="py-3 px-4 font-medium">Showtime</th>
                <th className="py-3 px-4 font-medium">Seats</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 pl-4 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => {
                const status = booking.status || (booking.isPaid ? 'paid' : 'pending')
                return (
                  <tr key={booking._id} className="border-b border-white/6 last:border-b-0">
                    <td className="py-4 pr-4 text-white font-medium">
                      {booking.user?.name || booking.user?.email || 'User'}
                    </td>
                    <td className="py-4 px-4 text-[#d4c8be]">{booking.show?.movie?.title || 'Deleted show'}</td>
                    <td className="py-4 px-4 text-[#b6aaa0] tabular-nums">
                      {booking.show?.showDateTime
                        ? new Date(booking.show.showDateTime).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                    <td className="py-4 px-4 text-[#d4c8be]">{booking.bookedSeats?.join(', ')}</td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                          STATUS_BADGE[status] || STATUS_BADGE.pending
                        }`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="py-4 pl-4 text-right font-semibold text-white tabular-nums">
                      {currency}
                      {Number(booking.amount || 0).toFixed(2)}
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

export default ListBookings
