import { useState, useEffect, useCallback, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useClerk } from '@clerk/react'
import toast from 'react-hot-toast'
import { ArrowRight } from 'lucide-react'
import { dateFormat } from '../lib/dateFormat'
import { bookingApi, userApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'
import { imageUrl } from '../lib/imageUrl'
import Loading from '../components/Loading'

function timeFormat(runtime) {
  if (!runtime) return ''
  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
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
  expired: 'bg-white/10 text-[#b6aaa0] border border-white/15',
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
      setBookings(res.success ? res.bookings || [] : [])
    } catch (err) {
      setError(err.message || 'Could not load your bookings.')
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
        setError(err.message || 'Could not load your bookings.')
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
    const sessionId = new URLSearchParams(location.search).get('session_id')
    if (!sessionId || verifiedRef.current.has(sessionId)) return

    verifiedRef.current.add(sessionId)
    ;(async () => {
      try {
        const token = await getToken()
        await bookingApi.verifySession(sessionId, token)
        toast.success('Payment confirmed!')
        await getMyBookings()
      } catch (err) {
        toast.error(err.message || 'Could not verify payment.')
      } finally {
        window.history.replaceState(null, '', window.location.pathname)
      }
    })()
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
      toast.error(err.message || 'Could not start payment.')
      if (err.status === 409) getMyBookings()
    } finally {
      setPayingBookingId(null)
    }
  }

  const handleCancel = async (bookingId, isPaid) => {
    const promptText = isPaid
      ? 'Cancel this confirmed booking and request a Stripe refund?'
      : 'Cancel this pending hold and release your seats?'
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

  return (
    <main className="min-h-screen bg-[#0c0806] text-[#faf6f0] pt-32 pb-24 px-5 md:px-10">
      <section className="max-w-5xl mx-auto">
        <div className="mb-10 flex flex-col gap-2">
          <h1 className="ts-display text-4xl md:text-5xl">My bookings</h1>
          <p className="text-sm text-[#b6aaa0]">
            Track holds, confirm pending payments, or cancel eligible tickets for an automatic refund.
          </p>
        </div>

        {!isLoaded || isLoading ? (
          <Loading text="Loading bookings..." subtitle="Fetching your reservations." />
        ) : !user ? (
          <div className="rounded-2xl border border-white/12 bg-[#140f0c] p-14 text-center flex flex-col items-center gap-4">
            <p className="text-[#d4c8be]">Sign in to view or manage your tickets.</p>
            <button type="button" className="btn-light" onClick={() => openSignIn()}>
              Log in
            </button>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-white/12 bg-[#140f0c] p-12 text-center text-[#d4c8be]">
            {error}
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border border-white/12 bg-[#140f0c] p-14 text-center flex flex-col items-center gap-4">
            <h2 className="text-xl font-semibold">No bookings yet</h2>
            <p className="text-sm text-[#b6aaa0]">Your reserved and confirmed tickets will appear here.</p>
            <Link to="/movies" className="btn-primary mt-2">
              Browse movies
              <ArrowRight size={15} />
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {bookings.map((booking) => {
              const status = getBookingStatus(booking, nowMs)
              const remainingMs = booking.expiresAt
                ? new Date(booking.expiresAt).getTime() - nowMs
                : 0

              return (
                <article
                  key={booking._id}
                  className="rounded-2xl border border-white/12 bg-[#140f0c] p-5 flex flex-col md:flex-row gap-5 items-start md:items-center justify-between"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <img
                      src={imageUrl(booking.show?.movie?.poster_path || booking.show?.movie?.backdrop_path, 'w300') || ''}
                      alt={booking.show?.movie?.title || 'Movie'}
                      className="w-20 h-28 rounded-xl object-cover bg-[#1e1510] shrink-0"
                    />
                    <div className="min-w-0 flex flex-col gap-1">
                      <h2 className="text-lg font-semibold truncate">
                        {booking.show?.movie?.title || 'Unavailable show'}
                      </h2>
                      <p className="text-sm text-[#b6aaa0]">
                        {[
                          booking.show?.movie?.runtime ? timeFormat(booking.show.movie.runtime) : '',
                          booking.show?.showDateTime ? dateFormat(booking.show.showDateTime) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <p className="text-sm text-[#e6ddd4] mt-1">
                        Seats: <strong>{booking.bookedSeats?.join(', ')}</strong> ({booking.bookedSeats?.length || 0})
                      </p>
                      <p className="text-[11px] text-[#85786f] tabular-nums">ID: {booking._id}</p>
                    </div>
                  </div>

                  <div className="flex flex-col items-start md:items-end gap-2.5 shrink-0 w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-white/10">
                    <div className="flex items-center gap-3">
                      <strong className="text-xl font-bold tabular-nums">
                        {currency}
                        {Number(booking.amount || 0).toFixed(2)}
                      </strong>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide ${
                          STATUS_STYLE[status] || STATUS_STYLE.pending
                        }`}
                      >
                        {status}
                      </span>
                    </div>

                    {status === 'pending' && booking.expiresAt && (
                      <p className="text-xs text-amber-300 tabular-nums">
                        Hold expires in {formatCountdown(remainingMs)}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {status === 'pending' && (
                        <button
                          type="button"
                          className="btn-primary !min-h-[36px] !px-4 !text-xs"
                          onClick={() => handlePayNow(booking._id)}
                          disabled={payingBookingId === booking._id}
                        >
                          {payingBookingId === booking._id ? 'Redirecting...' : 'Pay now'}
                        </button>
                      )}
                      {(status === 'pending' || status === 'paid') && (
                        <button
                          type="button"
                          className="btn-ghost-dark !min-h-[36px] !px-4 !text-xs"
                          onClick={() => handleCancel(booking._id, status === 'paid')}
                          disabled={cancellingBookingId === booking._id}
                        >
                          {cancellingBookingId === booking._id
                            ? 'Cancelling...'
                            : status === 'paid'
                              ? 'Cancel & refund'
                              : 'Cancel'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}

export default MyBookings
