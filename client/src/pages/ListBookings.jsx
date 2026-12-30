import { useState, useEffect, useCallback } from 'react'
import AdminShell from '../components/AdminShell'
import { adminApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'

const STATUS_FILTERS = ['all', 'paid', 'pending', 'expired', 'cancelled', 'refunded']

const STATUS_BADGE = {
  paid: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  pending: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
  expired: 'bg-zinc-500/20 text-zinc-300 border border-zinc-500/30',
  cancelled: 'bg-red-500/15 text-red-300 border border-red-500/30',
  refunded: 'bg-sky-500/15 text-sky-300 border border-sky-500/30',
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
      if (res.success) {
        setBookings(res.bookings || [])
      } else {
        setError(res.message || 'Failed to load bookings.')
      }
    } catch (err) {
      console.warn('[ListBookings] Backend unreachable.', err.message)
      setError(err.message || 'Could not connect to server. Please ensure the backend is running.')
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
        console.warn('[ListBookings] Backend unreachable.', err.message)
        setError(err.message || 'Could not connect to server. Please ensure the backend is running.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [getToken, statusFilter, refreshKey])

  return (
    <AdminShell title="List Bookings" subtitle="View and filter all user reservations by payment status.">
      <div className="flex flex-wrap gap-2 mb-6">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border transition ${
              statusFilter === status
                ? 'bg-pink-500 text-white border-pink-400'
                : 'bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="admin-form__hint">Loading bookings…</p>
      ) : error ? (
        <div className="admin-empty-state">
          <p>{error}</p>
          <button className="primary-button primary-button--small" type="button" onClick={fetchBookings}>
            Retry
          </button>
        </div>
      ) : bookings.length > 0 ? (
        <section className="admin-table-section">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User Name</th>
                  <th>Movie Name</th>
                  <th>Show Time</th>
                  <th>Seats</th>
                  <th>Status</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => {
                  const status = booking.status || (booking.isPaid ? 'paid' : 'pending')
                  return (
                    <tr key={booking._id}>
                      <td>{booking.user?.name || booking.user?.email || 'User'}</td>
                      <td>{booking.show?.movie?.title || 'Deleted Show'}</td>
                      <td>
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
                      <td>{booking.bookedSeats?.join(', ')}</td>
                      <td>
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${STATUS_BADGE[status] || STATUS_BADGE.pending}`}>
                          {status}
                        </span>
                      </td>
                      <td>
                        {currency}
                        {Number(booking.amount || 0).toFixed(2)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="admin-empty-state">
          <p>No {statusFilter === 'all' ? '' : `${statusFilter} `}bookings found.</p>
        </div>
      )}
    </AdminShell>
  )
}

export default ListBookings
