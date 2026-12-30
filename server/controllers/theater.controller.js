const axios = require('axios')

const GEOAPIFY_BASE = 'https://api.geoapify.com/v2/places'

// GET /api/theatres/nearby?lat=...&lng=...
const getNearbyTheatres = async (req, res) => {
  try {
    if (!process.env.GEOAPIFY_API_KEY) {
      return res.status(503).json({
        success: false,
        message: 'Nearby theatres service is not configured.',
        theatres: [],
      })
    }

    const { lat, lng } = req.query

    if (lat === undefined || lng === undefined || lat === '' || lng === '') {
      return res.status(400).json({ success: false, message: 'lat and lng query parameters are required.' })
    }

    const userLat = parseFloat(lat)
    const userLng = parseFloat(lng)

    if (
      Number.isNaN(userLat) ||
      Number.isNaN(userLng) ||
      userLat < -90 ||
      userLat > 90 ||
      userLng < -180 ||
      userLng > 180
    ) {
      return res.status(400).json({ success: false, message: 'lat and lng must be valid coordinates.' })
    }

    const response = await axios.get(GEOAPIFY_BASE, {
      timeout: 10000,
      params: {
        categories: 'entertainment.cinema',
        filter: `circle:${userLng},${userLat},20000`, // 20 km radius
        bias: `proximity:${userLng},${userLat}`,
        limit: 20,
        apiKey: process.env.GEOAPIFY_API_KEY,
      },
    })

    const theatres = (response.data.features || []).map((feature) => {
      const props = feature.properties || {}
      return {
        fsq_id: props.place_id,
        name: props.name || 'Unknown Theatre',
        location: {
          formatted_address:
            props.formatted || props.address_line1 || props.address_line2 || '',
        },
        distance: props.distance || 0,
        rating: props.rating ?? null,
        tel: props.contact?.phone || null,
      }
    })

    return res.json({ success: true, theatres })
  } catch (error) {
    console.error('Geoapify API error:', error.response?.data || error.message)
    return res.status(502).json({ success: false, message: 'Failed to fetch nearby theatres.' })
  }
}

module.exports = { getNearbyTheatres }
