import { createContext, useState, useEffect, useContext, useCallback } from 'react'
import axios from 'axios'
import { useAuth, useUser } from '@clerk/react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import { API_ORIGIN, adminApi, showApi, userApi } from '../lib/api'

const AppContext = createContext()

axios.defaults.baseURL = API_ORIGIN

export const AppProvider = ({ children }) => {
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminLoading, setAdminLoading] = useState(true)
  const [favouriteMovies, setFavouriteMovies] = useState([])
  const [shows, setShows] = useState([])
  const [refreshKey, setRefreshKey] = useState(0)

  const { user, isLoaded } = useUser()
  const { getToken } = useAuth()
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
    fetchIsAdmin,
    fetchShows,
    user,
    isLoaded,
    getToken,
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

// eslint-disable-next-line react-refresh/only-export-components
export const useAppContext = () => useContext(AppContext)
