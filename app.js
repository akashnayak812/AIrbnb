const dotenv = require("dotenv");
dotenv.config({ quiet: true });

const express = require("express");
const path = require("path");
const crypto = require("crypto");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const mongoose = require("mongoose");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const session = require("express-session");
const { MongoStore } = require("connect-mongo");

const Listing = require("./models/listing");
const Booking = require("./models/booking");
const Message = require("./models/message");

const app = express();
const port = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/worldexpo";
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "";
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "";
const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY || "";
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "stays-60a1a";
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || "";
const FIREBASE_AUTH_DOMAIN = process.env.FIREBASE_AUTH_DOMAIN || "";
const FIREBASE_STORAGE_BUCKET = process.env.FIREBASE_STORAGE_BUCKET || "";
const FIREBASE_MESSAGING_SENDER_ID = process.env.FIREBASE_MESSAGING_SENDER_ID || "";
const FIREBASE_APP_ID = process.env.FIREBASE_APP_ID || "";
const FIREBASE_MEASUREMENT_ID = process.env.FIREBASE_MEASUREMENT_ID || "";
const FIREBASE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const SESSION_COOKIE_NAME = "stayFinderSession";
const ADMIN_EMAILS = new Set((process.env.ADMIN_EMAILS || "").split(",").map((item) => normalizeEmail(item)).filter(Boolean));
const ADMIN_UIDS = new Set((process.env.ADMIN_UIDS || "").split(",").map((item) => String(item).trim()).filter(Boolean));

const CATEGORIES = [
  "Trending",
  "Beachfront",
  "Cabins",
  "Amazing views",
  "Countryside",
  "Iconic cities",
  "Luxe",
  "Skiing",
  "Islands",
  "Camping",
];

const AMENITIES = [
  "Wifi",
  "Kitchen",
  "Dedicated workspace",
  "Free parking",
  "Pool",
  "Hot tub",
  "Air conditioning",
  "Washer",
  "Pet friendly",
  "Self check-in",
];

const SORT_OPTIONS = [
  { value: "recommended", label: "Recommended" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
  { value: "newest", label: "Newest" },
];

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?q=80&w=1200&auto=format&fit=crop";
const LISTING_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

configureCloudinary();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LISTING_IMAGE_MAX_BYTES },
  fileFilter(req, file, cb) {
    if (file.mimetype && file.mimetype.startsWith("image/")) {
      cb(null, true);
      return;
    }

    cb(createError(400, "Please upload an image file"));
  },
});

app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "public", "js", "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json({ limit: "1mb" }));
app.use(methodOverride("_method"));
let resolveMongoClient;
const mongoClientPromise = new Promise((resolve) => {
  resolveMongoClient = resolve;
});

app.use(
  session({
    secret: process.env.SESSION_SECRET || "stayFinderSecretKey",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      clientPromise: mongoClientPromise,
      collectionName: "sessions",
    }),
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      sameSite: "lax",
    },
  })
);
app.use(express.static(path.join(__dirname, "public")));
app.use("/bootstrap", express.static(path.join(__dirname, "node_modules/bootstrap/dist")));

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parseCookies(cookieHeader = "") {
  return cookieHeader.split(";").reduce((cookies, part) => {
    const [rawKey, ...rest] = part.trim().split("=");

    if (!rawKey) {
      return cookies;
    }

    cookies[rawKey] = rest.join("=");
    return cookies;
  }, {});
}

function base64UrlToBuffer(value) {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, "base64");
}

function decodeJwtPart(value) {
  return JSON.parse(base64UrlToBuffer(value).toString("utf8"));
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function sameIdentity(left = {}, right = {}) {
  const leftUid = String(left.uid || "").trim();
  const rightUid = String(right.uid || "").trim();
  if (leftUid && rightUid && leftUid === rightUid) {
    return true;
  }

  const leftEmail = normalizeEmail(left.email);
  const rightEmail = normalizeEmail(right.email);
  if (leftEmail && rightEmail && leftEmail === rightEmail) {
    return true;
  }

  const leftPhone = String(left.phone || "").trim();
  const rightPhone = String(right.phone || "").trim();
  return Boolean(leftPhone && rightPhone && leftPhone === rightPhone);
}

function getUserIdentity(user = {}) {
  return {
    uid: String(user.uid || "").trim(),
    email: String(user.email || "").trim(),
    phone: String(user.phone || "").trim(),
    name: String(user.name || user.displayName || user.email || user.phone || "").trim(),
  };
}

function parseList(value) {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function isAdminIdentity(user = {}) {
  const uid = String(user.uid || "").trim();
  const email = normalizeEmail(user.email);

  return (uid && ADMIN_UIDS.has(uid)) || (email && ADMIN_EMAILS.has(email));
}

function isListingPublic(listing) {
  return !listing || !listing.approvalStatus || listing.approvalStatus === "approved";
}

function buildFirebaseClientConfig() {
  return {
    apiKey: FIREBASE_API_KEY,
    authDomain: FIREBASE_AUTH_DOMAIN,
    projectId: FIREBASE_PROJECT_ID,
    storageBucket: FIREBASE_STORAGE_BUCKET,
    messagingSenderId: FIREBASE_MESSAGING_SENDER_ID,
    appId: FIREBASE_APP_ID,
    measurementId: FIREBASE_MEASUREMENT_ID,
  };
}

function canViewListing(listing, user) {
  return isListingPublic(listing) || canManageListing(listing, user);
}

function moneyToPaise(value) {
  return Math.max(0, Math.round(Number(value || 0) * 100));
}

function paiseToRupees(value) {
  return Math.round(Number(value || 0)) / 100;
}

function assertRazorpayConfigured() {
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
    throw createError(503, "Razorpay is not configured on this server");
  }
}

async function createRazorpayOrder(booking) {
  assertRazorpayConfigured();

  const response = await fetch(`${RAZORPAY_API_BASE}/orders`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: moneyToPaise(booking.amounts?.total),
      currency: "INR",
      receipt: `booking_${booking._id}`,
      notes: {
        bookingId: String(booking._id),
        listingId: String(booking.listing),
        guestUid: String(booking.guest?.uid || ""),
      },
    }),
  });

  const payload = await response.json();
  if (!response.ok) {
    throw createError(502, payload.error?.description || "Unable to create Razorpay order");
  }

  return payload;
}

