# 🎬 QuickShow — Movie Ticket Booking System

> **Live 4K 3D Preview (GitHub Pages):** https://dhruv-sharma07.github.io/movie-ticket-booking/

A full-stack **MERN + third-party services** movie ticket booking web application built with React 19, Three.js, Express 5, MongoDB, Clerk authentication, Stripe Checkout, TMDB API, Geoapify Places API, Inngest background workflows, and Brevo SMTP via Nodemailer.

---

## ✨ Features

### User Features
- **Authentication & Watchlist:** Sign in via **Clerk** and manage saved favourite movies (`privateMetadata`).
- **Movie Discovery:** Browse **Now Showing**, **Upcoming Releases** (TMDB `/movie/upcoming`), dynamic hero showcase, live **Search** modal (by title/genre), and embedded **YouTube Trailers**.
- **Interactive Seat Booking:** Pick dates and showtimes, view the 108-seat layout with legend (Available / Selected / Booked), seat limit (up to 10), and live total price calculation.
- **Atomic Seat Locking & Payments:** Conditional MongoDB `findOneAndUpdate` prevents double-booking race conditions; seats are held for **10 minutes** with a live countdown timer while **Stripe Checkout** handles multi-seat payments securely.
- **Ticket Lifecycle:** View booking history with payment status badges (`paid`, `pending`, `expired`, `cancelled`, `refunded`), retry pending payments before expiry, and cancel bookings (automatic Stripe refund for paid tickets before the cutoff window).
- **Nearby Theatres:** Discover cinemas within 20 km using browser geolocation + **Geoapify Places API**, with Google Maps directions and phone links.

### Admin Features (`/admin/*`)
- **Role-Protected Dashboard:** Guarded both client-side (`AdminRoute`) and server-side (`protectAdmin` checking Clerk `publicMetadata.role === 'admin'`). Displays total paid bookings, verified revenue, unique active movies, total users, and active showtimes.
- **Add Shows:** Pick from TMDB now-playing movies, validate future showtimes and positive prices, deduplicate slots, and trigger batched new-show email notifications.
- **Manage Shows & Bookings:** View accurate **paid** seats and **verified** earnings per show (excluding unpaid holds), delete shows without paid bookings, and filter all bookings by status.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend (`client/`)** | React 19, Vite 8, Tailwind CSS v4, React Router v7, Context API, Fetch/Axios, `react-hot-toast`, `lucide-react` |
| **Backend (`server/`)** | Node.js, Express 5 (CommonJS), Mongoose 9, MongoDB |
| **Auth** | Clerk (`@clerk/react`, `@clerk/express`) |
| **Payments** | Stripe Checkout + HMAC-verified raw-body webhook + refunds |
| **Background Jobs** | Inngest v4 (Clerk user sync, 10-min seat-hold expiry + Stripe session expiration, confirmation emails, 8-hr cron reminders for paid bookings) |
| **Email** | Nodemailer + Brevo SMTP (`smtp-relay.brevo.com:587`) |
| **External APIs** | TMDB API (retry + keep-alive client), Geoapify Places API |
| **Testing & Tooling** | Node.js built-in test runner (`node:test`), ESLint 10 |

---

## 🗄️ Database Schema (`server/models/`)

- **`user`**: `_id` (Clerk user ID), `name`, `email`, `image`
- **`movie`**: `_id` (TMDB movie ID), `title`, `overview`, `poster_path`, `backdrop_path`, `genres[]`, `casts[]`, `release_date`, `original_language`, `tagline`, `vote_average`, `vote_count`, `runtime`
- **`show`**: `movie` (ref `movie`), `showDateTime`, `showPrice`, `occupiedSeats` (map of seat ID → user ID), `reminderSent` (Boolean)
- **`booking`**: `user` (ref `user`), `show` (ref `show`), `amount`, `bookedSeats[]`, `isPaid`, `status` (`pending | paid | expired | cancelled | refunded`), `currency`, `paymentLink`, `checkoutSessionId`, `expiresAt`, `paidAt`, `cancelledAt`, `refundId`

---

## 🚀 Getting Started

