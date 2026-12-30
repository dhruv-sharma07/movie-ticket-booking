const { Inngest } = require('inngest')
const usermodel = require('../models/user.model')
const bookingmodel = require('../models/booking.model')
const showModel = require('../models/show.model')
const { sendEmail } = require('../config/nodemailer')
const { escapeHtml, SEAT_HOLD_MINUTES } = require('../lib/validation')
const { expirePendingBookingAtomic } = require('../lib/bookingService')

const DISPLAY_TIMEZONE = process.env.DISPLAY_TIMEZONE || 'Asia/Kolkata'
const DISPLAY_LOCALE = process.env.DISPLAY_LOCALE || 'en-IN'
const EMAIL_BATCH_SIZE = 10

const formatDate = (value) =>
  new Date(value).toLocaleDateString(DISPLAY_LOCALE, { timeZone: DISPLAY_TIMEZONE })

const formatTime = (value) =>
  new Date(value).toLocaleTimeString(DISPLAY_LOCALE, {
    timeZone: DISPLAY_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
  })

const buildUserPayload = (data) => {
  const fullName = [data.first_name, data.last_name].filter(Boolean).join(' ').trim()
  const email = data.email_addresses?.[0]?.email_address || ''
  return {
    _id: data.id,
    email,
    name: fullName || email || 'QuickShow User',
    image: data.image_url || '',
  }
}

// Create a client to send and receive events
const inngest = new Inngest({ id: 'movie-ticket-booking' })

// Sync Clerk user creation (idempotent upsert for retried webhooks)
const syncUserCreation = inngest.createFunction(
  { id: 'sync-user-from-clerk', triggers: [{ event: 'clerk/user.created' }] },
  async ({ event }) => {
    const userData = buildUserPayload(event.data || {})
    if (!userData._id) return
    await usermodel.findByIdAndUpdate(userData._id, { $set: userData }, { upsert: true, new: true })
  }
)

// Sync Clerk user deletion
const syncUserDeletion = inngest.createFunction(
  { id: 'deleted-user-with-clerk', triggers: [{ event: 'clerk/user.deleted' }] },
  async ({ event }) => {
    const id = event.data?.id
    if (!id) return
    await usermodel.deleteOne({ _id: id })
  }
)

// Sync Clerk user updates
const syncUserUpdate = inngest.createFunction(
  { id: 'update-user-with-clerk', triggers: [{ event: 'clerk/user.updated' }] },
  async ({ event }) => {
    const userData = buildUserPayload(event.data || {})
    if (!userData._id) return
    await usermodel.findByIdAndUpdate(userData._id, { $set: userData }, { upsert: true })
  }
)

// Expire unpaid booking and release seats after SEAT_HOLD_MINUTES (10 min),
// while preserving the booking document as status: 'expired' and expiring Stripe session.
const releaseSeatsAndDeleteBooking = inngest.createFunction(
  {
    id: 'release-seats-delete-booking',
    triggers: [{ event: 'app/checkpayment' }],
  },
  async ({ event, step }) => {
    const expiryTime = new Date(Date.now() + SEAT_HOLD_MINUTES * 60 * 1000)
    await step.sleepUntil('wait-for-seat-hold-expiry', expiryTime)

    return step.run('expire-unpaid-booking', async () => {
      const bookingId = event.data?.bookingId
      if (!bookingId) return { expired: false }

      const expired = await expirePendingBookingAtomic(bookingId)
      return { expired: Boolean(expired), bookingId }
    })
  }
)