function verifyRazorpaySignature(orderId, paymentId, signature) {
  assertRazorpayConfigured();

  const expected = crypto
    .createHmac("sha256", RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(String(signature || ""));

  return expectedBuffer.length === actualBuffer.length && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

let firebaseCertCache = {
  expiresAt: 0,
  certs: {},
};

async function getFirebaseCerts() {
  if (firebaseCertCache.expiresAt > Date.now()) {
    return firebaseCertCache.certs;
  }

  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) {
    throw new Error("Unable to fetch Firebase public certificates");
  }

  firebaseCertCache = {
    certs: await response.json(),
    expiresAt: Date.now() + 55 * 60 * 1000,
  };

  return firebaseCertCache.certs;
}

async function verifyFirebaseIdToken(idToken) {
  const token = String(idToken || "").trim();
  const parts = token.split(".");

  if (parts.length !== 3) {
    return null;
  }

  let header;
  let payload;

  try {
    header = decodeJwtPart(parts[0]);
    payload = decodeJwtPart(parts[1]);
  } catch {
    return null;
  }

  if (!header.kid || !payload.exp || payload.aud !== FIREBASE_PROJECT_ID) {
    return null;
  }

  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    return null;
  }

  if (Date.now() >= Number(payload.exp) * 1000) {
    return null;
  }

  const certs = await getFirebaseCerts();
  const certificate = certs[header.kid];

  if (!certificate) {
    return null;
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();

  if (!verifier.verify(certificate, base64UrlToBuffer(parts[2]))) {
    return null;
  }

  return {
    uid: String(payload.user_id || payload.sub || "").trim(),
    email: String(payload.email || "").trim(),
    phone: String(payload.phone_number || "").trim(),
    name: String(payload.name || payload.email || payload.phone_number || "").trim(),
  };
}

function authCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

function requireAuth({ api = false } = {}) {
  return (req, res, next) => {
    if (res.locals.currentUser) {
      return next();
    }

    if (api || req.originalUrl.startsWith("/api/")) {
      return res.status(401).json({ message: "Log in to continue." });
    }

    return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
  };
}

function requireAdmin() {
  return (req, res, next) => {
    if (res.locals.isAdmin) {
      return next();
    }

    if (req.originalUrl.startsWith("/api/")) {
      return res.status(403).json({ message: "Admin access required." });
    }

    return next(createError(403, "Admin access required."));
  };
}

function canManageListing(listing, user) {
  return Boolean(listing && user && (isAdminIdentity(user) || sameIdentity(listing.host || {}, user)));
}

function canAccessBooking(booking, user) {
  if (!booking || !user) {
    return false;
  }

  return sameIdentity(booking.guest || {}, user) || sameIdentity((booking.listing && booking.listing.host) || {}, user);
}

function isBookingGuest(booking, user) {
  return Boolean(booking && user && sameIdentity(booking.guest || {}, user));
}

function isBookingHost(booking, user) {
  return Boolean(booking && user && sameIdentity((booking.listing && booking.listing.host) || {}, user));
}

function getMessageSender(user = {}, booking = null) {
  if (isAdminIdentity(user)) {
    return {
      uid: String(user.uid || "").trim(),
      name: String(user.name || user.email || "Admin").trim(),
      email: String(user.email || "").trim(),
      role: "admin",
    };
  }

  if (booking && sameIdentity(booking.guest || {}, user)) {
    return {
      uid: String(user.uid || "").trim(),
      name: String(user.name || user.displayName || user.email || "Guest").trim(),
      email: String(user.email || "").trim(),
      role: "guest",
    };
  }

  return {
    uid: String(user.uid || "").trim(),
    name: String(user.name || user.displayName || user.email || "Host").trim(),
    email: String(user.email || "").trim(),
    role: "host",
  };
}

app.post(
  "/auth/session",
  asyncHandler(async (req, res) => {
    const idToken = String(req.body.idToken || "").trim();

    if (!idToken) {
      throw createError(400, "Missing sign-in token");
    }

    const currentUser = await module.exports.verifyFirebaseIdToken(idToken);
    if (!currentUser) {
      throw createError(401, "Unable to verify sign-in");
    }

    res.cookie(SESSION_COOKIE_NAME, idToken, {
      ...authCookieOptions(),
      maxAge: 1000 * 60 * 60 * 24,
    });

    req.session.currentUser = currentUser;

    res.json({ currentUser });
  })
);

app.delete("/auth/session", (req, res, next) => {
  res.clearCookie(SESSION_COOKIE_NAME, authCookieOptions());
  if (req.session) {
    req.session.destroy((err) => {
      if (err) {
        return next(err);
      }
      res.json({ ok: true });
    });
  } else {
    res.json({ ok: true });
  }
});

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseSavedIds(req) {
  const cookieHeader = req.headers.cookie || "";
  const savedCookie = cookieHeader
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("savedListings="));

  if (!savedCookie) {
    return [];
  }

  try {
    const rawValue = savedCookie.split("=").slice(1).join("=");
    const parsed = JSON.parse(decodeURIComponent(rawValue));
    return Array.isArray(parsed) ? parsed.filter((id) => mongoose.isValidObjectId(id)) : [];
  } catch {
    return [];
  }
}

function setSavedIds(res, ids) {
  res.cookie("savedListings", JSON.stringify([...new Set(ids)]), {
    maxAge: 1000 * 60 * 60 * 24 * 365,
    httpOnly: false,
    sameSite: "lax",
  });
}

function getListingImage(listing) {
  if (!listing) {
    return DEFAULT_IMAGE;
  }

  if (typeof listing.image === "string" && listing.image.trim()) {
    return listing.image;
  }

  if (listing.image && listing.image.url) {
    return listing.image.url;
  }

  return DEFAULT_IMAGE;
}

