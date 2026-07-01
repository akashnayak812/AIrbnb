# Deploy Checklist

## Environment
- Copy `.env.example` to `.env` on the server.
- Set `MONGO_URI` to the production MongoDB connection string.
- Set `NODE_ENV=production`.
- Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
- Set `FIREBASE_PROJECT_ID` to the Firebase project used by the client sign-in flow.
- Add at least one admin identity with `ADMIN_UIDS` or `ADMIN_EMAILS`.

## App Verification
- Run `npm test`.
- Start the app and confirm `/listings` loads only approved listings.
- Confirm `/login` signs in and creates a server session.
- Confirm a booking can be created only after login.
- Confirm Razorpay checkout opens and a successful payment changes the booking to confirmed.
- Confirm booking messages save and display in the thread.
- Confirm admin moderation actions work at `/admin`.

## Operational Checks
- Confirm the admin dashboard only shows for an allowlisted admin.
- Confirm new host listings default to pending review.
- Confirm approved listings remain bookable and rejected listings are hidden from public search.
- Confirm `/_health` or a load balancer health check is configured if your hosting platform needs one.

## Rollout
- Back up the production database.
- Deploy the app.
- Verify the home page, search, booking, payment, admin, and messaging flows in a production browser session.
- Monitor server logs for auth or Razorpay verification errors after launch.
