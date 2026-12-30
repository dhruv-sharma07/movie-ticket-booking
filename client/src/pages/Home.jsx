import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Clock, MapPin, Play, ShieldCheck, Star } from 'lucide-react'
import { useAppContext } from '../context/Appcontext'
import { showApi } from '../lib/api'
import { dummyShowsData, dummyTrailers } from '../assets/assets'
import { imageUrl } from '../lib/imageUrl'
import CinemaStage3D from '../components/CinemaStage3D'
import Reveal from '../components/Reveal'

const formatRuntime = (runtime) => {
  if (!runtime) return ''
  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

const RegCorners = () => (
  <>
    <span className="reg-cross top-3 left-3" aria-hidden="true" />
    <span className="reg-cross top-3 right-3" aria-hidden="true" />
    <span className="reg-cross bottom-3 left-3" aria-hidden="true" />
    <span className="reg-cross bottom-3 right-3" aria-hidden="true" />
  </>
)

const EditorialMovieCard = ({ movie }) => {
  const year = movie.release_date ? new Date(movie.release_date).getFullYear() : ''
  const genres = Array.isArray(movie.genres) ? movie.genres.slice(0, 2).map((g) => g.name).join(', ') : ''
  const rating = Number(movie.vote_average) ? Number(movie.vote_average).toFixed(1) : null
  const runtime = formatRuntime(movie.runtime)

  return (
    <Link
      to={`/movie/${movie._id}`}
      onClick={() => window.scrollTo(0, 0)}
      className="film-card group"
    >
      <div className="m-zoom aspect-[16/10] w-full bg-[#1a1410]">
        <img
          src={imageUrl(movie.backdrop_path || movie.poster_path, 'w780') || ''}
          alt={movie.title}
          loading="lazy"
          className="w-full h-full object-cover"
        />
      </div>
      <div className="p-5 flex flex-col gap-2 flex-1 justify-between">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[17px] font-semibold tracking-tight text-[#14100d] leading-snug line-clamp-1">
              {movie.title}
            </h3>
            {rating && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#14100d] tabular-nums shrink-0 mt-1">
                <Star size={12} fill="#e85a1c" className="text-[#e85a1c]" />
                {rating}
              </span>
            )}
          </div>
          <p className="text-sm text-[#6e635a] mt-1">
            {[year, genres, runtime].filter(Boolean).join(' · ')}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-medium text-[#e85a1c] pt-2">
          Book seats
          <ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  )
}

const Home = () => {
  const { shows, isPreviewMode } = useAppContext()
  const [nowPlaying, setNowPlaying] = useState([])
  const [upcoming, setUpcoming] = useState([])
  const [trailers, setTrailers] = useState([])
  const [activeHeroIdx, setActiveHeroIdx] = useState(0)
  const [activeTrailerIdx, setActiveTrailerIdx] = useState(0)
  const [previewAngle, setPreviewAngle] = useState('Center')

  const liftRef = useRef(null)
  const finaleRef = useRef(null)

  useEffect(() => {
    let active = true
    if (isPreviewMode) {
      Promise.resolve().then(() => {
        if (!active) return
        setNowPlaying(dummyShowsData)
        setUpcoming(dummyShowsData.slice().reverse())
        setTrailers(
          dummyTrailers.map((t, idx) => ({
            ...t,
            image: imageUrl(dummyShowsData[idx]?.backdrop_path || dummyShowsData[idx]?.poster_path, 'w780') || t.image,
            title: dummyShowsData[idx]?.title || `Trailer ${idx + 1}`,
            embedUrl: t.videoUrl.replace('watch?v=', 'embed/'),
          }))
        )
      })
      return () => {
        active = false
      }
    }
    Promise.allSettled([
      showApi.getPublicNowPlaying(),
      showApi.getPublicUpcoming(),
      showApi.getPublicTrailers(),
    ]).then(([np, up, tr]) => {
      if (!active) return
      if (np.status === 'fulfilled' && np.value.success) setNowPlaying(np.value.movies || [])
      if (up.status === 'fulfilled' && up.value.success) setUpcoming(up.value.movies || [])
      if (tr.status === 'fulfilled' && tr.value.success) setTrailers(tr.value.trailers || [])
    })
    return () => {
      active = false
    }
  }, [isPreviewMode])

  // Lightweight scroll-driven progress for CSS 3D perspective lift & pinned finale
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    let raf = 0
    const update = () => {
      raf = 0
      const vh = window.innerHeight || 1
      if (liftRef.current) {
        const r = liftRef.current.getBoundingClientRect()
        const p = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.92)))
        liftRef.current.style.setProperty('--lift-p', p.toFixed(4))
      }
      if (finaleRef.current) {
        const r = finaleRef.current.getBoundingClientRect()
        const total = Math.max(1, r.height - vh)
        const p = Math.max(0, Math.min(1, -r.top / total))
        const band = Math.sin(p * Math.PI)
        finaleRef.current.style.setProperty('--fin-p', p.toFixed(4))
        finaleRef.current.style.setProperty('--fin-band', band.toFixed(4))
      }
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  const movieList = shows.length > 0 ? shows : nowPlaying
  const featuredList = movieList.slice(0, 4)
  const heroMovie = featuredList[activeHeroIdx] || featuredList[0] || null
  const activeTrailer = trailers[activeTrailerIdx] || trailers[0] || null
  const heroBackdrop = heroMovie ? imageUrl(heroMovie.backdrop_path || heroMovie.poster_path, 'w1280') : null

  return (
    <main className="w-full overflow-x-clip">
      {/* ------------------------------------------------------------------ */}
      {/* 1. DARK ESPRESSO -> BURNT-AMBER HERO WITH 3D CURVED CINEMA STAGE    */}
      {/* ------------------------------------------------------------------ */}
      <section className="hero-espresso pt-28 md:pt-36 pb-20 px-5 md:px-10 text-[#faf6f0]">
        <div className="max-w-6xl mx-auto flex flex-col items-center text-center">
          <h1 className="ts-display text-[clamp(2.8rem,7vw,5.6rem)] max-w-4xl">
            {heroMovie ? heroMovie.title : 'Cinema seats, chosen in 3D.'}
          </h1>
          <p className="mt-6 text-base md:text-lg text-[#d4c8be] max-w-xl leading-relaxed line-clamp-2">
            {heroMovie?.overview ||
              'Inspect the curved auditorium from every row, lock seats atomically for 10 minutes, and pay securely via Stripe.'}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={heroMovie ? `/movie/${heroMovie._id}` : '/movies'}
              className="btn-light"
              onClick={() => window.scrollTo(0, 0)}
            >
              {heroMovie ? 'Book tickets' : 'Explore movies'}
              <ArrowRight size={16} />
            </Link>
            <a href="#screening-room" className="btn-ghost-dark">
              <Play size={14} fill="currentColor" />
              Watch trailers
            </a>
          </div>

          {/* Segmented movie switcher (tasteskill.dev hero tablist rhythm) */}
          {featuredList.length > 1 && (
            <div
              role="tablist"
              aria-label="Featured films"
              className="mt-12 inline-flex flex-wrap items-center justify-center gap-1 p-1.5 rounded-full border border-white/15 bg-black/35 backdrop-blur-md"
            >
              {featuredList.map((movie, idx) => (
                <button
                  key={movie._id}
                  role="tab"
                  aria-selected={idx === activeHeroIdx}
                  type="button"
                  onClick={() => setActiveHeroIdx(idx)}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition cursor-pointer ${
                    idx === activeHeroIdx
                      ? 'bg-white text-[#14100d]'
                      : 'text-[#d4c8be] hover:text-white'
                  }`}
                >
                  {movie.title.length > 18 ? `${movie.title.slice(0, 17)}…` : movie.title}
                </button>
              ))}
            </div>
          )}

          {/* Live lazy-loaded Three.js curved cinema stage */}
          <div className="hero-stage-shell mt-6 w-full max-w-5xl aspect-[16/9]">
            <CinemaStage3D backdropUrl={heroBackdrop} title={heroMovie?.title} />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 2. WARM PAPER — NOW SHOWING EDITORIAL GRID                          */}
      {/* ------------------------------------------------------------------ */}
      <section className="bg-[var(--paper)] text-[var(--ink)] py-24 px-5 md:px-10">
        <div className="max-w-7xl mx-auto">
          <Reveal className="flex flex-wrap items-end justify-between gap-6 mb-12">
            <div>
              <h2 className="ts-h2 text-4xl md:text-5xl">Now showing</h2>
              <p className="mt-3 text-[#6e635a] text-base max-w-lg">
                Pick a film playing today to inspect cast details, showtimes, and real-time seat availability.
              </p>
            </div>
            <Link to="/movies" className="btn-ghost-light" onClick={() => window.scrollTo(0, 0)}>
              All movies
              <ArrowUpRight size={16} />
            </Link>
          </Reveal>

          {movieList.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {movieList.slice(0, 8).map((movie) => (
                <EditorialMovieCard key={movie._id} movie={movie} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--line)] bg-white p-12 text-center text-[#6e635a]">
              No active showtimes yet. Add shows from the admin console to publish live screenings.
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 3. INSET DARK 3D AUDITORIUM SHOWCASE (scroll perspective lift)      */}
      {/* ------------------------------------------------------------------ */}
      <section className="bg-[var(--paper)] px-5 md:px-10 pb-24">
        <div
          ref={liftRef}
          className="lift-3d-stage max-w-7xl mx-auto rounded-[28px] bg-[#120b07] text-[#faf6f0] px-6 md:px-14 pt-16 pb-16 overflow-hidden border border-black/15"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 70% 55% at 50% 85%, rgba(232,90,28,0.44), transparent 68%)',
          }}
        >
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="ts-h2 text-4xl md:text-5xl">
              Preview the hall in 3D before you pay.
            </h2>
            <p className="mt-4 text-[#c8bbb0] text-base md:text-lg leading-relaxed">
              Orbit the 108-seat curved auditorium, switch between front, center, balcony, and screen POV, then click straight on the seat you want.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link
                to={heroMovie ? `/movie/${heroMovie._id}` : '/movies'}
                className="btn-light"
                onClick={() => window.scrollTo(0, 0)}
              >
                Choose a showtime
                <ArrowRight size={16} />
              </Link>
              <div className="inline-flex items-center p-1 rounded-full border border-white/15 bg-white/5">
                {['Front', 'Center', 'Balcony'].map((angle) => (
                  <button
                    key={angle}
                    type="button"
                    onClick={() => setPreviewAngle(angle)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition ${
                      previewAngle === angle ? 'bg-white text-[#14100d]' : 'text-[#c8bbb0] hover:text-white'
                    }`}
                  >
                    {angle}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lift-3d-card max-w-4xl mx-auto rounded-2xl border border-white/15 bg-[#0c0806] p-5 md:p-7 shadow-[0_40px_100px_rgba(0,0,0,0.65)]">
            <div className="flex items-center justify-between text-xs text-[#b6aaa0] pb-4 border-b border-white/10">
              <span>QuickShow Hall · 108 seats</span>
              <span>Camera: {previewAngle}</span>
            </div>
            <div
              className="mt-6 rounded-xl bg-[#150e0a] border border-white/10 py-10 px-4 flex flex-col items-center gap-5"
              style={{
                perspective: '900px',
              }}
            >
              <div
                className="w-3/4 h-2 rounded-full bg-gradient-to-r from-transparent via-[#ff9460] to-transparent opacity-90"
                aria-hidden="true"
              />
              <div
                className="flex flex-col items-center gap-2 transition-transform duration-500"
                style={{
                  transform:
                    previewAngle === 'Front'
                      ? 'rotateX(12deg) scale(1.06)'
                      : previewAngle === 'Balcony'
                        ? 'rotateX(48deg) scale(0.92)'
                        : 'rotateX(30deg) scale(1)',
                }}
              >
                {[9, 9, 14, 14, 14, 14, 14].map((count, rIdx) => (
                  <div key={rIdx} className="flex gap-1.5">
                    {Array.from({ length: count }).map((_, cIdx) => {
                      const isSel = rIdx === 3 && (cIdx === 6 || cIdx === 7)
                      const isOcc = (rIdx === 2 && cIdx === 4) || (rIdx === 4 && cIdx === 10)
                      return (
                        <span
                          key={cIdx}
                          className={`w-3.5 h-3.5 md:w-5 md:h-4 rounded-[4px] ${
                            isSel
                              ? 'bg-[#e85a1c]'
                              : isOcc
                                ? 'bg-white/12'
                                : 'bg-[#42362f]'
                          }`}
                        />
                      )
                    })}
                  </div>
                ))}
              </div>
              <p className="text-xs text-[#9c8f85]">
                Illustrative layout — open any active showtime to launch the interactive WebGL hall.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 4. ALTERNATING 50/50 FEATURE CARDS (tasteskill.dev editorial rhythm)*/}
      {/* ------------------------------------------------------------------ */}
      <section className="bg-[var(--paper)] text-[var(--ink)] px-5 md:px-10 pb-24">
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
          <Reveal className="grid grid-cols-1 lg:grid-cols-2 rounded-[24px] border border-[var(--line)] bg-white overflow-hidden">
            <div className="p-8 md:p-14 flex flex-col justify-center gap-4">
              <h3 className="ts-h2 text-3xl md:text-4xl">Atomic seat locking</h3>
              <p className="text-[#494039] text-base leading-relaxed max-w-md">
                Every checkout executes a conditional MongoDB update across all selected seats at once. Two people clicking the same seat cannot double-book it.
              </p>
              <div className="pt-2 flex items-center gap-4 text-sm text-[#6e635a]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={16} className="text-[#e85a1c]" />
                  Zero double bookings
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={16} className="text-[#e85a1c]" />
                  10-min hold timer
                </span>
              </div>
            </div>
            <div className="reg-frame min-h-[280px] p-8 md:p-12 bg-[#f5e3d6] text-[#5e2a12] flex items-center justify-center">
              <RegCorners />
              <div className="ring-backdrop" />
              <div className="relative w-full max-w-sm rounded-2xl bg-white border border-black/10 p-5 shadow-[0_20px_50px_rgba(20,16,13,0.12)] text-[#14100d]">
                <div className="flex items-center justify-between text-xs pb-3 border-b border-black/10">
                  <span className="font-semibold">Seat lock · D7, D8</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold tabular-nums">
                    09:42 left
                  </span>
                </div>
                <div className="mt-4 flex flex-col gap-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#6e635a]">Stripe session</span>
                    <span className="font-medium">Verified webhook</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6e635a]">Duplicate email guard</span>
                    <span className="font-medium text-emerald-700">Atomic flip</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6e635a]">Cancellation policy</span>
                    <span className="font-medium">Auto refund &gt; 2h</span>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>

          <Reveal className="grid grid-cols-1 lg:grid-cols-2 rounded-[24px] border border-[var(--line)] bg-white overflow-hidden">
            <div className="reg-frame order-2 lg:order-1 min-h-[280px] p-8 md:p-12 bg-[#160f0a] text-[#faf6f0] flex items-center justify-center">
              <RegCorners />
              <div className="ring-backdrop" />
              <div className="relative w-full max-w-sm rounded-2xl bg-[#1e1510] border border-white/12 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
                <div className="flex items-center justify-between text-xs text-[#b6aaa0] pb-3 border-b border-white/10">
                  <span>Cancellation &amp; Refunds</span>
                  <span className="text-[#ff9460] font-semibold">Live</span>
                </div>
                <div className="mt-4 flex flex-col gap-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[#d4c8be]">Hold expires unpaid</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/10">Seats released</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#d4c8be]">Paid cancel (&gt;2h)</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">Stripe refunded</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="order-1 lg:order-2 p-8 md:p-14 flex flex-col justify-center gap-4">
              <h3 className="ts-h2 text-3xl md:text-4xl">Real refunds, clean history</h3>
              <p className="text-[#494039] text-base leading-relaxed max-w-md">
                Unpaid holds expire cleanly with an auditable status instead of vanishing from records. Paid tickets cancelled before showtime trigger a Stripe refund automatically.
              </p>
              <div className="pt-2">
                <Link to="/my-bookings" className="btn-dark" onClick={() => window.scrollTo(0, 0)}>
                  Manage bookings
                  <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 5. SCREENING ROOM — TRAILERS                                        */}
      {/* ------------------------------------------------------------------ */}
      <section id="screening-room" className="bg-[var(--paper-soft)] text-[var(--ink)] py-24 px-5 md:px-10 border-t border-[var(--line)]">
        <div className="max-w-6xl mx-auto">
          <Reveal className="text-center max-w-xl mx-auto mb-12">
            <h2 className="ts-h2 text-4xl md:text-5xl">Trailers</h2>
            <p className="mt-3 text-[#6e635a] text-base">
              Preview official YouTube trailers without leaving the page.
            </p>
          </Reveal>

          {activeTrailer ? (
            <div className="flex flex-col gap-5">
              <div className="w-full aspect-video rounded-[22px] overflow-hidden bg-[#0c0806] border border-black/15 shadow-[0_24px_70px_rgba(20,16,13,0.18)]">
                <iframe
                  key={activeTrailer.videoUrl}
                  width="100%"
                  height="100%"
                  src={activeTrailer.embedUrl || activeTrailer.videoUrl.replace('watch?v=', 'embed/')}
                  title={activeTrailer.title || 'Trailer player'}
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {trailers.slice(0, 4).map((t, idx) => (
                  <button
                    key={t.videoUrl}
                    type="button"
                    onClick={() => setActiveTrailerIdx(idx)}
                    className={`group text-left rounded-xl overflow-hidden border transition cursor-pointer ${
                      idx === activeTrailerIdx
                        ? 'border-[#e85a1c] bg-white'
                        : 'border-[var(--line)] bg-white/70 hover:border-black/25'
                    }`}
                  >
                    <div className="aspect-video w-full overflow-hidden bg-[#1a1410]">
                      <img
                        src={t.image}
                        alt={t.title}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <p className="px-3 py-2 text-xs font-semibold truncate text-[#14100d]">{t.title}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-center text-[#6e635a] py-12">Trailers will appear once TMDB responds.</p>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 6. UPCOMING RELEASES SNAP GALLERY                                   */}
      {/* ------------------------------------------------------------------ */}
      {upcoming.length > 0 && (
        <section className="bg-[var(--paper)] text-[var(--ink)] py-24 px-5 md:px-10 border-t border-[var(--line)]">
          <div className="max-w-7xl mx-auto">
            <Reveal className="flex flex-wrap items-end justify-between gap-6 mb-10">
              <div>
                <h2 className="ts-h2 text-4xl md:text-5xl">Coming soon</h2>
                <p className="mt-3 text-[#6e635a] text-base">
                  Upcoming theatrical releases pulled live from TMDB.
                </p>
              </div>
              <Link to="/releases" className="btn-ghost-light" onClick={() => window.scrollTo(0, 0)}>
                View schedule
                <ArrowUpRight size={16} />
              </Link>
            </Reveal>

            <div className="flex gap-4 overflow-x-auto pb-4 no-scrollbar snap-x snap-mandatory">
              {upcoming.slice(0, 8).map((movie) => (
                <Link
                  key={movie._id}
                  to={`/movie/${movie._id}`}
                  onClick={() => window.scrollTo(0, 0)}
                  className="snap-start shrink-0 w-[240px] film-card group"
                >
                  <div className="m-zoom aspect-[2/3] w-full bg-[#1a1410]">
                    <img
                      src={imageUrl(movie.poster_path || movie.backdrop_path, 'w780') || ''}
                      alt={movie.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="text-[15px] font-semibold truncate">{movie.title}</h3>
                    <p className="text-xs text-[#6e635a] mt-1">{movie.release_date || 'Release date TBA'}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 7. NEARBY THEATRES BAND                                             */}
      {/* ------------------------------------------------------------------ */}
      <section className="bg-[var(--paper)] text-[var(--ink)] px-5 md:px-10 pb-24">
        <Reveal className="max-w-7xl mx-auto rounded-[24px] border border-[var(--line)] bg-white p-8 md:p-14 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-8">
            <h2 className="ts-h2 text-3xl md:text-4xl">Find a cinema near you</h2>
            <p className="mt-3 text-[#6e635a] text-base max-w-xl">
              Locate theatres within 20 km of your browser location using Geoapify, with instant Google Maps directions and direct calling.
            </p>
          </div>
          <div className="md:col-span-4 flex md:justify-end">
            <Link to="/theatres" className="btn-dark" onClick={() => window.scrollTo(0, 0)}>
              <MapPin size={16} />
              Open theatre map
            </Link>
          </div>
        </Reveal>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 8. PINNED SCROLL FINALE (tasteskill.dev horizon handoff to Footer)  */}
      {/* ------------------------------------------------------------------ */}
      <section ref={finaleRef} className="finale-track text-[#faf6f0]">
        <div className="finale-sticky px-6 text-center">
          <div className="max-w-4xl mx-auto">
            <h2 className="ts-display text-[clamp(2.8rem,7.2vw,6.2rem)]">
              <span className="finale-word">Pick your night.</span>
              <br />
              <span className="finale-word text-[#faf6f0]/90">Take the best seat.</span>
            </h2>
            <div className="mt-10 flex justify-center">
              <Link to="/movies" className="btn-light" onClick={() => window.scrollTo(0, 0)}>
                Explore showtimes
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export default Home
