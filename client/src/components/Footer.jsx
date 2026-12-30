import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'

const Footer = () => {
  const year = new Date().getFullYear()

  return (
    <footer className="site-footer">
      <div className="site-footer__grid">
        <div className="site-footer__brand">
          <img src={assets.logo} alt="QuickShow" />
          <p>
            Discover now-playing and upcoming movies, find nearby theatres, pick your
            preferred seats, and book tickets securely with instant confirmation.
          </p>

          <div className="store-badges">
            <Link to="/movies" aria-label="Browse Movies">
              <img src={assets.googlePlay} alt="Google Play" />
            </Link>
            <Link to="/movies" aria-label="Explore Showtimes">
              <img src={assets.appStore} alt="App Store" />
            </Link>
          </div>
        </div>

        <div className="site-footer__links">
          <h3>Explore</h3>
          <Link to="/">Home</Link>
          <Link to="/movies">Movies</Link>
          <Link to="/theatres">Theatres</Link>
          <Link to="/releases">Upcoming Releases</Link>
          <Link to="/my-bookings">My Bookings</Link>
        </div>

        <div className="site-footer__contact">
          <h3>Support</h3>
          <Link to="/favourite">Saved Favourites</Link>
          <a href="mailto:support@quickshow.app">support@quickshow.app</a>
        </div>
      </div>

      <p className="site-footer__copyright">
        Copyright {year} &copy; QuickShow. All Rights Reserved.
      </p>
    </footer>
  )
}

export default Footer
