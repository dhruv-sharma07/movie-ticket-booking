const { clerkClient } = require('@clerk/express')

const getAuthenticatedUserId = (req) => {
  try {
    const auth = typeof req.auth === 'function' ? req.auth() : req.auth
    return auth?.userId || null
  } catch {
    return null
  }
}

const protectUser = (req, res, next) => {
  const userId = getAuthenticatedUserId(req)
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Authentication required.' })
  }
  req.userId = userId
  return next()
}

const protectAdmin = async (req, res, next) => {
  try {
    const userId = getAuthenticatedUserId(req)
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' })
    }

    const user = await clerkClient.users.getUser(userId)
    if (user?.publicMetadata?.role === 'admin') {
      req.userId = userId
      return next()
    }

    return res.status(403).json({ success: false, message: 'Forbidden: admin access required.' })
  } catch (err) {
    console.error('[protectAdmin]', err.message)
    return res.status(401).json({ success: false, message: 'Unauthorized.' })
  }
}

module.exports = { protectUser, protectAdmin, getAuthenticatedUserId }
