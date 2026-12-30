import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'

const WORDMARK = 'QuickShow'.split('')

const Footer = () => {
  const year = new Date().getFullYear()
  const markRef = useRef(null)
  const [markVisible, setMarkVisible] = useState(false)

  useEffect(() => {
    const el = markRef.current
    if (!el) return undefined
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMarkVisible(true)
          io.disconnect()
        }
      },
      { threshold: 0.15 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <footer className="bg-[#0c0806] text-[#faf6f0] pt-20 pb-8 px-6 md:px-12 border-t border-white/10">
      <div className="max-w-7xl mx-auto flex flex-col gap-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 items-start">
          <div className="md:col-span-6 flex flex-col gap-5">
            <h2 className="ts-h2 text-3xl md:text-4xl max-w-md">
              Book the room, not just a seat number.
            </h2>
            <p className="text-[#b6aaa0] text-base max-w-md leading-relaxed">
              Live showtimes, interactive 3D auditorium preview, atomic 10-minute seat holds, and Stripe Checkout.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/movies" className="btn-light" onClick={() => window.scrollTo(0, 0)}>
                Browse movies
                <ArrowUpRight size={16} />
              </Link>
              <Link to="/theatres" className="btn-ghost-dark" onClick={() => window.scrollTo(0, 0)}>
                Nearby theatres
              </Link>
            </div>
          </div>

          <div className="md:col-span-3 flex flex-col gap-3 text-sm">
            <p className="font-semibold text-white mb-1">Explore</p>
            <Link to="/movies" className="text-[#b6aaa0] hover:text-white transition" onClick={() => window.scrollTo(0, 0)}>Movies</Link>
            <Link to="/releases" className="text-[#b6aaa0] hover:text-white transition" onClick={() => window.scrollTo(0, 0)}>Upcoming releases</Link>
            <Link to="/theatres" className="text-[#b6aaa0] hover:text-white transition" onClick={() => window.scrollTo(0, 0)}>Nearby theatres</Link>
            <Link to="/favourite" className="text-[#b6aaa0] hover:text-white transition" onClick={() => window.scrollTo(0, 0)}>Favourites</Link>
          </div>

          <div className="md:col-span-3 flex flex-col gap-3 text-sm">
            <p className="font-semibold text-white mb-1">Account</p>
            <Link to="/my-bookings" className="text-[#b6aaa0] hover:text-white transition" onClick={() => window.scrollTo(0, 0)}>My bookings</Link>
            <Link to="/admin/dashboard" className="text-[#b6aaa0] hover:text-white transition">Admin console</Link>
            <a href="mailto:support@quickshow.app" className="text-[#b6aaa0] hover:text-white transition">support@quickshow.app</a>
          </div>
        </div>

        <div className="pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-[#9c8f85]">
          <p>&copy; {year} QuickShow. Built with React, Three.js, Express, MongoDB, Clerk, Stripe &amp; Inngest.</p>
          <p>Movie metadata provided by TMDB.</p>
        </div>

        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          ref={markRef}
          className={`footer-wordmark cursor-pointer bg-transparent border-0 p-0 ${markVisible ? 'is-visible' : ''}`}
        >
          {WORDMARK.map((char, idx) => (
            <span key={`${char}-${idx}`} style={{ transitionDelay: `${idx * 38}ms` }}>
              {char}
            </span>
          ))}
        </button>
      </div>
    </footer>
  )
}

export default Footer