function getCloudinarySettings() {
  dotenv.config({ quiet: true });

  return {
    url: process.env.CLOUDINARY_URL || "",
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
    apiKey: process.env.CLOUDINARY_API_KEY || "",
    apiSecret: process.env.CLOUDINARY_API_SECRET || "",
  };
}

function configureCloudinary() {
  const settings = getCloudinarySettings();

  if (settings.url) {
    cloudinary.config({ secure: true });
    return;
  }

  cloudinary.config({
    cloud_name: settings.cloudName,
    api_key: settings.apiKey,
    api_secret: settings.apiSecret,
    secure: true,
  });
}

function assertCloudinaryConfigured() {
  const settings = getCloudinarySettings();

  if (!settings.url && (!settings.cloudName || !settings.apiKey || !settings.apiSecret)) {
    throw createError(503, "Cloudinary is not configured on this server");
  }

  configureCloudinary();
}

function buildCloudinaryListingUrl(publicId) {
  return cloudinary.url(publicId, {
    secure: true,
    fetch_format: "auto",
    quality: "auto",
    width: 1200,
    height: 800,
    crop: "fill",
    gravity: "auto",
  });
}

function uploadListingImage(file) {
  if (!file) {
    return Promise.resolve(null);
  }

  assertCloudinaryConfigured();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "airbnb/listings",
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        resolve({
          ...result,
          secure_url: buildCloudinaryListingUrl(result.public_id),
        });
      }
    );

    stream.end(file.buffer);
  });
}

function normalizeListingPayload(payload = {}) {
  const normalized = { ...payload };
  const numbers = ["price", "guests", "bedrooms", "beds", "baths"];

  numbers.forEach((field) => {
    if (normalized[field] !== undefined && normalized[field] !== "") {
      normalized[field] = Number(normalized[field]);
    }
  });

  if (!Array.isArray(normalized.amenities)) {
    normalized.amenities = normalized.amenities ? [normalized.amenities] : [];
  }

  normalized.amenities = normalized.amenities.filter(Boolean);
  normalized.category = normalized.category || "Trending";
  normalized.propertyType = normalized.propertyType || "Entire home";

  if (typeof normalized.image === "string") {
    normalized.image = normalized.image.trim();
  }

  if (!normalized.image) {
    delete normalized.image;
  }

  if (normalized.host && !normalized.host.name) {
    normalized.host.name = "StayFinder Host";
  }

  if (!normalized.host) {
    normalized.host = {};
  }

  normalized.host.uid = normalized.host.uid || "";
  normalized.host.email = normalized.host.email || "";
  normalized.host.phone = normalized.host.phone || "";

  return normalized;
}

function getListingAddressQuery(listingData = {}) {
  return [listingData.location, listingData.country].filter(Boolean).join(", ").trim();
}

