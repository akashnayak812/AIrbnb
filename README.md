# StayFinder

An Airbnb-style stay booking web application built with a modern tech stack: Express, MongoDB, EJS, Firebase Authentication, Cloudinary image hosting, and Razorpay Checkout payments.

---

## Features

### 🔐 Firebase Authentication & Server Session Management
- Clientside authentication powered by Firebase Authentication SDK.
- Safe server session state using HTTP-only, secure, `Lax` cookies (`stayFinderSession`).
- Token verification endpoint `/auth/session` validating Firebase ID tokens using public certificate key verification.
- Allowlisted administrator access restriction through `ADMIN_UIDS` and `ADMIN_EMAILS` environment variables.

### 🏠 Listings Management (CRUD & Geocoding)
- Browse list of stays at `/listings` with advanced category filters and sort options.
- Create new listings at `/listings/new` with automatic properties geocoding via Google Maps Geocoding API and photo upload to Cloudinary.
- Listings moderation queue: brand-new host listings default to `pending` review status. Host listings are automatically approved if created by allowlisted admins.
- Edit/Delete UI protection: **Edit** and **Delete** buttons are conditionally rendered on `/listings/:id` detail page only when the logged-in user is the owner (host) of the listing or is an admin.

### 📅 Booking & Calendar Availability
- Reserve stays on listings pages with check-in, check-out dates, guest count, and messaging.
- Validates that check-in dates are current or future, check-out is after check-in, and guest count is within the listing capacity.
- Booking collision prevention: checks database to block overlapping bookings for the same listing.

### 💳 Razorpay Checkout Integration
- Request payment order (`POST /bookings/:id/payment/order`) generating an order on Razorpay API.
- Payment validation endpoint (`POST /bookings/:id/payment/verify`) enforcing secure HMAC-SHA256 signature verification matching expected order/payment payloads.
- Updates booking payment status to `paid` and reservation status to `confirmed` after verification.

### 💬 Messaging Threads
- Unified message thread on booking pages (`/bookings/:id`) enabling seamless guest-host chat communication.

### 📈 Dashboards & Admin Moderation
- **Host Dashboard** (`/host/dashboard`): Track listings, pending requests, average ratings, and revenue statistics.
- **Admin Moderation Dashboard** (`/admin`): Authorize/reject host listings, view database metrics, and cancel bookings if necessary.

### 🏥 Platform Health Monitoring
- Lightweight health check endpoint at `/_health` returning `200 OK` and process uptime.

---

## Architecture & Tech Stack
- **Server Framework**: Express (v5)
- **Database**: MongoDB (via Mongoose v9 ODM)
- **Authentication**: Firebase Client SDK & Server Custom verification
- **Payments**: Razorpay Order API & Signature verification
- **Hosting / Storage**: Cloudinary (Image uploads) & Google Maps (Geocoding API)
- **Template Engine**: EJS (via EJS-Mate layouts)
- **Styling**: Vanilla CSS with Bootstrap v5 components
- **Testing**: Jest & Supertest integration test suite

---

## Scripts & Development

- `npm start` - Launches the application server (`app.js`) on port 3000.
- `npm test` - Runs the Jest integration test suite (`tests/routes.test.js`) against an isolated test database `worldexpo_test`.
- `npm run seed` - Clears the database and seeds it with default listings and reviews (`init/index.js`).

---

## Setup & Environment Variables

1. Install all dependencies:
   ```bash
   npm install
   ```
2. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
3. Populate values in your newly created `.env` file:
   - `MONGO_URI`: Connection string to your local or cloud MongoDB server.
   - `FIREBASE_PROJECT_ID`: Firebase project identifier.
   - `FIREBASE_API_KEY` & others: Client-side Firebase SDK configuration.
   - `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`: Razorpay keys.
   - `GOOGLE_MAPS_API_KEY`: API Key for Address Geocoding.
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Credentials for Cloudinary.
   - `ADMIN_UIDS` / `ADMIN_EMAILS`: Comma-separated list of allowlisted admin identities.
4. Run database seed to populate sample properties:
   ```bash
   npm run seed
   ```
5. Start development server:
   ```bash
   npm start
   ```

---

## Testing Framework & Implementation
The application contains a robust, comprehensive integration test suite located in [tests/routes.test.js](file:///Users/akashdegavath/Projects/AIrbnb/tests/routes.test.js). 

Tests are isolated to a dedicated test database (`worldexpo_test`) so running tests will **never** alter or delete your development listings.

External service layers (Firebase tokens, Cloudinary uploads, Google Geocoding, and Razorpay APIs) are cleanly mocked/stubbed. To run the tests, execute:
```bash
npm test
```
