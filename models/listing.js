const mongoose = require("mongoose");

const defaultImage =
  "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?q=80&w=1200&auto=format&fit=crop";

const reviewSchema = new mongoose.Schema(
  {
    author: {
      type: String,
      trim: true,
      required: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      required: true,
    },
  },
  { timestamps: true }
);

const listingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    image: {
      type: String,
      default: defaultImage,
      set: (value) => (value && value.trim() ? value.trim() : defaultImage),
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    country: {
      type: String,
      required: true,
      trim: true,
    },
    formattedAddress: {
      type: String,
      trim: true,
      default: "",
    },
    placeId: {
      type: String,
      trim: true,
      default: "",
    },
    geometry: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number],
        default: undefined,
        validate: {
          validator(value) {
            return (
              !value ||
              (value.length === 2 &&
                value.every((coordinate) => Number.isFinite(coordinate)) &&
                value[0] >= -180 &&
                value[0] <= 180 &&
                value[1] >= -90 &&
                value[1] <= 90)
            );
          },
          message: "Listing coordinates must be [longitude, latitude].",
        },
      },
    },
    category: {
      type: String,
      default: "Trending",
      trim: true,
    },
    propertyType: {
      type: String,
      default: "Entire home",
      trim: true,
    },
    guests: {
      type: Number,
      default: 2,
      min: 1,
    },
    bedrooms: {
      type: Number,
      default: 1,
      min: 0,
    },
    beds: {
      type: Number,
      default: 1,
      min: 0,
    },
    baths: {
      type: Number,
      default: 1,
      min: 0,
    },
    amenities: {
      type: [String],
      default: ["Wifi", "Kitchen", "Self check-in"],
    },
    host: {
      uid: {
        type: String,
        trim: true,
        default: "",
      },
      name: {
        type: String,
        default: "StayFinder Host",
        trim: true,
      },
      email: {
        type: String,
        trim: true,
        default: "",
      },
      phone: {
        type: String,
        trim: true,
        default: "",
      },
      responseRate: {
        type: Number,
        default: 96,
        min: 0,
        max: 100,
      },
      yearsHosting: {
        type: Number,
        default: 3,
        min: 0,
      },
    },
    houseRules: {
      type: String,
      default: "Check in after 3:00 PM. Treat the home with care and respect quiet hours.",
      trim: true,
    },
    cancellationPolicy: {
      type: String,
      default: "Free cancellation for 48 hours after booking.",
      trim: true,
    },
    approvalStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "approved",
      trim: true,
    },
    moderation: {
      reviewedBy: {
        uid: {
          type: String,
          trim: true,
          default: "",
        },
        name: {
          type: String,
          trim: true,
          default: "",
        },
        email: {
          type: String,
          trim: true,
          default: "",
        },
      },
      reviewedAt: {
        type: Date,
        default: null,
      },
      note: {
        type: String,
        trim: true,
        default: "",
      },
    },
    reviews: {
      type: [reviewSchema],
      default: [],
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

const Listing = mongoose.model("Listing", listingSchema);

module.exports = Listing;