async function geocodeListingAddress(listingData = {}) {
  const address = getListingAddressQuery(listingData);

  if (!GOOGLE_MAPS_API_KEY || !address) {
    return null;
  }

  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", address);
  url.searchParams.set("key", GOOGLE_MAPS_API_KEY);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Google Geocoding API returned ${response.status}`);
  }

  const data = await response.json();
  if (data.status !== "OK" || !data.results?.length) {
    throw new Error(data.error_message || `Google Geocoding API status: ${data.status}`);
  }

  const result = data.results[0];
  const location = result.geometry?.location;

  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
    return null;
  }

  return {
    formattedAddress: result.formatted_address || address,
    placeId: result.place_id || "",
    geometry: {
      type: "Point",
      coordinates: [location.lng, location.lat],
    },
  };
}

async function enrichListingWithGeocode(listingData = {}) {
  try {
    const geocoded = await geocodeListingAddress(listingData);

    if (geocoded) {
      Object.assign(listingData, geocoded);
    }
  } catch (error) {
    console.warn(`Could not geocode listing address "${getListingAddressQuery(listingData)}": ${error.message}`);
  }

  return listingData;
}

async function ensureListingHasGeocode(listing) {
  if (!listing || getListingMapData(listing) || !GOOGLE_MAPS_API_KEY) {
    return;
  }

  try {
    const geocoded = await geocodeListingAddress(listing);

    if (geocoded) {
      Object.assign(listing, geocoded);
      await listing.save();
    }
  } catch (error) {
    console.warn(`Could not geocode listing address "${getListingAddressQuery(listing)}": ${error.message}`);
  }
}

function getListingMapData(listing) {
  const coordinates = listing?.geometry?.coordinates;

  if (!Array.isArray(coordinates) || coordinates.length !== 2) {
    return null;
  }

  const [lng, lat] = coordinates.map(Number);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return {
    lat,
    lng,
    title: listing.title || "Stay location",
    address: listing.formattedAddress || getListingAddressQuery(listing),
  };
}

function serializeInlineJson(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (char) => {
    switch (char) {
      case "<":
        return "\\u003c";
      case ">":
        return "\\u003e";
      case "&":
        return "\\u0026";
      case "\u2028":
        return "\\u2028";
      case "\u2029":
        return "\\u2029";
      default:
        return char;
    }
  });
}

function buildIdentityConditions(prefix, identity = {}) {
  const conditions = [];

  if (identity.uid) {
    conditions.push({ [`${prefix}.uid`]: identity.uid });
  }

  if (identity.email) {
    conditions.push({ [`${prefix}.email`]: new RegExp(`^${escapeRegExp(identity.email)}$`, "i") });
  }

  if (identity.phone) {
    conditions.push({ [`${prefix}.phone`]: identity.phone });
  }

  return conditions;
}

function serializeBooking(booking) {
  return {
    id: booking._id,
    listing: booking.listing,
    listingSnapshot: booking.listingSnapshot,
    guest: booking.guest,
    dates: booking.dates,
    guests: booking.guests,
    nights: booking.nights,
    amounts: booking.amounts,
    status: booking.status,
    createdAt: booking.createdAt,
  };
}

function serializeListing(listing) {
  return {
    id: listing._id,
    title: listing.title,
    location: listing.location,
    country: listing.country,
    image: getListingImage(listing),
    price: listing.price,
    rating: listing.rating,
    reviewCount: listing.reviewCount,
    host: listing.host,
    approvalStatus: listing.approvalStatus || "approved",
    createdAt: listing.createdAt,
  };
}

function buildPublicListingFilter(filter = {}) {
  const publicCondition = {
    $or: [{ approvalStatus: { $exists: false } }, { approvalStatus: "approved" }],
  };

  return Object.keys(filter).length ? { $and: [filter, publicCondition] } : publicCondition;
}

function buildListingFilter(query) {
  const conditions = [];

  if (query.q && query.q.trim()) {
    const search = new RegExp(escapeRegExp(query.q.trim()), "i");
    conditions.push({
      $or: [
        { title: search },
        { description: search },
        { location: search },
        { country: search },
        { category: search },
      ],
    });
  }

  if (query.destination && query.destination.trim()) {
    const destination = new RegExp(escapeRegExp(query.destination.trim()), "i");
    conditions.push({
      $or: [{ location: destination }, { country: destination }],
    });
  }

  if (query.category && query.category !== "All") {
    conditions.push({ category: query.category });
  }

  if (query.guests && Number(query.guests) > 0) {
    conditions.push({ guests: { $gte: Number(query.guests) } });
  }

  const priceFilter = {};
  if (query.minPrice && Number(query.minPrice) >= 0) {
    priceFilter.$gte = Number(query.minPrice);
  }
  if (query.maxPrice && Number(query.maxPrice) >= 0) {
    priceFilter.$lte = Number(query.maxPrice);
  }
  if (Object.keys(priceFilter).length) {
    conditions.push({ price: priceFilter });
  }

  return conditions.length ? { $and: conditions } : {};
}

function buildSort(sortValue) {
  switch (sortValue) {
    case "price_asc":
      return { price: 1 };
    case "price_desc":
      return { price: -1 };
    case "rating":
      return { rating: -1, reviewCount: -1 };
    case "newest":
      return { createdAt: -1 };
    default:
      return { rating: -1, reviewCount: -1, price: 1 };
  }
}

function getDateFromInput(value) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function calculateNights(checkIn, checkOut) {
  const start = getDateFromInput(checkIn);
  const end = getDateFromInput(checkOut);

  if (!start || !end) {
    return 0;
  }

  return Math.round((end - start) / (1000 * 60 * 60 * 24));
}

function calculateBookingTotals(price, nights) {
  const subtotal = Number(price || 0) * nights;
  const cleaningFee = Math.round(Number(price || 0) * 0.12);
  const serviceFee = Math.round(subtotal * 0.14);

  return {
    subtotal,
    cleaningFee,
    serviceFee,
    total: subtotal + cleaningFee + serviceFee,
  };
}

function recalculateListingRating(listing) {
  const reviews = listing.reviews || [];
  const total = reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0);

  listing.reviewCount = reviews.length;
  listing.rating = reviews.length ? Number((total / reviews.length).toFixed(2)) : 0;
}

async function renderListingShow(req, res, listing, extras = {}) {
  await module.exports.ensureListingHasGeocode(listing);
  const listingMapData = getListingMapData(listing);
  const [relatedListings, activeBookings] = await Promise.all([
    Listing.find(
      buildPublicListingFilter({
        _id: { $ne: listing._id },
        $or: [{ category: listing.category }, { country: listing.country }],
      })
    )
      .sort({ rating: -1, price: 1 })
      .limit(3),
    Booking.find({
      listing: listing._id,
      status: { $ne: "cancelled" },
    }).sort({ "dates.checkIn": 1 }),
  ]);

  res.status(extras.status || 200).render("listings/show", {
    pageTitle: listing.title,
    listing,
    relatedListings,
    activeBookings,
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    listingMapData,
    listingMapJson: serializeInlineJson(listingMapData),
    bookingError: null,
    reviewError: null,
    bookingValues: {},
    reviewValues: {},
    ...extras,
  });
}

async function renderBookingShow(req, res, booking, extras = {}) {
  const bookingMessages = await Message.find({ booking: booking._id }).sort({ createdAt: 1 });

  res.status(extras.status || 200).render("bookings/show", {
    pageTitle: "Booking confirmation",
    booking,
    created: req.query.created === "1",
    bookingMessages,
    messageError: null,
    messageValues: {},
    razorpayKeyId: RAZORPAY_KEY_ID,
    razorpayConfigured: Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET),
    ...extras,
  });
}

app.use((req, res, next) => {
  res.locals.currentUser = null;
  res.locals.isAdmin = false;
  req.currentUser = null;

  if (req.session && req.session.currentUser) {
    req.currentUser = req.session.currentUser;
    res.locals.currentUser = req.session.currentUser;
    res.locals.isAdmin = Boolean(req.currentUser && isAdminIdentity(req.currentUser));
    return next();
  }

  const cookies = parseCookies(req.headers.cookie || "");
  const idToken = cookies[SESSION_COOKIE_NAME];

  if (!idToken) {
    return next();
  }

  module.exports.verifyFirebaseIdToken(idToken)
    .then((currentUser) => {
      req.currentUser = currentUser;
      res.locals.currentUser = currentUser;
      res.locals.isAdmin = Boolean(currentUser && isAdminIdentity(currentUser));

      if (!currentUser) {
        res.clearCookie(SESSION_COOKIE_NAME, authCookieOptions());
      } else {
        if (req.session) {
          req.session.currentUser = currentUser;
        }
      }

      next();
    })
    .catch(() => {
      req.currentUser = null;
      res.locals.currentUser = null;
      res.locals.isAdmin = false;
      res.clearCookie(SESSION_COOKIE_NAME, authCookieOptions());
      next();
    });
});

app.use((req, res, next) => {
  const savedIds = parseSavedIds(req);

  res.locals.categories = CATEGORIES;
  res.locals.amenities = AMENITIES;
  res.locals.sortOptions = SORT_OPTIONS;
  res.locals.savedIds = savedIds;
  res.locals.currentPath = req.path;
  res.locals.currentUser = res.locals.currentUser || null;
  res.locals.isAdmin = Boolean(res.locals.isAdmin);
  res.locals.firebaseConfig = buildFirebaseClientConfig();
  res.locals.today = new Date().toISOString().split("T")[0];
  res.locals.currentYear = new Date().getFullYear();
  res.locals.getListingImage = getListingImage;
  res.locals.isSaved = (id) => savedIds.includes(String(id));
  res.locals.canManageListing = (listing) => canManageListing(listing, req.currentUser || res.locals.currentUser);
  res.locals.formatPrice = (value) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Number(value || 0));
  res.locals.formatDate = (value) =>
    value
      ? new Intl.DateTimeFormat("en-IN", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(value))
      : "";
  res.locals.pluralize = (count, singular, plural = `${singular}s`) =>
    `${count} ${Number(count) === 1 ? singular : plural}`;
  res.locals.withQuery = (updates = {}) => {
    const params = new URLSearchParams(req.query);

    Object.entries(updates).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "" || value === "All") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });

    const queryString = params.toString();
    return `${req.path}${queryString ? `?${queryString}` : ""}`;
  };

  next();
});

app.get("/_health", (req, res) => {
  res.status(200).json({ status: "OK", uptime: process.uptime() });
});

app.get("/", (req, res) => {
  res.redirect("/listings");
});

app.get("/login", (req, res) => {
  res.render("auth/login", {
    pageTitle: "Log in",
  });
});

app.get("/signup", (req, res) => {
  res.redirect("/login?mode=signup");
});

app.get("/account", requireAuth(), (req, res) => {
  res.render("account/dashboard", {
    pageTitle: "Account dashboard",
  });
});

app.get(
  "/api/account/dashboard",
  requireAuth({ api: true }),
  asyncHandler(async (req, res) => {
    const identity = getUserIdentity(req.currentUser || res.locals.currentUser || {});

    const guestConditions = buildIdentityConditions("guest", identity);
    const hostConditions = buildIdentityConditions("host", identity);

    const [touristBookings, hostListings] = await Promise.all([
      guestConditions.length
        ? Booking.find({ $or: guestConditions }).sort({ createdAt: -1 })
        : [],
      hostConditions.length
        ? Listing.find({ $or: hostConditions }).sort({ createdAt: -1 })
        : [],
    ]);

    const hostListingIds = hostListings.map((listing) => listing._id);
    const hostBookings = hostListingIds.length
      ? await Booking.find({ listing: { $in: hostListingIds } }).sort({ createdAt: -1 })
      : [];

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const activeTouristBookings = touristBookings.filter((booking) => booking.status !== "cancelled");
    const activeHostBookings = hostBookings.filter((booking) => booking.status !== "cancelled");
    const hostMonthEarnings = activeHostBookings
      .filter((booking) => new Date(booking.dates.checkIn) >= monthStart)
      .reduce((sum, booking) => sum + Number(booking.amounts?.total || 0), 0);

    res.json({
      tourist: {
        bookings: touristBookings.map(serializeBooking),
        stats: {
          totalBookings: touristBookings.length,
          activeBookings: activeTouristBookings.length,
          spent: activeTouristBookings.reduce(
            (sum, booking) => sum + Number(booking.amounts?.total || 0),
            0
          ),
        },
      },
      host: {
        listings: hostListings.map(serializeListing),
        bookings: hostBookings.map(serializeBooking),
        stats: {
          listings: hostListings.length,
          bookings: hostBookings.length,
          activeBookings: activeHostBookings.length,
          monthEarnings: hostMonthEarnings,
          totalEarnings: activeHostBookings.reduce(
            (sum, booking) => sum + Number(booking.amounts?.total || 0),
            0
          ),
        },
      },
    });
  })
);

app.get(
  "/listings",
  asyncHandler(async (req, res) => {
    const filter = buildPublicListingFilter(buildListingFilter(req.query));
    const sort = buildSort(req.query.sort);
    const [allListings, countries] = await Promise.all([
      Listing.find(filter).sort(sort),
      Listing.distinct("country", buildPublicListingFilter()),
    ]);

    res.render("listings/index", {
      pageTitle: "Stays",
      allListings,
      countries: countries.filter(Boolean).sort(),
      filters: req.query,
      total: allListings.length,
    });
  })
);

app.get("/listings/new", requireAuth(), (req, res) => {
  res.render("listings/new", {
    pageTitle: "List your home",
    listing: {
      host: getUserIdentity(req.currentUser || res.locals.currentUser || {}),
    },
  });
});

app.post(
  "/listings",
  requireAuth(),
  upload.single("listing[image]"),
  asyncHandler(async (req, res) => {
    const currentUser = req.currentUser || res.locals.currentUser || {};
    const listingData = normalizeListingPayload(req.body.listing);
    await module.exports.enrichListingWithGeocode(listingData);
    const uploadResult = await module.exports.uploadListingImage(req.file);

    if (uploadResult?.secure_url) {
      listingData.image = uploadResult.secure_url;
    }

    listingData.host = {
      ...listingData.host,
      ...getUserIdentity(currentUser),
      name: getUserIdentity(currentUser).name || listingData.host.name || "StayFinder Host",
    };
    listingData.approvalStatus = isAdminIdentity(currentUser) ? "approved" : "pending";
    listingData.moderation = {
      reviewedBy: {},
      reviewedAt: null,
      note: "",
    };

    const listing = new Listing(listingData);
    await listing.save();
    res.redirect(`/listings/${listing._id}`);
  })
);

app.post(
  "/listings/:id/save",
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Listing not found");
    }

    const exists = await Listing.exists({ _id: id });
    if (!exists) {
      throw createError(404, "Listing not found");
    }

    const savedIds = parseSavedIds(req);
    const nextSavedIds = savedIds.includes(id)
      ? savedIds.filter((savedId) => savedId !== id)
      : [...savedIds, id];

    setSavedIds(res, nextSavedIds);
    res.redirect(req.get("Referrer") || "/listings");
  })
);

app.get(
  "/wishlists",
  asyncHandler(async (req, res) => {
    const savedIds = parseSavedIds(req);
    const listings = savedIds.length
      ? await Listing.find({ _id: { $in: savedIds } }).sort({ title: 1 })
      : [];

    res.render("wishlists/index", {
      pageTitle: "Saved stays",
      listings,
    });
  })
);

app.get(
  "/listings/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Listing not found");
    }

    const listing = await Listing.findById(id);
    if (!listing) {
      throw createError(404, "Listing not found");
    }

    if (!canViewListing(listing, req.currentUser || res.locals.currentUser || {})) {
      throw createError(404, "Listing not found");
    }

    await renderListingShow(req, res, listing);
  })
);

app.get(
  "/listings/:id/edit",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Listing not found");
    }

    const listing = await Listing.findById(id);
    if (!listing) {
      throw createError(404, "Listing not found");
    }

    if (!canManageListing(listing, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "You do not have permission to edit this listing");
    }

    res.render("listings/edit", {
      pageTitle: `Edit ${listing.title}`,
      listing,
    });
  })
);

app.put(
  "/listings/:id",
  requireAuth(),
  upload.single("listing[image]"),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Listing not found");
    }

    const listing = await Listing.findById(id);
    if (!listing) {
      throw createError(404, "Listing not found");
    }

    if (!canManageListing(listing, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "You do not have permission to edit this listing");
    }

    const listingData = normalizeListingPayload(req.body.listing);
    await module.exports.enrichListingWithGeocode(listingData);
    const uploadResult = await module.exports.uploadListingImage(req.file);

    if (uploadResult?.secure_url) {
      listingData.image = uploadResult.secure_url;
    }

    Object.assign(listing, listingData);
    listing.host = {
      ...(listing.host?.toObject ? listing.host.toObject() : listing.host || {}),
      ...getUserIdentity(req.currentUser || res.locals.currentUser || {}),
      name:
        getUserIdentity(req.currentUser || res.locals.currentUser || {}).name ||
        listing.host?.name ||
        "StayFinder Host",
    };

    if (!isAdminIdentity(req.currentUser || res.locals.currentUser || {})) {
      listing.approvalStatus = "pending";
      listing.moderation = {
        reviewedBy: {},
        reviewedAt: null,
        note: "",
      };
    }

    await listing.save();

    res.redirect(`/listings/${id}`);
  })
);

app.delete(
  "/listings/:id",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Listing not found");
    }

    const listing = await Listing.findById(id);
    if (!listing) {
      throw createError(404, "Listing not found");
    }

    if (!canManageListing(listing, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "You do not have permission to delete this listing");
    }

    await Promise.all([
      Listing.findByIdAndDelete(id),
      Booking.deleteMany({ listing: id }),
      Message.deleteMany({ listing: id }),
    ]);

    res.redirect("/listings");
  })
);

app.post(
  "/listings/:id/bookings",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const bookingInput = req.body.booking || {};
    const currentUser = req.currentUser || res.locals.currentUser || {};

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Listing not found");
    }

    const listing = await Listing.findById(id);
    if (!listing) {
      throw createError(404, "Listing not found");
    }

    if (!String(currentUser.uid || "").trim()) {
      return renderListingShow(req, res, listing, {
        status: 401,
        bookingError: "Log in to reserve this stay.",
        bookingValues: bookingInput,
      });
    }

    if (!isListingPublic(listing) && !isAdminIdentity(currentUser)) {
      throw createError(403, "This listing is pending review and cannot be booked yet.");
    }

    const nights = calculateNights(bookingInput.checkIn, bookingInput.checkOut);
    const guests = Number(bookingInput.guests || 0);
    const checkIn = getDateFromInput(bookingInput.checkIn);
    const checkOut = getDateFromInput(bookingInput.checkOut);
    const today = getDateFromInput(new Date().toISOString().split("T")[0]);
    const paymentOption = String(bookingInput.paymentOption || "online").trim();

    if (!["online", "checkout"].includes(paymentOption)) {
      return renderListingShow(req, res, listing, {
        status: 400,
        bookingError: "Choose a valid payment option.",
        bookingValues: bookingInput,
      });
    }

    if (!bookingInput.guestName || !bookingInput.email || !checkIn || !checkOut || nights < 1) {
      return renderListingShow(req, res, listing, {
        status: 400,
        bookingError: "Enter a guest name, email, check-in date, and a check-out date after check-in.",
        bookingValues: bookingInput,
      });
    }

    if (checkIn < today) {
      return renderListingShow(req, res, listing, {
        status: 400,
        bookingError: "Choose a check-in date from today onward.",
        bookingValues: bookingInput,
      });
    }

    if (guests < 1 || guests > Number(listing.guests || 1)) {
      return renderListingShow(req, res, listing, {
        status: 400,
        bookingError: `This stay can host up to ${listing.guests || 1} guests.`,
        bookingValues: bookingInput,
      });
    }

    const existingBooking = await Booking.findOne({
      listing: listing._id,
      status: { $ne: "cancelled" },
      "dates.checkIn": { $lt: checkOut },
      "dates.checkOut": { $gt: checkIn },
    });

    if (existingBooking) {
      return renderListingShow(req, res, listing, {
        status: 409,
        bookingError: "Those dates are already booked. Try a different stay window.",
        bookingValues: bookingInput,
      });
    }

    const totals = calculateBookingTotals(listing.price, nights);
    const booking = await Booking.create({
      listing: listing._id,
      listingSnapshot: {
        title: listing.title,
        location: listing.location,
        country: listing.country,
        image: getListingImage(listing),
        price: listing.price,
      },
      guest: {
        uid: currentUser.uid,
        name: currentUser.name || bookingInput.guestName,
        email: currentUser.email || bookingInput.email,
        phone: currentUser.phone || bookingInput.phone,
      },
      dates: { checkIn, checkOut },
      guests,
      message: bookingInput.message,
      nights,
      amounts: totals,
      payment: {
        method: paymentOption,
        provider: paymentOption === "checkout" ? "onsite" : "razorpay",
        status: "pending",
        currency: "INR",
        amount: moneyToPaise(totals.total),
      },
      status: "requested",
    });

    res.redirect(`/bookings/${booking._id}?created=1`);
  })
);

app.post(
  "/bookings/:id/payment/order",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Booking not found");
    }

    const booking = await Booking.findById(id).populate("listing");
    if (!booking) {
      throw createError(404, "Booking not found");
    }

    if (!canAccessBooking(booking, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "You do not have permission to pay for this booking");
    }

    if (!isBookingGuest(booking, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "Only the guest who created this booking can pay");
    }

    if (booking.status === "cancelled") {
      throw createError(409, "Cancelled bookings cannot be paid for");
    }

    if (booking.payment?.status === "paid") {
      return res.json({ bookingId: String(booking._id), alreadyPaid: true });
    }

    if ((booking.payment?.method || "online") !== "online") {
      throw createError(409, "This booking is set to pay at checkout");
    }

    if (booking.status !== "confirmed") {
      throw createError(409, "Wait for host approval before making payment");
    }

    const order = await module.exports.createRazorpayOrder(booking);

    booking.payment = {
      ...(booking.payment?.toObject ? booking.payment.toObject() : booking.payment || {}),
      provider: "razorpay",
      status: "pending",
      orderId: order.id,
      amount: moneyToPaise(booking.amounts?.total),
      currency: order.currency || "INR",
    };
    await booking.save();

    res.json({
      bookingId: String(booking._id),
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: RAZORPAY_KEY_ID,
      booking: {
        id: String(booking._id),
        title: booking.listingSnapshot?.title || "Stay booking",
        guestName: booking.guest?.name || "Guest",
        guestEmail: booking.guest?.email || "",
        total: moneyToPaise(booking.amounts?.total),
      },
    });
  })
);

app.post(
  "/bookings/:id/payment/verify",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const paymentInput = req.body.payment || {};

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Booking not found");
    }

    const booking = await Booking.findById(id).populate("listing");
    if (!booking) {
      throw createError(404, "Booking not found");
    }

    if (!canAccessBooking(booking, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "You do not have permission to verify this booking");
    }

    if (!isBookingGuest(booking, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "Only the guest who created this booking can verify payment");
    }

    if ((booking.payment?.method || "online") !== "online") {
      throw createError(409, "This booking uses pay-at-checkout");
    }

    if (!paymentInput.orderId || !paymentInput.paymentId || !paymentInput.signature) {
      throw createError(400, "Missing payment verification details");
    }

    if (!module.exports.verifyRazorpaySignature(paymentInput.orderId, paymentInput.paymentId, paymentInput.signature)) {
      booking.payment = {
        ...(booking.payment?.toObject ? booking.payment.toObject() : booking.payment || {}),
        status: "failed",
        orderId: String(paymentInput.orderId),
        paymentId: String(paymentInput.paymentId),
        signature: String(paymentInput.signature),
      };
      await booking.save();

      throw createError(400, "Payment verification failed");
    }

    booking.payment = {
      ...(booking.payment?.toObject ? booking.payment.toObject() : booking.payment || {}),
      status: "paid",
      orderId: String(paymentInput.orderId),
      paymentId: String(paymentInput.paymentId),
      signature: String(paymentInput.signature),
      paidAt: new Date(),
    };
    await booking.save();

    res.json({ ok: true, bookingId: String(booking._id) });
  })
);

app.post(
  "/bookings/:id/messages",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const messageInput = req.body.message || {};

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Booking not found");
    }

    const booking = await Booking.findById(id).populate("listing");
    if (!booking) {
      throw createError(404, "Booking not found");
    }

    if (!canAccessBooking(booking, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "You do not have permission to message on this booking");
    }

    const body = String(messageInput.body || "").trim();
    if (!body) {
      return renderBookingShow(req, res, booking, {
        status: 400,
        messageError: "Write a message before sending.",
        messageValues: messageInput,
      });
    }

    await Message.create({
      booking: booking._id,
      listing: booking.listing._id,
      sender: getMessageSender(req.currentUser || res.locals.currentUser || {}, booking),
      body,
    });

    res.redirect(`/bookings/${id}#messages`);
  })
);

