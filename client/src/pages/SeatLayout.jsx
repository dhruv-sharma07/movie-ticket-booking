import { ArrowRight, Clock } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useClerk } from '@clerk/react'
import toast from 'react-hot-toast'
import { showApi, bookingApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'

const leftRows = ['C', 'D', 'E', 'F', 'G']
const MAX_SEATS = 10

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
    <div className="seat-row seat-row--numbers">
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
  const { openSignIn } = useClerk()
  const { user, getToken, currency } = useAppContext()

  const [movie, setMovie] = useState(null)
  const [slots, setSlots] = useState([])
  const [selectedSlotId, setSelectedSlotId] = useState(null)
  const [selectedSeats, setSelectedSeats] = useState([])
  const [occupiedSeats, setOccupiedSeats] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const selectedSlot = slots.find((s) => s.showId === selectedSlotId) || null

  useEffect(() => {
    let cancelled = false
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
            setSelectedSlotId(null)
            setSelectedSeats([])
            setOccupiedSeats([])
            setError(null)
          } else {
            setError('Movie not found or no active shows for this date.')
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.warn('[SeatLayout] Backend unreachable.', err.message)
          setError(err.message || 'Could not load show details. Please try again later.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchShow()
    return () => {
      cancelled = true
    }
  }, [id, date])

  const fetchOccupiedSeats = useCallback(async (showId) => {
    if (!showId) return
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
  }, [])

  const handleSelectSlot = (slot) => {
    setSelectedSlotId(slot.showId)
    setSelectedSeats([])
    fetchOccupiedSeats(slot.showId)
  }

  const toggleSeat = (seatId) => {
    if (occupiedSeats.includes(seatId)) return
    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((s) => s !== seatId)
      }
      if (prev.length >= MAX_SEATS) {
        toast.error(`You can select up to ${MAX_SEATS} seats per booking.`)
        return prev
      }
      return [...prev, seatId]
    })
  }

  const handleCheckout = async () => {
    if (!selectedSlot?.showId) {
      toast.error('Please select a show timing.')
      return
    }
    if (selectedSeats.length === 0) {
      toast.error('Please select at least one seat.')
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
        window.location.href = data.url
        return
      }
      throw new Error(data?.message || 'Could not start payment session.')
    } catch (err) {
      console.error('[SeatLayout] Booking failed:', err)
      toast.error(err.message || 'Booking failed. Please try again.')
      if (err.status === 409) {
        // Refresh seat map immediately if another user grabbed the seat concurrently
        fetchOccupiedSeats(selectedSlot.showId)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const totalPrice = selectedSlot?.showPrice
    ? (Math.round(selectedSlot.showPrice * 100) * selectedSeats.length) / 100
    : 0

  if (loading) {
    return (
      <main className="seat-layout-page">
        <div className="flex justify-center items-center min-h-[60vh]">
          <p>Loading seat layout…</p>
        </div>
      </main>
    )
  }

  if (error) {
    return (
      <main className="seat-layout-page">
        <div className="flex justify-center items-center min-h-[60vh]">
          <div className="text-center">
            <h2 className="text-2xl font-bold mb-4">Show Unavailable</h2>
            <p className="mb-6">{error}</p>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="seat-layout-page">
      <aside className="timing-panel">
        <h2>Available Timings</h2>
        <div className="timing-list">
          {slots.length > 0 ? (
            slots.map((slot) => (
              <button
                key={slot.showId}
                type="button"
                className={`timing-button${selectedSlot?.showId === slot.showId ? ' is-active' : ''}`}
                onClick={() => handleSelectSlot(slot)}
              >
                <Clock size={16} />
                <span>{slot.label}</span>
                {slot.showPrice > 0 && (
                  <small className="ml-auto opacity-80">
                    {currency}
                    {slot.showPrice}
                  </small>
                )}
              </button>
            ))
          ) : (
            <p>No timings available for this date.</p>
          )}
        </div>
      </aside>

      <section className="seat-selection">
        <h1>{movie ? `Select seats for ${movie.title}` : 'Select Your Seat'}</h1>

        <div className="screen-wrap">
          <div className="screen-arc" />
          <p>SCREEN SIDE</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 mb-4 text-xs text-zinc-300">
          <span className="flex items-center gap-2">
            <span className="w-4 h-4 rounded border border-white/30 inline-block" /> Available
          </span>
          <span className="flex items-center gap-2">
            <span className="w-4 h-4 rounded bg-pink-500 inline-block" /> Selected
          </span>
          <span className="flex items-center gap-2">
            <span className="w-4 h-4 rounded bg-white/15 opacity-50 inline-block" /> Booked / Held
          </span>
        </div>

        <div className="seat-map-scroll scrollbar-thin scrollbar-thumb-rounded scrollbar-thumb-gray-400 scrollbar-track-gray-100">
          <div className="seat-map">
            <div className="premium-rows">
              {['A', 'B'].map((row) => (
                <div key={row} className="seat-row seat-row--compact">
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

            <div className="standard-rows">
              <div className="standard-rows__labels"> </div>
              <div className="standard-rows__block">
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
              <div className="standard-rows__block">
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

        {selectedSeats.length > 0 && (
          <div className="mt-4 mb-2 px-5 py-3 rounded-xl bg-white/5 border border-white/10 text-sm text-zinc-200 flex flex-wrap items-center justify-center gap-4">
            <span>
              Seats: <strong>{selectedSeats.join(', ')}</strong> ({selectedSeats.length}/{MAX_SEATS})
            </span>
            {selectedSlot?.showPrice > 0 && (
              <span>
                Total: <strong>{currency}{totalPrice.toFixed(2)}</strong>
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          className="primary-button checkout-button"
          onClick={handleCheckout}
          disabled={submitting || !selectedSlot || selectedSeats.length === 0}
        >
          {submitting ? (
            'Booking...'
          ) : (
            <>
              Proceed to checkout
              <ArrowRight size={18} />
            </>
          )}
        </button>
      </section>
    </main>
  )
}

export default SeatLayout
