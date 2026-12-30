import { Film, MenuIcon, Search, TicketPlus, XIcon } from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useState, useEffect, useMemo } from 'react'
import { useClerk, UserButton, useUser } from '@clerk/react'
import { useAppContext } from '../context/Appcontext'
import { showApi } from '../lib/api'
import { imageUrl } from '../lib/imageUrl'

const navItems = [
  { label: 'Movies', to: '/movies' },
  { label: 'Theatres', to: '/theatres' },
  { label: 'Releases', to: '/releases' },
  { label: 'Favourites', to: '/favourite' },
]

const LIGHT_PAGES = ['/movies', '/releases', '/theatres', '/favourite']

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [catalog, setCatalog] = useState([])
  const [showNavbar, setShowNavbar] = useState(true)
  const [isLightSurface, setIsLightSurface] = useState(false)

  const { user } = useUser()
  const { openSignIn } = useClerk()
  const { shows, isAdmin } = useAppContext()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  // Adapt capsule tint to the surface underneath (tasteskill.dev signature)
  useEffect(() => {
    const updateSurface = () => {
      if (LIGHT_PAGES.includes(pathname)) {
        setIsLightSurface(true)
        return
      }
      if (pathname === '/') {
        const y = window.scrollY
        const docH = document.documentElement.scrollHeight
        const inPaperBand = y > 680 && y < docH - 1800
        setIsLightSurface(inPaperBand)
        return
      }
      setIsLightSurface(false)
    }

    let lastY = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      setShowNavbar(y < 120 || y < lastY)
      lastY = y
      updateSurface()
    }

    updateSurface()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', updateSurface)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', updateSurface)
    }
  }, [pathname])

  useEffect(() => {
    if (!searchOpen) return
    let cancelled = false
    showApi
      .getPublicNowPlaying()
      .then((data) => {
        if (!cancelled && data.success) setCatalog(data.movies || [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [searchOpen])

  const searchResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    const merged = new Map()
    ;[...shows, ...catalog].forEach((movie) => {
      if (movie?._id && !merged.has(String(movie._id))) {
        merged.set(String(movie._id), movie)
      }
    })
    const allMovies = Array.from(merged.values())
    if (!trimmed) return allMovies.slice(0, 6)
    return allMovies
      .filter((movie) => {
        const title = (movie.title || '').toLowerCase()
        const genres = Array.isArray(movie.genres)
          ? movie.genres.map((g) => g.name).join(' ').toLowerCase()
          : ''
        return title.includes(trimmed) || genres.includes(trimmed)
      })
      .slice(0, 8)
  }, [query, shows, catalog])

  const handleSelectMovie = (movieId) => {
    setSearchOpen(false)
    setQuery('')
    navigate(`/movie/${movieId}`)
    window.scrollTo(0, 0)
  }

  return (
    <>
      <div className={`qs-nav-wrap ${showNavbar ? '' : 'is-hidden'}`}>
        <header className={`qs-nav ${isLightSurface ? 'is-light' : ''}`}>
          <NavLink
            to="/"
            className="qs-nav__brand"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <span className="qs-nav__mark" aria-hidden="true">
              <Film size={15} strokeWidth={2.2} />
            </span>
            <span>QuickShow</span>
          </NavLink>

          <nav className="qs-nav__links hidden md:flex" aria-label="Primary navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => window.scrollTo(0, 0)}
                className={({ isActive }) => `qs-nav__link${isActive ? ' is-active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
            {isAdmin && (
              <NavLink
                to="/admin/dashboard"
                className={({ isActive }) => `qs-nav__link${isActive ? ' is-active' : ''}`}
              >
                Admin
              </NavLink>
            )}
          </nav>

          <div className="qs-nav__actions">
            <button
              className="qs-nav__icon-btn"
              type="button"
              aria-label="Search movies"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={17} />
            </button>

            {!user ? (
              <button onClick={openSignIn} className="qs-nav__cta" type="button">
                Log in
              </button>
            ) : (
              <UserButton>
                <UserButton.MenuItems>
                  <UserButton.Action
                    label="My Bookings"
                    labelIcon={<TicketPlus width={15} />}
                    onClick={() => navigate('/my-bookings')}
                  />
                </UserButton.MenuItems>
              </UserButton>
            )}

            <button
              type="button"
              className="qs-nav__icon-btn md:hidden"
              onClick={() => setIsOpen(true)}
              aria-label="Open menu"
            >
              <MenuIcon size={18} />
            </button>
          </div>
        </header>
      </div>

      {/* Mobile Menu Sheet */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[80] bg-[#0c0806]/95 backdrop-blur-md text-[#faf6f0] flex flex-col justify-center items-center gap-6 p-8"
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            aria-label="Close menu"
            className="absolute top-6 right-6 p-2 rounded-full border border-white/15"
            onClick={() => setIsOpen(false)}
          >
            <XIcon size={20} />
          </button>
          <NavLink
            to="/"
            onClick={() => {
              setIsOpen(false)
              window.scrollTo(0, 0)
            }}
            className="text-3xl font-bold tracking-tight"
          >
            Home
          </NavLink>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => {
                setIsOpen(false)
                window.scrollTo(0, 0)
              }}
              className="text-3xl font-bold tracking-tight text-[#b6aaa0] hover:text-white transition"
            >
              {item.label}
            </NavLink>
          ))}
          {isAdmin && (
            <NavLink
              to="/admin/dashboard"
              onClick={() => setIsOpen(false)}
              className="text-2xl font-semibold text-[#ff9460]"
            >
              Admin
            </NavLink>
          )}
        </div>
      )}

      {/* Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-start justify-center pt-24 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#140f0c] p-5 shadow-2xl text-[#faf6f0]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/10 pb-3">
              <Search size={18} className="text-[#b6aaa0]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search movies by title or genre..."
                className="w-full bg-transparent text-white placeholder-[#85786f] outline-none text-base"
              />
              <button
                type="button"
                aria-label="Close search"
                className="text-[#b6aaa0] hover:text-white"
                onClick={() => setSearchOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>
            <div className="mt-4 max-h-80 overflow-y-auto flex flex-col gap-1.5 custom-scrollbar">
              {searchResults.length > 0 ? (
                searchResults.map((movie) => (
                  <button
                    key={movie._id}
                    type="button"
                    onClick={() => handleSelectMovie(movie._id)}
                    className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/8 text-left transition"
                  >
                    <img
                      src={imageUrl(movie.poster_path || movie.backdrop_path, 'w300') || ''}
                      alt={movie.title}
                      className="w-11 h-16 rounded-lg object-cover bg-[#1e1510]"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{movie.title}</p>
                      <p className="text-xs text-[#b6aaa0] truncate">
                        {Array.isArray(movie.genres)
                          ? movie.genres.slice(0, 3).map((g) => g.name).join(', ')
                          : ''}
                      </p>
                    </div>
                  </button>
                ))
              ) : (
                <p className="text-center text-[#b6aaa0] py-8 text-sm">No matching movies found.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default Navbar