app.post(
  "/listings/:id/reviews",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const reviewInput = req.body.review || {};
    const rating = Number(reviewInput.rating);
    const currentUser = req.currentUser || res.locals.currentUser || {};

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Listing not found");
    }

    const listing = await Listing.findById(id);
    if (!listing) {
      throw createError(404, "Listing not found");
    }

    if (!reviewInput.author || !reviewInput.comment || rating < 1 || rating > 5) {
      return renderListingShow(req, res, listing, {
        status: 400,
        reviewError: "Add your name, a rating from 1 to 5, and a short review.",
        reviewValues: reviewInput,
      });
    }

    listing.reviews.push({
      author: currentUser.name || reviewInput.author,
      rating,
      comment: reviewInput.comment,
    });
    recalculateListingRating(listing);
    await listing.save();

    res.redirect(`/listings/${id}#reviews`);
  })
);

app.get(
  "/trips",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const identity = getUserIdentity(req.currentUser || res.locals.currentUser || {});
    const bookings = await Booking.find({
      $or: buildIdentityConditions("guest", identity),
    }).sort({ createdAt: -1 });

    res.render("bookings/index", {
      pageTitle: "Trips",
      bookings,
    });
  })
);

app.get(
  "/bookings/:id",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Booking not found");
    }

    const booking = await Booking.findById(id).populate("listing");
    if (!booking) {
      throw createError(404, "Booking not found");
    }

    if (!canAccessBooking(booking, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "You do not have permission to view this booking");
    }

    await renderBookingShow(req, res, booking);
  })
);

