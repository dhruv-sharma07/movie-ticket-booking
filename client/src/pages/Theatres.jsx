import { useCallback, useEffect, useState } from 'react'
import { MapPin, Star, Phone } from 'lucide-react'
import { theatreApi } from '../lib/api'
import Loading from '../components/Loading'

const THEATRE_IMAGES = [
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1595769816263-9b910be24d5f?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1513106580091-1d82408b8cd6?w=600&auto=format&fit=crop&q=60',
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1585647347384-2593bc35786b?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1485095329183-d0797cdc5676?q=80&w=870&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1507924538820-ede94a04019d?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1478720568477-152d9b164e26?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1616530940355-351fabd9524b?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1505775561242-727b7fba20f0?q=80&w=1600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1559583109-3e7968136c99?q=80&w=1600&auto=format&fit=crop',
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
      (position) => {
        fetchNearbyTheatres(position.coords.latitude, position.coords.longitude)
      },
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
        if (active) {
          fetchNearbyTheatres(position.coords.latitude, position.coords.longitude)
        }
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

  if (loading) {
    return (
      <Loading
        text="🍿 Loading Nearby Theatres..."
        subtitle="Fetching the best theatres around your location."
      />
    )
  }

  return (
    <main className="theatres-page">
      <section className="content-section">
        <div className="section-header">
          <h1 className="h-20 text-4xl md:text-5xl font-black bg-gradient-to-r from-red-500 via-pink-500 to-yellow-400 bg-clip-text text-transparent tracking-tight mb-8">
            🍿 Nearby Theatres
          </h1>
        </div>

        {error ? (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-4">
            <p className="text-zinc-300 max-w-md">{error}</p>
            <button type="button" className="primary-button primary-button--small" onClick={locateAndLoad}>
              Try Again
            </button>
          </div>
        ) : theatres.length === 0 ? (
          <p className="text-center text-zinc-400 py-20">No theatres found within 20 km of your location.</p>
        ) : (
          <div className="theatres-grid">
            {theatres.slice(0, 12).map((theater, index) => (
              <article key={theater.fsq_id || index} className="theater-card hover:-translate-y-1 transition duration-300">
                <img
                  src={THEATRE_IMAGES[index % THEATRE_IMAGES.length]}
                  alt={theater.name}
                  className="theater-card__image"
                  loading="lazy"
                />

                <div className="theater-card__body">
                  <h3>{theater.name}</h3>

                  <p className="theater-card__location">
                    <MapPin size={14} />
                    {theater.location?.formatted_address}
                  </p>

                  <p className="theater-card__distance">{(theater.distance / 1000).toFixed(1)} km away</p>

                  {theater.rating != null && (
                    <div className="theater-card__rating">
                      <Star size={14} fill="currentColor" />
                      {theater.rating}
                    </div>
                  )}

                  <div className="theater-card__actions">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(theater.name)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="primary-button primary-button--small"
                    >
                      Directions
                    </a>

                    {theater.tel && (
                      <a href={`tel:${theater.tel}`} className="secondary-button secondary-button--small">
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
