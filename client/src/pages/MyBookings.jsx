import { useState, useEffect, useCallback, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useClerk } from '@clerk/react'
import toast from 'react-hot-toast'
import { dateFormat } from '../lib/dateFormat'
import { bookingApi, userApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'
import { imageUrl } from '../lib/imageUrl'
import Loading from '../components/Loading'

function timeFormat(runtime) {
  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

const formatCountdown = (ms) => {
  if (ms <= 0) return '00:00'
  const totalSec = Math.floor(ms / 1000)
  const min = String(Math.floor(totalSec / 60)).padStart(2, '0')
  const sec = String(totalSec % 60).padStart(2, '0')
  return `${min}:${sec}`
}

const getBookingStatus = (booking, nowMs) => {
  if (booking.status === 'refunded') return 'refunded'
  if (booking.status === 'cancelled') return 'cancelled'
  if (booking.status === 'expired') return 'expired'
  if (booking.isPaid || booking.status === 'paid') return 'paid'
  if (booking.expiresAt && new Date(booking.expiresAt).getTime() <= nowMs) return 'expired'
  return 'pending'
}

const STATUS_STYLE = {
  paid: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  pending: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
  expired: 'bg-zinc-500/20 text-zinc-300 border border-zinc-500/30',
  cancelled: 'bg-red-500/15 text-red-300 border border-red-500/30',
  refunded: 'bg-sky-500/15 text-sky-300 border border-sky-500/30',
}

const MyBookings = () => {
  const { user, isLoaded, getToken, currency } = useAppContext()
  const { openSignIn } = useClerk()
  const location = useLocation()
  const verifiedRef = useRef(new Set())

  const [bookings, setBookings] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [payingBookingId, setPayingBookingId] = useState(null)
  const [cancellingBookingId, setCancellingBookingId] = useState(null)
  const [error, setError] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  // Tick every second only when there is a pending booking with an expiry timer
  useEffect(() => {
    const hasPending = bookings.some((b) => !b.isPaid && b.status === 'pending' && b.expiresAt)
    if (!hasPending) return undefined
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [bookings])

  const getMyBookings = useCallback(async () => {
    if (!user) {
      setBookings([])
      setIsLoading(false)
      return
    }
    setError(null)
    try {
      const token = await getToken()
      const res = await userApi.getBookings(token)
      if (res.success) {
        setBookings(res.bookings || [])
      } else {
        setBookings([])
      }
    } catch (err) {
      console.warn('[MyBookings] Backend unreachable.', err.message)
      setError(err.message || 'Could not load your bookings. Please try again later.')
      setBookings([])
    } finally {
      setIsLoading(false)
    }
  }, [user, getToken])

  useEffect(() => {
    if (!isLoaded) return
    let active = true
    if (!user) {
      Promise.resolve().then(() => {
        if (!active) return
        setBookings([])
        setIsLoading(false)
      })
      return () => {
        active = false
      }
    }

    ;(async () => {
      try {
        const token = await getToken()
        const res = await userApi.getBookings(token)
        if (!active) return
        setError(null)
        setBookings(res.success ? res.bookings || [] : [])
      } catch (err) {
        if (!active) return
        console.warn('[MyBookings] Backend unreachable.', err.message)
        setError(err.message || 'Could not load your bookings. Please try again later.')
        setBookings([])
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [isLoaded, user, getToken])

  useEffect(() => {
    if (!isLoaded || !user) return
    const searchParams = new URLSearchParams(location.search)
    const sessionId = searchParams.get('session_id')
    if (!sessionId || verifiedRef.current.has(sessionId)) return

    verifiedRef.current.add(sessionId)
    const verify = async () => {
      try {
        const token = await getToken()
        await bookingApi.verifySession(sessionId, token)
        toast.success('Payment confirmed!')
        await getMyBookings()
      } catch (err) {
        console.error('[MyBookings] verifySession failed:', err)
        toast.error(err.message || 'Could not verify payment.')
      } finally {
        window.history.replaceState(null, '', window.location.pathname)
      }
    }
    verify()
  }, [isLoaded, user, location.search, getToken, getMyBookings])

  const handlePayNow = async (bookingId) => {
    try {
      setPayingBookingId(bookingId)
      const token = await getToken()
      const data = await bookingApi.pay(bookingId, token)
      if (data?.success && data?.url) {
        window.location.assign(data.url)
        return
      }
      throw new Error(data?.message || 'Could not create payment session.')
    } catch (err) {
      console.error('[MyBookings] Payment retry failed:', err)
      toast.error(err.message || 'Could not start payment. Please try again.')
      if (err.status === 409) {
        getMyBookings()
      }
    } finally {
      setPayingBookingId(null)
    }
  }

  const handleCancel = async (bookingId, isPaid) => {
    const promptText = isPaid
      ? 'Cancel this confirmed booking and request a refund?'
      : 'Cancel this pending booking and release your held seats?'
    if (!window.confirm(promptText)) return

    try {
      setCancellingBookingId(bookingId)
      const token = await getToken()
      const data = await bookingApi.cancel(bookingId, token)
      toast.success(data.message || 'Booking cancelled.')
      await getMyBookings()
    } catch (err) {
      toast.error(err.message || 'Could not cancel booking.')
    } finally {
      setCancellingBookingId(null)
    }
  }

  if (!isLoaded || isLoading) {
    return <Loading text="🎟️ Loading Your Bookings..." subtitle="Fetching your reservations, please wait." />
  }

  if (!user) {
    return (
      <main className="my-bookings-page">
        <section className="my-bookings-content text-center py-24">
          <h1>My Bookings</h1>
          <p className="text-zinc-400 my-6">Please sign in to view or manage your bookings.</p>
          <button type="button" className="primary-button" onClick={() => openSignIn()}>
            Log In
          </button>
        </section>
      </main>
    )
  }

  if (error) {
    return (
      <main className="my-bookings-page">
        <section className="my-bookings-content">
          <h1>My Bookings</h1>
          <p style={{ textAlign: 'center', padding: '40px 0' }}>{error}</p>
        </section>
      </main>
    )
  }

  return (
    <main className="my-bookings-page">
      <section className="my-bookings-content">
        <h1>My Bookings</h1>
        {bookings.length > 0 ? (
          <div className="booking-list">
            {bookings.map((booking) => {
              const status = getBookingStatus(booking, nowMs)
              const remainingMs = booking.expiresAt
                ? new Date(booking.expiresAt).getTime() - nowMs
                : 0

              return (
                <article className="booking-card" key={booking._id}>
                  <img
                    src={imageUrl(booking.show?.movie?.poster_path || booking.show?.movie?.backdrop_path) || ''}
                    alt={booking.show?.movie?.title || 'Movie'}
                  />
                  <div className="booking-card__details">
                    <h2>{booking.show?.movie?.title || 'Unavailable Show'}</h2>
                    <p>{booking.show?.movie?.runtime ? timeFormat(booking.show.movie.runtime) : ''}</p>
                    {booking.show?.showDateTime && <time>{dateFormat(booking.show.showDateTime)}</time>}
                    <p className="text-xs text-zinc-500 mt-1">Booking ID: {booking._id}</p>
                  </div>
                  <div className="booking-card__summary">
                    <strong>
                      {currency}
                      {Number(booking.amount || 0).toFixed(2)}
                    </strong>
                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold uppercase ${STATUS_STYLE[status] || STATUS_STYLE.pending}`}>
                      {status}
                    </span>

                    {status === 'pending' && booking.expiresAt && (
                      <p className="text-xs text-amber-300 mt-1">
                        Hold expires in {formatCountdown(remainingMs)}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 mt-2">
                      {status === 'pending' && (
                        <button
                          className="primary-button primary-button--small"
                          onClick={() => handlePayNow(booking._id)}
                          disabled={payingBookingId === booking._id}
                        >
                          {payingBookingId === booking._id ? 'Redirecting...' : 'Pay Now'}
                        </button>
                      )}
                      {(status === 'pending' || status === 'paid') && (
                        <button
                          type="button"
                          className="secondary-button secondary-button--small"
                          onClick={() => handleCancel(booking._id, status === 'paid')}
                          disabled={cancellingBookingId === booking._id}
                        >
                          {cancellingBookingId === booking._id ? 'Cancelling...' : status === 'paid' ? 'Cancel & Refund' : 'Cancel'}
                        </button>
                      )}
                    </div>

                    <div>
                      <p>
                        Total Tickets: <b>{booking.bookedSeats?.length || 0}</b>
                      </p>
                      <p>
                        Seat Number: <b>{booking.bookedSeats?.join(', ')}</b>
                      </p>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <p style={{ textAlign: 'center', padding: '40px 0' }}>No bookings yet.</p>
        )}
      </section>
    </main>
  )
}

export default MyBookings