app.patch(
  "/bookings/:id/cancel",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Booking not found");
    }

    const booking = await Booking.findById(id).populate("listing");
    if (!booking) {
      throw createError(404, "Booking not found");
    }

    if (!canAccessBooking(booking, req.currentUser || res.locals.currentUser || {})) {
      throw createError(403, "You do not have permission to cancel this booking");
    }

    const updatedBooking = await Booking.findByIdAndUpdate(id, { status: "cancelled" }, { new: true });
    if (!updatedBooking) {
      throw createError(404, "Booking not found");
    }

    res.redirect(`/bookings/${id}`);
  })
);

app.post(
  "/host/bookings/:id/respond",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const responseInput = req.body.response || {};
    const decision = String(responseInput.decision || "").trim();

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Booking not found");
    }

    if (!["approve", "decline"].includes(decision)) {
      throw createError(400, "Choose a valid response");
    }

    const booking = await Booking.findById(id).populate("listing");
    if (!booking) {
      throw createError(404, "Booking not found");
    }

    const currentUser = req.currentUser || res.locals.currentUser || {};
    if (!isAdminIdentity(currentUser) && !isBookingHost(booking, currentUser)) {
      throw createError(403, "You do not have permission to moderate this booking");
    }

    if (booking.status !== "requested") {
      throw createError(409, "This booking was already reviewed");
    }

    booking.status = decision === "approve" ? "confirmed" : "cancelled";
    await booking.save();

    res.redirect("/host/dashboard");
  })
);

