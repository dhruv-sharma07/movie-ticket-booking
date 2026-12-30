/**
 * Safely resolve a TMDB image path and upgrade size for crisp 4K / Retina displays.
 * Valid TMDB sizes: 'w300', 'w500', 'w780', 'w1280', 'original'.
 */
export const imageUrl = (path, size = 'w780') => {
  if (!path) return null
  if (path.startsWith('http')) {
    if (path.includes('image.tmdb.org/t/p/')) {
      return path.replace(/\/t\/p\/[^/]+\//, `/t/p/${size}/`)
    }
    return path
  }
  return `https://image.tmdb.org/t/p/${size}${path}`
}
