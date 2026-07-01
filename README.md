# StayFinder

An Airbnb-style stay booking app built with Express, MongoDB, EJS, Firebase auth, and Razorpay checkout.

## Features
- Firebase sign-in with server-side session cookies
- Browse, filter, sort, save, and view stays
- Booking flow with Razorpay payment verification
- Guest-host messaging on each booking
- Host dashboard for managing listings and reservations
- Admin moderation dashboard for approving or rejecting listings

## Requirements
- Node.js 18+ recommended
- MongoDB
- Firebase project for authentication
- Razorpay test or live credentials

## Setup
1. Install dependencies.
   ```bash
   npm install
   ```
2. Create a `.env` file from `.env.example`.
3. Fill in the required environment variables.
4. Start MongoDB.
5. Run the app.
   ```bash
   npm start
   ```

## Environment Variables
- `PORT`
- `NODE_ENV`
- `MONGO_URI`
- `FIREBASE_PROJECT_ID`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `ADMIN_UIDS`
- `ADMIN_EMAILS`

## Scripts
- `npm start` - start the server
- `npm test` - syntax check `app.js`
- `npm run seed` - seed initial data

## Main Flows
- Visit `/listings` to browse stays.
- Sign in at `/login` to reserve, message, and manage your trips.
- Use `/host/dashboard` for host activity.
- Use `/admin` for moderation if your account is allowlisted.

## Deployment Notes
- Copy `.env.example` to the production environment and populate real values.
- Make sure the MongoDB connection string points at your production database.
- Configure Razorpay and Firebase before launch.
- Set at least one admin identity with `ADMIN_UIDS` or `ADMIN_EMAILS`.

See [DEPLOY_CHECKLIST.md](DEPLOY_CHECKLIST.md) for a rollout checklist.