app.get(
  "/admin",
  requireAuth(),
  requireAdmin(),
  asyncHandler(async (req, res) => {
    const [pendingListings, recentListings, recentBookings, recentMessages, totalListings, totalBookings, totalMessages] = await Promise.all([
      Listing.find({ approvalStatus: "pending" }).sort({ createdAt: -1 }),
      Listing.find({}).sort({ createdAt: -1 }).limit(8),
      Booking.find({}).populate("listing").sort({ createdAt: -1 }).limit(10),
      Message.find({}).populate("booking").sort({ createdAt: -1 }).limit(10),
      Listing.countDocuments({}),
      Booking.countDocuments({}),
      Message.countDocuments({}),
    ]);

    res.render("admin/dashboard", {
      pageTitle: "Admin dashboard",
      pendingListings,
      recentListings,
      recentBookings,
      recentMessages,
      stats: {
        totalListings,
        totalBookings,
        totalMessages,
        pendingListings: pendingListings.length,
      },
    });
  })
);

app.post(
  "/admin/listings/:id/moderate",
  requireAuth(),
  requireAdmin(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const moderationInput = req.body.moderation || {};
    const nextStatus = String(moderationInput.status || "").trim();

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Listing not found");
    }

    if (!["approved", "rejected"].includes(nextStatus)) {
      throw createError(400, "Choose a valid moderation status");
    }

    const listing = await Listing.findById(id);
    if (!listing) {
      throw createError(404, "Listing not found");
    }

    listing.approvalStatus = nextStatus;
    listing.moderation = {
      reviewedBy: getUserIdentity(req.currentUser || res.locals.currentUser || {}),
      reviewedAt: new Date(),
      note: String(moderationInput.note || "").trim(),
    };

    await listing.save();

    res.redirect("/admin");
  })
);

