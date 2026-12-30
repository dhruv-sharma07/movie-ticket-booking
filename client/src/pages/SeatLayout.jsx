import { ArrowRight, Box, Clock, Grid2X2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { showApi, bookingApi } from '../lib/api'
import { dummyShowsData } from '../assets/assets'
import { imageUrl } from '../lib/imageUrl'
import { useAppContext } from '../context/Appcontext'
import CinemaHall3D from '../components/CinemaHall3D'
import Loading from '../components/Loading'

const leftRows = ['C', 'D', 'E', 'F', 'G']
const MAX_SEATS = 10
const PRESETS = [
  { id: 'center', label: 'Center' },
  { id: 'front', label: 'Front rows' },
  { id: 'balcony', label: 'Balcony' },
  { id: 'pov', label: 'Screen POV' },
]

const Seat = ({ id, isSelected, isBooked, onToggle }) => (
  <button
    type="button"
    disabled={isBooked}
    className={`seat-button${isSelected ? ' is-selected' : ''}${isBooked ? ' is-booked' : ''}`}
    aria-label={`Seat ${id}${isBooked ? ' (booked)' : isSelected ? ' (selected)' : ''}`}
    onClick={onToggle}
  >
    {id}
  </button>
)

const SeatRow = ({ row, start, end, showLabel = true, selectedSeats, occupiedSeats, onToggleSeat }) => {
  const seats = Array.from({ length: end - start + 1 }, (_, index) => start + index)
  return (
    <div className="seat-row">
      {showLabel && <span className="seat-row__label">{row}</span>}
      {seats.map((seat) => {
        const seatId = `${row}${seat}`
        return (
          <Seat
            key={seatId}
            id={seatId}
            isSelected={selectedSeats.includes(seatId)}
            isBooked={occupiedSeats.includes(seatId)}
            onToggle={() => onToggleSeat(seatId)}
          />
        )
      })}
    </div>
  )
}

const SeatNumbers = ({ start, end, showSpacer = true, indent }) => {
  const numbers = Array.from({ length: end - start + 1 }, (_, index) => start + index)
  const shouldShowSpacer = indent ?? showSpacer
  return (
    <div className="seat-row">
      {shouldShowSpacer && <div className="seat-number-spacer" />}
      {numbers.map((number) => (
        <span key={number} className="seat-number">
          {number}
        </span>
      ))}
    </div>
  )
}

const SeatLayout = () => {
  const { id, date } = useParams()
  const { user, openSignIn, isPreviewMode, getToken, currency } = useAppContext()

  const [movie, setMovie] = useState(null)
  const [slots, setSlots] = useState([])
  const [selectedSlotId, setSelectedSlotId] = useState(null)
  const [selectedSeats, setSelectedSeats] = useState([])
  const [occupiedSeats, setOccupiedSeats] = useState([])
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window === 'undefined') return '2d'
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    return reduced || window.innerWidth < 768 ? '2d' : '3d'
  })
  const [cameraPreset, setCameraPreset] = useState('center')
  const [submitting, setSubmitting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const selectedSlot = slots.find((s) => s.showId === selectedSlotId) || null

  useEffect(() => {
    let cancelled = false
    if (isPreviewMode) {
      Promise.resolve().then(() => {
        if (cancelled) return
        const found = dummyShowsData.find((m) => String(m._id) === String(id)) || dummyShowsData[0]
        setMovie(found)
        setSlots([
          { showId: `demo-${found._id}-1`, isoTime: `${date}T13:00:00.000Z`, showPrice: 12, label: '01:00 PM' },
          { showId: `demo-${found._id}-2`, isoTime: `${date}T16:30:00.000Z`, showPrice: 14, label: '04:30 PM' },
          { showId: `demo-${found._id}-3`, isoTime: `${date}T20:00:00.000Z`, showPrice: 16, label: '08:00 PM' },
        ])
        setSelectedSlotId(`demo-${found._id}-2`)
        setOccupiedSeats(['C5', 'C6', 'D8', 'D9', 'E11', 'E12', 'B4'])
        setError(null)
        setLoading(false)
      })
      return () => {
        cancelled = true
      }
    }
    const fetchShow = async () => {
      try {
        const data = await showApi.getSingle(id)
        if (!cancelled) {
          if (data.success && data.movie) {
            setMovie(data.movie)
            const dateSlots = data.dateTime ? data.dateTime[date] || [] : []
            const mapped = dateSlots.map((slot) => ({
              showId: String(slot.showid || slot.showId),
              isoTime: slot.time,
              showPrice: Number(slot.showPrice) || 0,
              label: new Date(slot.time).toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              }),
            }))
            setSlots(mapped)
            setSelectedSlotId(mapped[0]?.showId || null)
            setSelectedSeats([])
            setOccupiedSeats([])
            setError(null)
            if (mapped[0]?.showId) {
              bookingApi
                .getOccupiedSeats(mapped[0].showId)
                .then((s) => {
                  if (!cancelled && s.success) setOccupiedSeats(s.occupiedSeats || [])
                })
                .catch(() => {})
            }
          } else {
            setError('Movie not found or no active shows for this date.')
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load show details.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchShow()
    return () => {
      cancelled = true
    }
  }, [id, date, isPreviewMode])

  const fetchOccupiedSeats = useCallback(async (showId) => {
    if (!showId || isPreviewMode) return
    try {
      const data = await bookingApi.getOccupiedSeats(showId)
      if (data.success) {
        const taken = data.occupiedSeats || []
        setOccupiedSeats(taken)
        setSelectedSeats((prev) => prev.filter((s) => !taken.includes(s)))
      }
    } catch (err) {
      console.warn('[SeatLayout] Could not fetch occupied seats.', err.message)
    }
  }, [isPreviewMode])

  const handleSelectSlot = (slot) => {
    setSelectedSlotId(slot.showId)
    setSelectedSeats([])
    fetchOccupiedSeats(slot.showId)
  }

  const toggleSeat = useCallback(
    (seatId) => {
      if (occupiedSeats.includes(seatId)) return
      setSelectedSeats((prev) => {
        if (prev.includes(seatId)) return prev.filter((s) => s !== seatId)
        if (prev.length >= MAX_SEATS) {
          toast.error(`You can select up to ${MAX_SEATS} seats per booking.`)
          return prev
        }
        return [...prev, seatId]
      })
    },
    [occupiedSeats]
  )

  const handleCheckout = async () => {
    if (!selectedSlot?.showId) {
      toast.error('Please select a show timing.')
      return
    }
    if (selectedSeats.length === 0) {
      toast.error('Please select at least one seat.')
      return
    }
    if (isPreviewMode) {
      toast('Preview mode: add Clerk, MongoDB & Stripe keys in .env to complete real payment.')
      return
    }
    if (!user) {
      toast.error('Please log in to book seats.')
      openSignIn()
      return
    }

    setSubmitting(true)
    try {
      const token = await getToken()
      const data = await bookingApi.create({ showId: selectedSlot.showId, selectedSeats }, token)
      if (data?.success && data?.url) {
        toast.success('Seats locked for 10 min! Redirecting to payment...')
        window.location.assign(data.url)
        return
      }
      throw new Error(data?.message || 'Could not start payment session.')
    } catch (err) {
      toast.error(err.message || 'Booking failed. Please try again.')
      if (err.status === 409) fetchOccupiedSeats(selectedSlot.showId)
    } finally {
      setSubmitting(false)
    }
  }

  const totalPrice = selectedSlot?.showPrice
    ? (Math.round(selectedSlot.showPrice * 100) * selectedSeats.length) / 100
    : 0

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0c0806] text-[#faf6f0] pt-28">
        <Loading text="Loading auditorium..." subtitle="Preparing the 3D seating chart." />
      </main>
    )
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#0c0806] text-[#faf6f0] flex flex-col items-center justify-center text-center px-6 py-28 gap-4">
        <h1 className="ts-h2 text-3xl">Show unavailable</h1>
        <p className="text-[#b6aaa0]">{error}</p>
        <Link to={`/movie/${id}`} className="btn-light mt-2">
          Back to movie
        </Link>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#0c0806] text-[#faf6f0] pt-28 pb-20 px-5 md:px-10">
      <div className="max-w-7xl mx-auto">
        {/* Top bar */}
        <div className="flex flex-wrap items-end justify-between gap-6 mb-8">
          <div>
            <Link to={`/movie/${id}`} className="text-xs text-[#b6aaa0] hover:text-white transition">
              ← Back to film details
            </Link>
            <h1 className="ts-h2 text-3xl md:text-5xl mt-2">
              {movie ? movie.title : 'Select your seats'}
            </h1>
            <p className="text-sm text-[#b6aaa0] mt-1">
              Date: {date} · Max {MAX_SEATS} seats per transaction · Held for 10 minutes
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-full border border-white/15 bg-white/5">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                  viewMode === '3d' ? 'bg-white text-[#14100d]' : 'text-[#d4c8be] hover:text-white'
                }`}
              >
                <Box size={14} />
                3D Hall
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                  viewMode === '2d' ? 'bg-white text-[#14100d]' : 'text-[#d4c8be] hover:text-white'
                }`}
              >
                <Grid2X2 size={14} />
                2D Map
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar: timings + summary */}
          <aside className="lg:col-span-3 flex flex-col gap-4">
            <div className="rounded-2xl border border-white/12 bg-[#140f0c] p-5">
              <h2 className="text-sm font-semibold text-white mb-3">Showtimes</h2>
              <div className="flex flex-col gap-2">
                {slots.length > 0 ? (
                  slots.map((slot) => (
                    <button
                      key={slot.showId}
                      type="button"
                      onClick={() => handleSelectSlot(slot)}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-sm font-medium cursor-pointer transition ${
                        selectedSlot?.showId === slot.showId
                          ? 'border-[#e85a1c] bg-[#e85a1c] text-white'
                          : 'border-white/10 bg-white/5 text-[#d4c8be] hover:border-white/25'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Clock size={14} />
                        {slot.label}
                      </span>
                      <span className="tabular-nums text-xs opacity-90">
                        {currency}
                        {slot.showPrice}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="text-sm text-[#b6aaa0]">No timings for this date.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#140f0c] p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between text-xs text-[#b6aaa0]">
                <span>Legend</span>
                <span className="tabular-nums">{occupiedSeats.length} taken</span>
              </div>
              <div className="flex flex-col gap-2 text-xs text-[#d4c8be]">
                <span className="flex items-center gap-2.5">
                  <span className="w-4 h-3.5 rounded-[4px] bg-[#3b312b] border border-white/15" /> Available
                </span>
                <span className="flex items-center gap-2.5">
                  <span className="w-4 h-3.5 rounded-[4px] bg-[#e85a1c]" /> Selected
                </span>
                <span className="flex items-center gap-2.5">
                  <span className="w-4 h-3.5 rounded-[4px] bg-[#1b1715] border border-white/10" /> Booked / Held
                </span>
              </div>

              <div className="pt-3 border-t border-white/10 flex flex-col gap-2 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-[#b6aaa0]">Seats ({selectedSeats.length}/{MAX_SEATS})</span>
                  <span className="font-semibold text-right truncate max-w-[140px]">
                    {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None'}
                  </span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[#b6aaa0]">Total</span>
                  <strong className="text-2xl font-bold tabular-nums text-white">
                    {currency}
                    {totalPrice.toFixed(2)}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                className="btn-primary w-full mt-1"
                onClick={handleCheckout}
                disabled={submitting || !selectedSlot || selectedSeats.length === 0}
              >
                {submitting ? (
                  'Locking seats...'
                ) : (
                  <>
                    Proceed to payment
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </aside>

          {/* Main 3D / 2D stage */}
          <section className="lg:col-span-9 flex flex-col gap-4 min-w-0">
            {viewMode === '3d' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex flex-wrap gap-1.5">
                    {PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setCameraPreset(p.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition ${
                          cameraPreset === p.id
                            ? 'bg-white text-[#14100d] border-white'
                            : 'border-white/15 text-[#d4c8be] hover:border-white/30'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                <CinemaHall3D
                  backdropUrl={movie ? imageUrl(movie.backdrop_path || movie.poster_path, 'w1280') : null}
                  selectedSeats={selectedSeats}
                  occupiedSeats={occupiedSeats}
                  onToggleSeat={toggleSeat}
                  cameraPreset={cameraPreset}
                  onUnsupported={() => setViewMode('2d')}
                />
              </>
            ) : (
              <div className="rounded-2xl border border-white/12 bg-[#140f0c] p-6 overflow-x-auto custom-scrollbar">
                <div className="flex flex-col items-center mb-6">
                  <div className="w-3/4 max-w-md h-2 rounded-full bg-gradient-to-r from-transparent via-[#ff9460] to-transparent" />
                  <p className="text-[11px] tracking-[0.25em] text-[#b6aaa0] mt-2">SCREEN SIDE</p>
                </div>

                <div className="seat-map-2d">
                  <div className="flex flex-col items-center gap-2">
                    {['A', 'B'].map((row) => (
                      <div key={row} className="seat-row">
                        <span className="seat-row__label">{row}</span>
                        {Array.from({ length: 9 }, (_, index) => {
                          const seatId = `${row}${index + 1}`
                          return (
                            <Seat
                              key={seatId}
                              id={seatId}
                              isSelected={selectedSeats.includes(seatId)}
                              isBooked={occupiedSeats.includes(seatId)}
                              onToggle={() => toggleSeat(seatId)}
                            />
                          )
                        })}
                      </div>
                    ))}
                    <SeatNumbers start={1} end={9} indent />
                  </div>

                  <div className="flex gap-8 mt-4">
                    <div className="flex flex-col gap-2">
                      {leftRows.map((row) => (
                        <SeatRow
                          key={`${row}-left`}
                          row={row}
                          start={1}
                          end={9}
                          showLabel
                          selectedSeats={selectedSeats}
                          occupiedSeats={occupiedSeats}
                          onToggleSeat={toggleSeat}
                        />
                      ))}
                      <SeatNumbers start={1} end={9} />
                    </div>
                    <div className="flex flex-col gap-2">
                      {leftRows.map((row) => (
                        <SeatRow
                          key={`${row}-right`}
                          row={row}
                          start={10}
                          end={18}
                          showLabel={false}
                          selectedSeats={selectedSeats}
                          occupiedSeats={occupiedSeats}
                          onToggleSeat={toggleSeat}
                        />
                      ))}
                      <SeatNumbers showSpacer={false} start={10} end={18} />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}

export default SeatLayout
