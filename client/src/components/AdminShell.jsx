import { Link, NavLink } from 'react-router-dom'
import { ArrowLeft, CalendarPlus, Film, LayoutDashboard, Ticket } from 'lucide-react'
import { assets } from '../assets/assets'
import { useAppContext } from '../context/Appcontext'

const adminNavItems = [
  { label: 'Overview', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Add Shows', to: '/admin/add-shows', icon: CalendarPlus },
  { label: 'Shows', to: '/admin/list-shows', icon: Film },
  { label: 'Bookings', to: '/admin/list-bookings', icon: Ticket },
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
      <aside className="admin-sidebar">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-[#b6aaa0] hover:text-white transition">
            <ArrowLeft size={16} />
            Back to site
          </Link>
        </div>

        <div className="admin-sidebar__profile">
          <img
            src={avatarUrl}
            alt={displayName}
            className="w-11 h-11 rounded-full object-cover border border-white/15"
          />
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-white truncate">{displayName}</strong>
            <p className="text-xs text-[#b6aaa0]">Admin workspace</p>
          </div>
        </div>

        <nav className="admin-sidebar__nav" aria-label="Admin navigation">
          {adminNavItems.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `admin-sidebar__link${isActive ? ' is-active' : ''}`}
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="admin-main">
        <header className="mb-8 flex flex-col gap-2 border-b border-white/10 pb-6">
          <h1 className="ts-h2 text-3xl md:text-4xl text-white">{title}</h1>
          {subtitle && <p className="text-sm text-[#b6aaa0]">{subtitle}</p>}
        </header>
        {children}
      </main>
    </div>
  )
}

export default AdminShell