app.post(
  "/admin/bookings/:id/cancel",
  requireAuth(),
  requireAdmin(),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw createError(404, "Booking not found");
    }

    const booking = await Booking.findByIdAndUpdate(id, { status: "cancelled" }, { new: true });
    if (!booking) {
      throw createError(404, "Booking not found");
    }

    res.redirect("/admin");
  })
);

app.get(
  "/host/dashboard",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const identity = getUserIdentity(req.currentUser || res.locals.currentUser || {});
    const hostQuery = { $or: buildIdentityConditions("host", identity) };
    const [listings, bookings] = await Promise.all([
      Listing.find(hostQuery).sort({ createdAt: -1 }),
      Booking.find({}).populate("listing").sort({ createdAt: -1 }),
    ]);

    const activeBookings = bookings
      .filter((booking) => booking.status !== "cancelled")
      .filter((booking) => booking.listing && sameIdentity(booking.listing.host || {}, identity));
    const totalRevenue = activeBookings.reduce(
      (sum, booking) => sum + Number(booking.amounts?.total || 0),
      0
    );
    const averageRating =
      listings.reduce((sum, listing) => sum + Number(listing.rating || 0), 0) /
      Math.max(listings.filter((listing) => listing.rating).length, 1);

    res.render("host/dashboard", {
      pageTitle: "Host dashboard",
      listings,
      bookings,
      totalRevenue,
      activeBookings,
      averageRating,
    });
  })
);

app.use((req, res) => {
  res.status(404).render("error", {
    pageTitle: "Page not found",
    title: "Page not found",
    message: "The stay, trip, or page you are looking for does not exist.",
  });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).render("error", {
    pageTitle: "Something went wrong",
    title: err.status === 404 ? "Not found" : "Something went wrong",
    message: err.message || "Please try again in a moment.",
  });
});

async function main(uri = MONGO_URI) {
  await mongoose.connect(uri);
  if (resolveMongoClient) {
    resolveMongoClient(mongoose.connection.getClient());
  }
}

if (require.main === module) {
  main()
    .then(() => {
      console.log("MongoDB connection established successfully");
      app.listen(port, () => {
        console.log(`Server is running on port ${port}`);
      });
    })
    .catch((err) => {
      console.error("Error connecting to MongoDB:", err);
      process.exit(1);
    });
}

module.exports = {
  app,
  main,
  verifyFirebaseIdToken,
  enrichListingWithGeocode,
  uploadListingImage,
  createRazorpayOrder,
  verifyRazorpaySignature,
  ensureListingHasGeocode,
  mongoose,
  Listing,
  Booking,
  Message,
};
// restart trigger 2