// Send confirmation email when a booking is paid
const sendBookingConfirmationEmail = inngest.createFunction(
  {
    id: 'send-booking-confirmation-email',
    triggers: [{ event: 'app/show.booked' }],
  },
  async ({ event, step }) => {
    const { bookingId } = event.data || {}
    if (!bookingId) return

    await step.run('send-confirmation-email', async () => {
      const booking = await bookingmodel
        .findById(bookingId)
        .populate({
          path: 'show',
          populate: { path: 'movie', model: 'movie' },
        })
        .populate('user')

      if (!booking || !booking.isPaid || !booking.user || !booking.show || !booking.show.movie) {
        return { skipped: true }
      }

      const safeUserName = escapeHtml(booking.user.name)
      const safeMovieTitle = escapeHtml(booking.show.movie.title)
      const safeSeats = escapeHtml((booking.bookedSeats || []).join(', '))
      const safeBookingId = escapeHtml(booking._id)
      const currency = escapeHtml((booking.currency || 'usd').toUpperCase())
      const amount = escapeHtml(Number(booking.amount || 0).toFixed(2))

      await sendEmail({
        to: booking.user.email,
        subject: `Booking Confirmed: "${booking.show.movie.title}"`,
        body: `<div style="margin:0;padding:0;background:#f4f4f4;font-family:Arial,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center" style="padding:40px 0;">
          <table width="600" cellpadding="0" cellspacing="0"
            style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
            <tr>
              <td align="center" style="background:linear-gradient(135deg,#E50914,#B20710);padding:30px;">
                <h1 style="color:#ffffff;margin:0;">🎬 QuickShow</h1>
                <p style="color:#f8d7da;margin-top:8px;">Your movie booking is confirmed!</p>
              </td>
            </tr>
            <tr>
              <td style="padding:30px;">
                <h2 style="color:#333;margin-top:0;">Hi ${safeUserName},</h2>
                <p style="color:#555;font-size:16px;line-height:1.6;">
                  Thank you for booking with QuickShow. Your tickets have been successfully confirmed.
                </p>
                <table width="100%" cellpadding="0" cellspacing="0"
                  style="background:#fafafa;border:1px solid #eeeeee;border-radius:10px;padding:20px;margin-top:20px;">
                  <tr>
                    <td>
                      <h3 style="margin:0;color:#E50914;">${safeMovieTitle}</h3>
                      <p style="margin:10px 0;color:#555;"><strong>Date:</strong> ${formatDate(booking.show.showDateTime)}</p>
                      <p style="margin:10px 0;color:#555;"><strong>Time:</strong> ${formatTime(booking.show.showDateTime)}</p>
                      <p style="margin:10px 0;color:#555;"><strong>Seats:</strong> ${safeSeats}</p>
                      <p style="margin:10px 0;color:#555;"><strong>Total Paid:</strong> ${currency} ${amount}</p>
                      <p style="margin:10px 0;color:#555;"><strong>Booking ID:</strong> ${safeBookingId}</p>
                    </td>
                  </tr>
                </table>
                <div style="background:#fff8e6;border-left:4px solid #ffb300;padding:15px;margin-top:30px;border-radius:6px;">
                  <p style="margin:0;color:#555;">Please arrive at least 15 minutes before the show starts.</p>
                </div>
              </td>
            </tr>
            <tr>
              <td align="center" style="background:#f8f9fa;padding:20px;color:#777;font-size:14px;">
                <p style="margin:0;">Enjoy your movie! 🍿</p>
                <p style="margin:10px 0 0;">Thanks for choosing <strong>QuickShow</strong></p>
                <p style="margin-top:10px;font-size:12px;color:#999;">This is an automated email. Please do not reply.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </div>`,
      })

      return { sent: true }
    })
  }
)

// Cron job: send reminders ONLY to users with PAID bookings, once per show
const sendShowReminders = inngest.createFunction(
  {
    id: 'send-show-reminders',
    triggers: [{ cron: '0 */8 * * *' }],
  },
  async ({ step }) => {
    const reminderTasks = await step.run('prepare-reminder-tasks', async () => {
      const now = new Date()
      const in8Hours = new Date(now.getTime() + 8 * 60 * 60 * 1000)

      const shows = await showModel
        .find({
          showDateTime: { $gte: now, $lt: in8Hours },
          reminderSent: { $ne: true },
        })
        .populate('movie')

      const tasks = []
      for (const show of shows) {
        if (!show.movie) continue

        // Claim this show atomically so concurrent cron runs cannot duplicate reminders
        const claimed = await showModel.findOneAndUpdate(
          { _id: show._id, reminderSent: { $ne: true } },
          { $set: { reminderSent: true } }
        )
        if (!claimed) continue

        const paidBookings = await bookingmodel
          .find({
            show: String(show._id),
            isPaid: true,
            status: { $nin: ['refunded', 'cancelled'] },
          })
          .populate('user', 'name email')

        const seenEmails = new Set()
        for (const booking of paidBookings) {
          const email = booking.user?.email
          if (!email || seenEmails.has(email)) continue
          seenEmails.add(email)

          tasks.push({
            userEmail: email,
            userName: booking.user.name || 'Guest',
            movieTitle: show.movie.title,
            showDateTime: show.showDateTime,
            seats: (booking.bookedSeats || []).join(', '),
          })
        }
      }
      return tasks
    })

    if (reminderTasks.length === 0) {
      return { sent: 0, failed: 0, message: 'No reminders to send' }
    }

    const summary = await step.run('send-all-reminders', async () => {
      let sent = 0
      let failed = 0

      for (let i = 0; i < reminderTasks.length; i += EMAIL_BATCH_SIZE) {
        const batch = reminderTasks.slice(i, i + EMAIL_BATCH_SIZE)
        const results = await Promise.allSettled(
          batch.map((task) =>
            sendEmail({
              to: task.userEmail,
              subject: `Reminder: ${task.movieTitle} starts soon`,
              body: `
                <div style="font-family:Arial,sans-serif;background:#f4f4f4;padding:20px;">
                  <div style="max-width:600px;margin:auto;background:#fff;border-radius:12px;overflow:hidden;">
                    <div style="background:#E50914;padding:25px;text-align:center;">
                      <h1 style="color:#fff;margin:0;">🎬 Movie Reminder</h1>
                    </div>
                    <div style="padding:30px;">
                      <h2>Hi ${escapeHtml(task.userName)},</h2>
                      <p>Just a reminder that your movie <strong>${escapeHtml(task.movieTitle)}</strong> starts soon.</p>
                      <div style="background:#fafafa;border:1px solid #eee;padding:20px;border-radius:8px;margin:20px 0;">
                        <p><strong>Movie:</strong> ${escapeHtml(task.movieTitle)}</p>
                        <p><strong>Date:</strong> ${formatDate(task.showDateTime)}</p>
                        <p><strong>Time:</strong> ${formatTime(task.showDateTime)}</p>
                        <p><strong>Seats:</strong> ${escapeHtml(task.seats)}</p>
                      </div>
                      <p>Grab your popcorn 🍿 and enjoy the show!</p>
                    </div>
                    <div style="background:#f8f9fa;padding:20px;text-align:center;color:#777;">
                      <p>Thanks for choosing <strong>QuickShow</strong></p>
                    </div>
                  </div>
                </div>
              `,
            })
          )
        )
        sent += results.filter((r) => r.status === 'fulfilled').length
        failed += results.filter((r) => r.status === 'rejected').length
      }

      return { sent, failed }
    })

    return {
      ...summary,
      message: `Sent ${summary.sent} reminder(s), ${summary.failed} failed.`,
    }
  }
)

