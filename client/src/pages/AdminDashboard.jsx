import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Film, Star, Users, Wallet } from 'lucide-react'
import AdminShell from '../components/AdminShell'
import { dateFormat } from '../lib/dateFormat'
import { adminApi } from '../lib/api'
import { useAppContext } from '../context/Appcontext'
import { imageUrl } from '../lib/imageUrl'
import Loading from '../components/Loading'

const AdminDashboard = () => {
  const { getToken, refreshKey, currency } = useAppContext()

  const [dashboardData, setDashboardData] = useState({
    totalBookings: 0,
    totalRevenue: 0,
    totalUser: 0,
    activeShowsCount: 0,
    activeMoviesCount: 0,
    activeShows: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getToken()
      const res = await adminApi.getDashboard(token)
      if (res.success) setDashboardData(res.dashboardData)
      else setError(res.message || 'Failed to load dashboard data.')
    } catch (err) {
      setError(err.message || 'Could not connect to server.')
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const token = await getToken()
        const res = await adminApi.getDashboard(token)
        if (!active) return
        if (res.success) {
          setDashboardData(res.dashboardData)
          setError(null)
        } else {
          setError(res.message || 'Failed to load dashboard data.')
        }
      } catch (err) {
        if (!active) return
        setError(err.message || 'Could not connect to server.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [getToken, refreshKey])

  const cards = [
    { label: 'Paid bookings', value: dashboardData.totalBookings, icon: Users },
    {
      label: 'Verified revenue',
      value: `${currency}${Number(dashboardData.totalRevenue || 0).toFixed(2)}`,
      icon: Wallet,
    },
    {
      label: 'Active movies',
      value: dashboardData.activeMoviesCount ?? dashboardData.activeShows.length,
      icon: Film,
    },
    { label: 'Registered users', value: dashboardData.totalUser, icon: Star },
  ]

  return (
    <AdminShell title="Overview" subtitle="Confirmed bookings, verified revenue, and live upcoming showtimes.">
      {loading ? (
        <Loading text="Loading overview..." subtitle="Fetching live stats." />
      ) : error ? (
        <div className="admin-empty-state">
          <p>{error}</p>
          <button className="btn-light" type="button" onClick={fetchDashboard}>
            Retry
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          <div className="admin-kpi-grid">
            {cards.map(({ label, value, icon: Icon }) => (
              <article key={label} className="admin-kpi-card">
                <div className="flex items-center justify-between text-[#b6aaa0] text-xs">
                  <span>{label}</span>
                  <Icon size={15} className="text-[#ff9460]" />
                </div>
                <strong className="text-3xl font-bold tracking-tight tabular-nums text-white">{value}</strong>
              </article>
            ))}
          </div>

          <section className="admin-panel">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl font-semibold">
                  Active shows ({dashboardData.activeShowsCount ?? dashboardData.activeShows.length})
                </h2>
                <p className="text-xs text-[#b6aaa0] mt-1">Upcoming screenings currently open for booking.</p>
              </div>
              <Link to="/admin/add-shows" className="btn-primary !min-h-[38px] !px-4 !text-xs">
                Add show
                <ArrowRight size={14} />
              </Link>
            </div>

            {dashboardData.activeShows.length === 0 ? (
              <p className="text-sm text-[#b6aaa0] py-8 text-center">No active shows scheduled yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {dashboardData.activeShows
                  .filter((show) => show.movie)
                  .map((show) => (
                    <article key={show._id} className="film-card film-card--dark">
                      <div className="aspect-[16/10] w-full overflow-hidden bg-[#1e1510]">
                        <img
                          src={imageUrl(show.movie.backdrop_path || show.movie.poster_path, 'w780') || ''}
                          alt={show.movie.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-semibold text-white line-clamp-1">{show.movie.title}</p>
                          <strong className="text-sm font-bold text-[#ff9460] tabular-nums shrink-0">
                            {currency}
                            {show.showPrice}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between text-xs text-[#b6aaa0]">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Star size={12} fill="#e85a1c" className="text-[#e85a1c]" />
                            {Number(show.movie.vote_average || 0).toFixed(1)}
                          </span>
                          <span className="truncate ml-2">{dateFormat(show.showDateTime)}</span>
                        </div>
                      </div>
                    </article>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AdminShell>
  )
}

export default AdminDashboard
