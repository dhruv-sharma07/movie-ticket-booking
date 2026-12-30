import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, MapPin, Phone, Star } from 'lucide-react'
import { theatreApi } from '../lib/api'
import Loading from '../components/Loading'

const THEATRE_IMAGES = [
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1595769816263-9b910be24d5f?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1585647347384-2593bc35786b?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1507924538820-ede94a04019d?q=80&w=1200&auto=format&fit=crop',
]

const Theatres = () => {
  const [theatres, setTheatres] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchNearbyTheatres = useCallback(async (lat, lng) => {
    try {
      const data = await theatreApi.getNearby(lat, lng)
      setTheatres(data.theatres || [])
      setError(null)
    } catch (err) {
      console.error('[Theatres]', err.message)
      setError(err.message || 'Could not load nearby theatres right now.')
    } finally {
      setLoading(false)
    }
  }, [])

  const locateAndLoad = useCallback(() => {
    setLoading(true)
    setError(null)

    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.')
      setLoading(false)
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => fetchNearbyTheatres(position.coords.latitude, position.coords.longitude),
      (geoErr) => {
        setError(
          geoErr.code === 1
            ? 'Location permission was denied. Enable location access to find theatres within 20 km.'
            : 'Unable to determine your location. Please try again.'
        )
        setLoading(false)
      },
      { timeout: 10000 }
    )
  }, [fetchNearbyTheatres])

  useEffect(() => {
    let active = true
    if (!navigator.geolocation) {
      Promise.resolve().then(() => {
        if (!active) return
        setError('Geolocation is not supported by your browser.')
        setLoading(false)
      })
      return () => {
        active = false
      }
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (active) fetchNearbyTheatres(position.coords.latitude, position.coords.longitude)
      },
      (geoErr) => {
        if (!active) return
        setError(
          geoErr.code === 1
            ? 'Location permission was denied. Enable location access to find theatres within 20 km.'
            : 'Unable to determine your location. Please try again.'
        )
        setLoading(false)
      },
      { timeout: 10000 }
    )

    return () => {
      active = false
    }
  }, [fetchNearbyTheatres])

  return (
    <main className="min-h-[80svh] bg-[var(--paper)] text-[var(--ink)] pt-32 pb-24 px-5 md:px-10">
      <section className="max-w-7xl mx-auto">
        <div className="mb-12 flex flex-col gap-3 max-w-2xl">
          <h1 className="ts-display text-4xl md:text-6xl">Nearby theatres</h1>
          <p className="text-[#6e635a] text-base md:text-lg">
            Cinemas within 20 km of your location via Geoapify Places.
          </p>
        </div>

        {loading ? (
          <Loading text="Finding nearby theatres..." subtitle="Checking cinemas within 20 km." />
        ) : error ? (
          <div className="rounded-2xl border border-[var(--line)] bg-white p-14 text-center flex flex-col items-center gap-4">
            <p className="text-[#494039] max-w-md">{error}</p>
            <button type="button" className="btn-dark" onClick={locateAndLoad}>
              Try again
            </button>
          </div>
        ) : theatres.length === 0 ? (
          <div className="rounded-2xl border border-[var(--line)] bg-white p-14 text-center text-[#6e635a]">
            No theatres found within 20 km of your location.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {theatres.slice(0, 12).map((theater, index) => (
              <article key={theater.fsq_id || index} className="film-card">
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#1a1410]">
                  <img
                    src={THEATRE_IMAGES[index % THEATRE_IMAGES.length]}
                    alt={theater.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex flex-col gap-3 flex-1 justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-lg font-semibold leading-snug">{theater.name}</h2>
                      {theater.rating != null && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums shrink-0 mt-1">
                          <Star size={12} fill="#e85a1c" className="text-[#e85a1c]" />
                          {theater.rating}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#6e635a] mt-2 flex items-start gap-1.5">
                      <MapPin size={15} className="shrink-0 mt-0.5 text-[#e85a1c]" />
                      <span>{theater.location?.formatted_address}</span>
                    </p>
                    <p className="text-xs font-medium text-[#494039] mt-2 tabular-nums">
                      {(theater.distance / 1000).toFixed(1)} km away
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(theater.name)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-dark flex-1"
                    >
                      Directions
                      <ExternalLink size={14} />
                    </a>
                    {theater.tel && (
                      <a href={`tel:${theater.tel}`} className="btn-ghost-light">
                        <Phone size={14} />
                        Call
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

export default Theatres