// Notify users in batches when a new show is added (fixed /movie/:id URL + HTML escaping)
const sendNewShowNotification = inngest.createFunction(
  {
    id: 'send-new-show-notification',
    triggers: [{ event: 'app/show.added' }],
  },
  async ({ event, step }) => {
    const { movieTitle, movieId } = event.data || {}
    if (!movieTitle || !movieId) return { sent: 0, failed: 0 }

    const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '')
    const movieUrl = `${clientUrl}/movie/${encodeURIComponent(String(movieId))}`
    const safeTitle = escapeHtml(movieTitle)

    return step.run('send-notifications', async () => {
      const users = await usermodel.find({}).select('name email').lean()
      let sent = 0
      let failed = 0

      for (let i = 0; i < users.length; i += EMAIL_BATCH_SIZE) {
        const batch = users.slice(i, i + EMAIL_BATCH_SIZE)
        const results = await Promise.allSettled(
          batch.map((user) =>
            sendEmail({
              to: user.email,
              subject: `New Show Added: ${movieTitle}`,
              body: `
                <div style="font-family:Arial,sans-serif;background:#f4f4f4;padding:20px;">
                  <div style="max-width:600px;margin:auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
                    <div style="background:linear-gradient(135deg,#E50914,#B20710);padding:30px;text-align:center;">
                      <h1 style="color:white;margin:0;">🎬 QuickShow</h1>
                      <p style="color:#ffe5e5;margin-top:10px;">A New Movie Show Is Now Available!</p>
                    </div>
                    <div style="padding:30px;">
                      <h2 style="color:#333;">Hi ${escapeHtml(user.name)},</h2>
                      <p style="font-size:16px;color:#555;line-height:1.6;">
                        Great news! We've just added a new show for <strong>${safeTitle}</strong>.
                      </p>
                      <div style="background:#fafafa;border:1px solid #eeeeee;border-radius:10px;padding:20px;margin:25px 0;">
                        <h3 style="margin:0;color:#E50914;">🍿 ${safeTitle}</h3>
                        <p style="margin-top:12px;color:#555;">Seats are now open for booking. Grab your favorite seats before they sell out!</p>
                      </div>
                      <div style="text-align:center;margin-top:30px;">
                        <a href="${escapeHtml(movieUrl)}"
                          style="background:#E50914;color:white;text-decoration:none;padding:14px 30px;border-radius:8px;display:inline-block;font-weight:bold;">
                          Book Now
                        </a>
                      </div>
                    </div>
                    <div style="background:#f8f9fa;padding:20px;text-align:center;color:#777;">
                      <p style="margin:0;">Thanks for choosing <strong>QuickShow</strong></p>
                      <p style="font-size:12px;margin-top:10px;">This is an automated notification email.</p>
                    </div>
                  </div>
                </div>
              `,
            })
          )
        )
        sent += results.filter((r) => r.status === 'fulfilled').length
        failed += results.filter((r) => r.status === 'rejected').length
      }

      return { sent, failed }
    })
  }
)

const functions = [
  syncUserCreation,
  syncUserDeletion,
  syncUserUpdate,
  releaseSeatsAndDeleteBooking,
  sendBookingConfirmationEmail,
  sendShowReminders,
  sendNewShowNotification,
]

module.exports = { inngest, functions }
