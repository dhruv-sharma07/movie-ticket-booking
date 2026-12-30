import { createContext, useState, useEffect, useContext, useCallback } from 'react'
import axios from 'axios'
import { useAuth, useClerk, useUser } from '@clerk/react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import { API_ORIGIN, adminApi, showApi, userApi } from '../lib/api'
import { dummyShowsData } from '../assets/assets'

const AppContext = createContext()
// eslint-disable-next-line react-refresh/only-export-components
export const HAS_CLERK = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY)

axios.defaults.baseURL = API_ORIGIN

/**
 * Full live provider backed by Clerk + Express API (used when VITE_CLERK_PUBLISHABLE_KEY is set).
 */
export const ClerkAppProvider = ({ children }) => {
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminLoading, setAdminLoading] = useState(true)
  const [favouriteMovies, setFavouriteMovies] = useState([])
  const [shows, setShows] = useState([])
  const [refreshKey, setRefreshKey] = useState(0)

  const { user, isLoaded } = useUser()
  const { getToken } = useAuth()
  const { openSignIn } = useClerk()
  const navigate = useNavigate()
  const currency = import.meta.env.VITE_CURRENCY_SYMBOL ?? '$'

  const triggerRefresh = useCallback(() => setRefreshKey((prev) => prev + 1), [])

  const fetchIsAdmin = useCallback(async () => {
    setAdminLoading(true)
    try {
      const token = await getToken()
      const data = await adminApi.isAdmin(token)
      setIsAdmin(Boolean(data.isAdmin))
    } catch (error) {
      setIsAdmin(false)
      if (error.status !== 401 && error.status !== 403) {
        console.error('fetchIsAdmin failed:', error)
      }
    } finally {
      setAdminLoading(false)
    }
  }, [getToken])

  const fetchShows = useCallback(async () => {
    try {
      const data = await showApi.getAll()
      if (data.success) {
        setShows(data.shows || [])
      } else {
        toast.error(data.message || 'Failed to load shows')
      }
    } catch (error) {
      console.error('fetchShows failed:', error)
    }
  }, [])

  const fetchFavouriteMovies = useCallback(async () => {
    try {
      const token = await getToken()
      const data = await userApi.getFavourites(token)
      if (data.success) {
        setFavouriteMovies(data.movies || [])
      }
    } catch (error) {
      if (error.status !== 401) {
        console.error('fetchFavourites failed:', error)
      }
    }
  }, [getToken])

  useEffect(() => {
    let active = true
    showApi
      .getAll()
      .then((data) => {
        if (!active) return
        if (data.success) {
          setShows(data.shows || [])
        } else {
          toast.error(data.message || 'Failed to load shows')
        }
      })
      .catch((error) => {
        console.error('fetchShows failed:', error)
      })
    return () => {
      active = false
    }
  }, [refreshKey])

  useEffect(() => {
    if (!isLoaded) return
    let active = true
    if (!user) {
      Promise.resolve().then(() => {
        if (!active) return
        setIsAdmin(false)
        setAdminLoading(false)
        setFavouriteMovies([])
      })
      return () => {
        active = false
      }
    }

    ;(async () => {
      setAdminLoading(true)
      try {
        const token = await getToken()
        const [adminRes, favRes] = await Promise.allSettled([
          adminApi.isAdmin(token),
          userApi.getFavourites(token),
        ])
        if (!active) return
        if (adminRes.status === 'fulfilled') {
          setIsAdmin(Boolean(adminRes.value.isAdmin))
        } else {
          setIsAdmin(false)
        }
        if (favRes.status === 'fulfilled' && favRes.value.success) {
          setFavouriteMovies(favRes.value.movies || [])
        }
      } catch (error) {
        if (active) setIsAdmin(false)
        console.error('User sync failed:', error)
      } finally {
        if (active) setAdminLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [user, isLoaded, getToken])

  const value = {
    axios,
    currency,
    hasClerk: true,
    isPreviewMode: false,
    fetchIsAdmin,
    fetchShows,
    user,
    isLoaded,
    getToken,
    openSignIn,
    navigate,
    isAdmin,
    adminLoading,
    shows,
    favouriteMovies,
    fetchFavouriteMovies,
    triggerRefresh,
    refreshKey,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

/**
 * Safe read-only UI preview provider used ONLY when VITE_CLERK_PUBLISHABLE_KEY is not set.
 * Does NOT bypass auth or admin access: user remains signed out and isAdmin remains false.
 */
export const PreviewAppProvider = ({ children }) => {
  const navigate = useNavigate()
  const currency = import.meta.env.VITE_CURRENCY_SYMBOL ?? '$'
  const [shows] = useState(() => dummyShowsData)

  const openSignIn = useCallback(() => {
    toast('Preview mode: add VITE_CLERK_PUBLISHABLE_KEY to client/.env for live sign-in.')
  }, [])

  const noop = useCallback(async () => null, [])

  const value = {
    axios,
    currency,
    hasClerk: false,
    isPreviewMode: true,
    fetchIsAdmin: noop,
    fetchShows: noop,
    user: null,
    isLoaded: true,
    getToken: noop,
    openSignIn,
    navigate,
    isAdmin: false,
    adminLoading: false,
    shows,
    favouriteMovies: [],
    fetchFavouriteMovies: noop,
    triggerRefresh: () => {},
    refreshKey: 0,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export const AppProvider = HAS_CLERK ? ClerkAppProvider : PreviewAppProvider

// eslint-disable-next-line react-refresh/only-export-components
export const useAppContext = () => useContext(AppContext)
