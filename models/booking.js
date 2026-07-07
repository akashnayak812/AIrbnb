const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Listing",
      required: true,
    },
    listingSnapshot: {
      title: String,
      location: String,
      country: String,
      image: String,
      price: Number,
    },
    guest: {
      uid: {
        type: String,
        trim: true,
        default: "",
      },
      name: {
        type: String,
        required: true,
        trim: true,
      },
      email: {
        type: String,
        required: true,
        trim: true,
      },
      phone: {
        type: String,
        trim: true,
      },
    },
    dates: {
      checkIn: {
        type: Date,
        required: true,
      },
      checkOut: {
        type: Date,
        required: true,
      },
    },
    guests: {
      type: Number,
      required: true,
      min: 1,
    },
    nights: {
      type: Number,
      required: true,
      min: 1,
    },
    amounts: {
      subtotal: {
        type: Number,
        required: true,
        min: 0,
      },
      cleaningFee: {
        type: Number,
        required: true,
        min: 0,
      },
      serviceFee: {
        type: Number,
        required: true,
        min: 0,
      },
      total: {
        type: Number,
        required: true,
        min: 0,
      },
    },
    message: {
      type: String,
      trim: true,
      default: "",
    },
    payment: {
      method: {
        type: String,
        enum: ["online", "checkout"],
        default: "online",
      },
      provider: {
        type: String,
        default: "razorpay",
        trim: true,
      },
      status: {
        type: String,
        enum: ["pending", "paid", "failed", "refunded"],
        default: "pending",
      },
      orderId: {
        type: String,
        default: "",
        trim: true,
      },
      paymentId: {
        type: String,
        default: "",
        trim: true,
      },
      signature: {
        type: String,
        default: "",
        trim: true,
      },
      currency: {
        type: String,
        default: "INR",
        trim: true,
      },
      amount: {
        type: Number,
        default: 0,
        min: 0,
      },
      paidAt: {
        type: Date,
        default: null,
      },
    },
    status: {
      type: String,
      enum: ["requested", "confirmed", "cancelled"],
      default: "requested",
    },
  },
  { timestamps: true }
);

const Booking = mongoose.model("Booking", bookingSchema);

module.exports = Booking;
