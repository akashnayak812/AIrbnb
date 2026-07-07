require("dotenv").config();
const mongoose = require("mongoose");
const data = require("./data.js");
const Listing = require("../models/listing.js");
const Booking = require("../models/booking.js");

const MONGO_URL = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/worldexpo";

const categories = [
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

const amenitySets = [
  ["Wifi", "Kitchen", "Free parking", "Self check-in"],
  ["Wifi", "Pool", "Air conditioning", "Dedicated workspace"],
  ["Kitchen", "Hot tub", "Washer", "Free parking"],
  ["Wifi", "Pet friendly", "Self check-in", "Dedicated workspace"],
  ["Pool", "Kitchen", "Air conditioning", "Washer"],
];

const reviewTemplates = [
  {
    author: "Aarav",
    rating: 5,
    comment: "Beautiful stay, easy check-in, and the location was exactly what we needed.",
  },
  {
    author: "Maya",
    rating: 4,
    comment: "Comfortable space with thoughtful amenities and a very responsive host.",
  },
  {
    author: "Noah",
    rating: 5,
    comment: "The photos matched the stay and the neighborhood recommendations were excellent.",
  },
];

function enrichListing(listing, index) {
  const reviews = reviewTemplates.slice(0, (index % 3) + 1);
  const rating =
    reviews.reduce((sum, review) => sum + review.rating, 0) / Math.max(reviews.length, 1);

  return {
    ...listing,
    image: listing.image?.url || listing.image || "",
    category: categories[index % categories.length],
    propertyType: index % 5 === 0 ? "Private room" : "Entire home",
    guests: (index % 6) + 2,
    bedrooms: (index % 4) + 1,
    beds: (index % 5) + 1,
    baths: (index % 3) + 1,
    amenities: amenitySets[index % amenitySets.length],
    host: {
      name: ["Isha", "Rahul", "Sophia", "Liam", "Nora"][index % 5],
      responseRate: 92 + (index % 8),
      yearsHosting: (index % 7) + 1,
    },
    houseRules:
      "Check in after 3:00 PM. No parties. Please respect quiet hours and leave the home tidy.",
    cancellationPolicy:
      index % 2 === 0
        ? "Free cancellation for 48 hours after booking."
        : "Cancel up to 7 days before check-in for a partial refund.",
    reviews,
    rating: Number(rating.toFixed(2)),
    reviewCount: reviews.length,
  };
}

async function main() {
  await mongoose.connect(MONGO_URL);
}

const initDB = async () => {
  await Promise.all([Listing.deleteMany({}), Booking.deleteMany({})]);
  console.log("Existing listings and bookings deleted successfully.");

  const transformedData = data.data.map(enrichListing);
  await Listing.insertMany(transformedData);
  console.log("Sample listings inserted successfully.");
};

main()
  .then(initDB)
  .then(() => {
    console.log("Database initialization completed.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Error initializing database:", err);
    process.exit(1);
  });
