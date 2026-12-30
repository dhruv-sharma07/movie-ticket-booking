import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Loading from './components/Loading'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Movies from './pages/Movies'
import Theatres from './pages/Theatres'
import Releases from './pages/Releases'
import MovieDetails from './pages/MovieDetails'
import SeatLayout from './pages/SeatLayout'
import MyBookings from './pages/MyBookings'
import AdminDashboard from './pages/AdminDashboard'
import AddShows from './pages/AddShows'
import ListShows from './pages/ListShows'
import ListBookings from './pages/ListBookings'
import Favourite from './pages/Favourite'
import { useAppContext, HAS_CLERK } from './context/Appcontext'
import { SignIn } from '@clerk/react'

const AdminRoute = ({ children }) => {
  const { user, isLoaded, isAdmin, adminLoading } = useAppContext()

  if (!HAS_CLERK) {
    return (
      <main className="min-h-screen bg-[#0c0806] text-[#faf6f0] flex flex-col items-center justify-center text-center px-6 gap-4">
        <h1 className="ts-h2 text-3xl">Admin access locked in preview mode</h1>
        <p className="text-[#b6aaa0] max-w-md text-sm">
          Configure Clerk and backend environment variables in <code>client/.env</code> and <code>server/.env</code> to sign in as an administrator.
        </p>
        <Link to="/" className="btn-light mt-2">
          Back to home
        </Link>
      </main>
    )
  }

  if (!isLoaded || (user && adminLoading)) {
    return <Loading text="Verifying access..." subtitle="Checking administrator permissions." />
  }

  if (!user) {
    return (
      <div className="min-h-screen flex justify-center items-center">
        <SignIn fallbackRedirectUrl="/admin/dashboard" />
      </div>
    )
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />
  }

  return children
}

const NotFound = () => (
  <main className="min-h-[75vh] bg-[#0c0806] flex flex-col items-center justify-center text-center px-6 py-28 gap-4">
    <h1 className="ts-display text-7xl text-[#e85a1c]">404</h1>
    <h2 className="text-2xl font-bold text-[#faf6f0]">Page not found</h2>
    <p className="text-[#b6aaa0] max-w-md text-sm">
      The page you are looking for does not exist or may have moved.
    </p>
    <Link to="/" className="btn-light mt-2">
      Back to home
    </Link>
  </main>
)

const App = () => {
  const isAdminRoute = useLocation().pathname.startsWith('/admin')

  return (
    <>
      {isAdminRoute ? null : <Navbar />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/movies" element={<Movies />} />
        <Route path="/theatres" element={<Theatres />} />
        <Route path="/releases" element={<Releases />} />
        <Route path="/movie/:id" element={<MovieDetails />} />
        <Route path="/movies/:id/:date" element={<SeatLayout />} />
        <Route path="/my-bookings" element={<MyBookings />} />
        <Route path="/favourite" element={<Favourite />} />
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <Navigate to="/admin/dashboard" replace />
            </AdminRoute>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <AdminRoute>
              <AdminDashboard />
            </AdminRoute>
          }
        />
        <Route
          path="/admin/add-shows"
          element={
            <AdminRoute>
              <AddShows />
            </AdminRoute>
          }
        />
        <Route
          path="/admin/list-shows"
          element={
            <AdminRoute>
              <ListShows />
            </AdminRoute>
          }
        />
        <Route
          path="/admin/list-bookings"
          element={
            <AdminRoute>
              <ListBookings />
            </AdminRoute>
          }
        />
        <Route
          path="/admin/*"
          element={
            <AdminRoute>
              <Navigate to="/admin/dashboard" replace />
            </AdminRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
      {isAdminRoute ? null : <Footer />}
    </>
  )
}

export default App