### Prerequisites
- Node.js v18+ (tested on Node v24)
- MongoDB Atlas (or local MongoDB)
- Accounts/keys for Clerk, TMDB, Stripe, Geoapify, Brevo SMTP, and Inngest

### Installation
```bash
git clone https://github.com/vedbaghel14/movie-ticket-booking.git
cd movie-ticket-booking

# Install server dependencies
cd server && npm install

# Install client dependencies
cd ../client && npm install
```

### Environment Variables
Copy the provided templates and fill in your credentials:
- `server/.env.example` → `server/.env`
- `client/.env.example` → `client/.env`

### Run Locally
```bash
# Terminal 1: Backend (http://localhost:3000)
cd server && npm run dev

# Terminal 2: Frontend (http://localhost:5173)
cd client && npm run dev

# Optional Terminal 3: Inngest Dev Server (for local background jobs & emails)
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

### Verify Build, Lint & Tests
```bash
# Server unit & webhook middleware tests
cd server && npm test

# Client lint & production build
cd ../client && npm run lint && npm run build
```

---

## 🔌 Key API Routes

- **Health:** `GET /api/health`
- **Shows:** `GET /api/shows/public/nowplaying`, `GET /api/shows/public/upcoming`, `GET /api/shows/public/trailers`, `GET /api/shows/public/trailers/:movieId`, `GET /api/shows/all`, `GET /api/shows/:movieId`, `GET /api/shows/nowplaying` *(admin)*, `POST /api/shows/add` *(admin)*, `DELETE /api/shows/:showId` *(admin)*
- **Booking:** `GET /api/booking/seats/:showId`, `POST /api/booking/create` *(auth)*, `POST /api/booking/pay/:bookingId` *(auth)*, `GET /api/booking/verify/:sessionId` *(auth)*, `POST /api/booking/cancel/:bookingId` *(auth)*, `POST /api/booking/webhook` *(Stripe raw-body webhook)*
- **User:** `GET /api/user/bookings` *(auth)*, `GET /api/user/favourites` *(auth)*, `POST /api/user/update-favourite` *(auth)*
- **Admin:** `GET /api/admin/is-admin`, `GET /api/admin/dashboard`, `GET /api/admin/all-shows`, `GET /api/admin/all-bookings?status=all` *(all admin)*
- **Theatres:** `GET /api/theatres/nearby?lat=...&lng=...`
- **Inngest:** `ALL /api/inngest`

---

## 🤝 Major Fixes & Improvements (Branch `fix/bugs-and-hardening`)

- Fixed Stripe multi-seat billing (`quantity: selectedSeats.length` + integer cent rounding via `Math.round`).
- Fixed Stripe webhook ordering (`express.raw()` registered before `express.json()` and `clerkMiddleware()`), plus automatic refund fallback if a payment arrives after seat-hold expiry.
- Replaced read-then-write booking check with atomic conditional MongoDB seat locking + rollback compensation.
- Aligned 10-minute seat hold (`booking.expiresAt`) with Stripe's 30-minute session minimum by calling `checkout.sessions.expire()` on expiry/cancellation, preserving expired bookings instead of deleting audit history.
- Made payment confirmation atomic across redirect verification and webhook to prevent duplicate confirmation emails.
- Added `protectUser` middleware, input validation, CORS allowlist, safe Stripe redirect origin validation, HTML escaping in emails, security headers, and centralized error handling.
- Fixed Inngest `/movie/:id` link, batched email notifications, and paid-only show reminders with `reminderSent` guard.
- Fixed admin `ListShows` fake earnings calculation, added show deletion & booking status filters, guarded all `/admin/*` client routes, unified API env vars/port (`3000`), added in-app search & trailer modal, upcoming releases endpoint, countdown timers, cancellation/refunds, removed duplicate assets/tutorial leftovers, and achieved clean ESLint + server test suite.

---

## 🔜 Planned Next Steps
- 3D / enhanced interactive UI overhaul
- Multi-theater & dynamic screen seat layouts with tiered pricing
- Real-time seat updates via Socket.IO
- QR-code e-tickets & downloadable PDF receipts
