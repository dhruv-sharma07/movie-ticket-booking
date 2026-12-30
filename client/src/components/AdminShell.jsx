import { Link, NavLink } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { assets } from '../assets/assets'
import { useAppContext } from '../context/Appcontext'
import BackgroundGlow from './BackgroundGlow'

const adminNavItems = [
  { label: 'Dashboard', to: '/admin/dashboard' },
  { label: 'Add Shows', to: '/admin/add-shows' },
  { label: 'List Shows', to: '/admin/list-shows' },
  { label: 'List Bookings', to: '/admin/list-bookings' },
]

const AdminShell = ({ title, subtitle, children }) => {
  const { user } = useAppContext()
  const displayName =
    user?.fullName ||
    user?.firstName ||
    user?.primaryEmailAddress?.emailAddress ||
    'Administrator'
  const avatarUrl = user?.imageUrl || assets.profile

  return (
    <div className="admin-shell">
      <BackgroundGlow />

      <aside className="admin-sidebar">
        <div className="admin-sidebar__brand">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white transition">
            <ArrowLeft size={16} />
            Back to Site
          </Link>
        </div>

        <div className="admin-sidebar__profile">
          <img
            src={avatarUrl}
            alt={displayName}
            className="relative w-20 h-20 rounded-full border-2 border-pink-500 object-cover"
          />
          <div>
            <strong className="block text-2xl font-bold text-white">{displayName}</strong>
            <p className="font-bold">Administrator</p>
          </div>
        </div>

        <nav className="admin-sidebar__nav">
          {adminNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `admin-sidebar__link${isActive ? ' is-active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="admin-main">
        <header className="admin-header">
          <div className="mb-10 flex flex-col gap-5">
            <p className="text-sm uppercase tracking-[0.4em] text-pink-500 font-bold mb-3">
              ADMIN DASHBOARD
            </p>

            <h1 className="text-5xl md:text-6xl font-black bg-gradient-to-r from-white via-pink-200 to-pink-500 bg-clip-text text-transparent tracking-tight">
              {title}
            </h1>
          </div>
          {subtitle && <p className="admin-header__subtitle">{subtitle}</p>}
        </header>

        <section className="admin-body">{children}</section>
      </div>
    </div>
  )
}

export default AdminShell
