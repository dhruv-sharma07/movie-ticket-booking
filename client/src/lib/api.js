// ---------------------------------------------------------------------------
// API utility — single source of truth for base URL & fetch wrappers
// ---------------------------------------------------------------------------

const normalizeApiBase = () => {
  const raw = (import.meta.env.VITE_API_URL || import.meta.env.VITE_BASE_URL || 'http://localhost:3000')
    .trim()
    .replace(/\/+$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

export const API_BASE_URL = normalizeApiBase()
export const API_ORIGIN = API_BASE_URL.replace(/\/api$/, '')

export async function apiFetch(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`
  const { headers, ...restOptions } = options

  const res = await fetch(url, {
    ...restOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(headers ?? {}),
    },
  })

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const error = new Error(body.message || body.err || `Request failed (${res.status})`)
    error.status = res.status
    error.data = body
    throw error
  }

  return res.json()
}

export const api = {
  get: (endpoint, options) => apiFetch(endpoint, { method: 'GET', ...options }),
  post: (endpoint, data, options) =>
    apiFetch(endpoint, { method: 'POST', body: JSON.stringify(data), ...options }),
  put: (endpoint, data, options) =>
    apiFetch(endpoint, { method: 'PUT', body: JSON.stringify(data), ...options }),
  patch: (endpoint, data, options) =>
    apiFetch(endpoint, { method: 'PATCH', body: JSON.stringify(data), ...options }),
  delete: (endpoint, options) => apiFetch(endpoint, { method: 'DELETE', ...options }),
}

const authHeaders = (token) => (token ? { Authorization: `Bearer ${token}` } : {})

// ---------------------------------------------------------------------------
// Admin endpoints (require Clerk admin token)
// ---------------------------------------------------------------------------
export const adminApi = {
  isAdmin: (token) => api.get('/admin/is-admin', { headers: authHeaders(token) }),
  getDashboard: (token) => api.get('/admin/dashboard', { headers: authHeaders(token) }),
  getShows: (token) => api.get('/admin/all-shows', { headers: authHeaders(token) }),
  getBookings: (token, status = 'all') =>
    api.get(`/admin/all-bookings?status=${encodeURIComponent(status)}`, {
      headers: authHeaders(token),
    }),
  getNowPlayingMovies: (token) => api.get('/shows/nowplaying', { headers: authHeaders(token) }),
  /**
   * POST /api/shows/add
   * Body: { movieId: string, showsInput: string[] (UTC ISO timestamps), showPrice: number }
   */
  createShow: (data, token) => api.post('/shows/add', data, { headers: authHeaders(token) }),
  deleteShow: (showId, token) => api.delete(`/shows/${showId}`, { headers: authHeaders(token) }),
}

// ---------------------------------------------------------------------------
// Public show endpoints
// ---------------------------------------------------------------------------
export const showApi = {
  getAll: () => api.get('/shows/all'),
  getSingle: (movieId) => api.get(`/shows/${movieId}`),
  getPublicNowPlaying: () => api.get('/shows/public/nowplaying'),
  getPublicUpcoming: () => api.get('/shows/public/upcoming'),
  getPublicTrailers: () => api.get('/shows/public/trailers'),
  getTrailerByMovie: (movieId) => api.get(`/shows/public/trailers/${movieId}`),
}

// ---------------------------------------------------------------------------
// Booking endpoints
// ---------------------------------------------------------------------------
export const bookingApi = {
  getOccupiedSeats: (showId) => api.get(`/booking/seats/${showId}`),
  create: (data, token) => api.post('/booking/create', data, { headers: authHeaders(token) }),
  pay: (bookingId, token) => api.post(`/booking/pay/${bookingId}`, {}, { headers: authHeaders(token) }),
  verifySession: (sessionId, token) =>
    api.get(`/booking/verify/${encodeURIComponent(sessionId)}`, { headers: authHeaders(token) }),
  cancel: (bookingId, token) =>
    api.post(`/booking/cancel/${bookingId}`, {}, { headers: authHeaders(token) }),
}

// ---------------------------------------------------------------------------
// User endpoints
// ---------------------------------------------------------------------------
export const userApi = {
  getBookings: (token) => api.get('/user/bookings', { headers: authHeaders(token) }),
  toggleFavourite: (movieId, token) =>
    api.post('/user/update-favourite', { movieId }, { headers: authHeaders(token) }),
  getFavourites: (token) => api.get('/user/favourites', { headers: authHeaders(token) }),
}

// ---------------------------------------------------------------------------
// Theatre endpoints
// ---------------------------------------------------------------------------
export const theatreApi = {
  getNearby: (lat, lng) =>
    api.get(`/theatres/nearby?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`),
}

export default api
