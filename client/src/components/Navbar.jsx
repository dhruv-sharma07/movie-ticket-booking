import { MenuIcon, Search, TicketPlus, XIcon } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'
import { assets } from '../assets/assets'
import { useState, useEffect, useMemo } from 'react'
import { useClerk, UserButton, useUser } from '@clerk/react'
import { useAppContext } from '../context/Appcontext'
import { showApi } from '../lib/api'
import { imageUrl } from '../lib/imageUrl'

const navItems = [
  { label: 'Home', to: '/' },
  { label: 'Movies', to: '/movies' },
  { label: 'Theatres', to: '/theatres' },
  { label: 'Releases', to: '/releases' },
  { label: 'Favourite', to: '/favourite' },
]

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [catalog, setCatalog] = useState([])
  const { user } = useUser()
  const { openSignIn } = useClerk()
  const { shows, isAdmin } = useAppContext()
  const navigate = useNavigate()
  const [showNavbar, setShowNavbar] = useState(true)

  useEffect(() => {
    let lastScrollY = window.scrollY
    const handleScroll = () => {
      if (window.scrollY > lastScrollY && window.scrollY > 80) {
        setShowNavbar(false)
      } else {
        setShowNavbar(true)
      }
      lastScrollY = window.scrollY
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Fetch now-playing movies lazily when search modal opens
  useEffect(() => {
    if (!searchOpen) return
    let cancelled = false
    showApi
      .getPublicNowPlaying()
      .then((data) => {
        if (!cancelled && data.success) {
          setCatalog(data.movies || [])
        }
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
      <header className={`site-navbar ${showNavbar ? 'show' : 'hide'}`}>
        <NavLink to="/" className="site-navbar__logo" aria-label="QuickShow home">
          <img src={assets.logo} alt="QuickShow" />
        </NavLink>

        <nav
          className={`
            ${
              isOpen
                ? 'h-[100vh] w-[100vw] fixed inset-0 bg-black/90 backdrop-blur-md text-white flex flex-col items-center justify-center gap-6 z-50 transition-all duration-300'
                : 'hidden'
            }
            md:flex md:static md:bg-transparent md:text-inherit
          `}
          aria-label="Primary navigation"
        >
          {isOpen && (
            <XIcon
              className="md:hidden absolute top-6 right-6 w-8 h-8 cursor-pointer"
              onClick={() => setIsOpen(false)}
            />
          )}
          {navItems.map((item) => (
            <NavLink
              onClick={() => {
                window.scrollTo(0, 0)
                setIsOpen(false)
              }}
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `site-navbar__link${isActive ? ' is-active' : ''} ${isOpen ? 'text-2xl' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
          {isAdmin && (
            <NavLink
              onClick={() => setIsOpen(false)}
              to="/admin/dashboard"
              className={({ isActive }) =>
                `site-navbar__link${isActive ? ' is-active' : ''} ${isOpen ? 'text-2xl' : ''}`
              }
            >
              Admin
            </NavLink>
          )}
        </nav>

        <div className="site-navbar__actions">
          <button
            className="icon-button"
            type="button"
            aria-label="Search movies"
            onClick={() => setSearchOpen(true)}
          >
            <Search size={20} />
          </button>
          {!user ? (
            <button
              onClick={openSignIn}
              className="primary-button primary-button--login"
              type="button"
            >
              Log In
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
          <MenuIcon
            className="md:hidden w-7 h-7 cursor-pointer ml-2"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
          />
        </div>
      </header>

      {searchOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-start justify-center pt-24 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#0f172a] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/10 pb-3">
              <Search size={18} className="text-zinc-400" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search movies by title or genre..."
                className="w-full bg-transparent text-white placeholder-zinc-500 outline-none text-base"
              />
              <button
                type="button"
                aria-label="Close search"
                className="text-zinc-400 hover:text-white"
                onClick={() => setSearchOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>
            <div className="mt-4 max-h-80 overflow-y-auto flex flex-col gap-2">
              {searchResults.length > 0 ? (
                searchResults.map((movie) => (
                  <button
                    key={movie._id}
                    type="button"
                    onClick={() => handleSelectMovie(movie._id)}
                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 text-left transition"
                  >
                    <img
                      src={imageUrl(movie.poster_path || movie.backdrop_path) || ''}
                      alt={movie.title}
                      className="w-12 h-16 rounded-lg object-cover bg-zinc-800"
                    />
                    <div>
                      <p className="font-semibold text-white">{movie.title}</p>
                      <p className="text-xs text-zinc-400">
                        {Array.isArray(movie.genres)
                          ? movie.genres.slice(0, 3).map((g) => g.name).join(', ')
                          : ''}
                      </p>
                    </div>
                  </button>
                ))
              ) : (
                <p className="text-center text-zinc-400 py-8">No matching movies found.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default Navbar
