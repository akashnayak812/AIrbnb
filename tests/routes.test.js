process.env.MONGO_URI = "mongodb://127.0.0.1:27017/worldexpo_test";
const request = require("supertest");
const appModule = require("../app");
const { app, main, Listing, Booking, Message, mongoose } = appModule;

// Mock external service functions that app.js references via module.exports
appModule.verifyFirebaseIdToken = jest.fn();
appModule.enrichListingWithGeocode = jest.fn();
appModule.uploadListingImage = jest.fn();
appModule.createRazorpayOrder = jest.fn();
appModule.verifyRazorpaySignature = jest.fn();
appModule.ensureListingHasGeocode = jest.fn();

describe("Route Tests", () => {
  let dbConnection;

  beforeAll(async () => {
    // Connect to clean test database
    const testMongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/worldexpo_test";
    await main(testMongoUri);
  });

  afterAll(async () => {
    // Drop test database and close connection
    if (mongoose.connection.db) {
      await mongoose.connection.db.dropDatabase();
    }
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    // Clear collections for test isolation
    await Listing.deleteMany({});
    await Booking.deleteMany({});
    await Message.deleteMany({});

    // Reset mocks
    appModule.verifyFirebaseIdToken.mockReset();
    appModule.enrichListingWithGeocode.mockReset();
    appModule.uploadListingImage.mockReset();
    appModule.createRazorpayOrder.mockReset();
    appModule.verifyRazorpaySignature.mockReset();
    appModule.ensureListingHasGeocode.mockReset();

    // Default mock implementations
    appModule.enrichListingWithGeocode.mockImplementation(async (data) => data);
    appModule.uploadListingImage.mockResolvedValue({ secure_url: "https://example.com/mock-image.jpg" });
    appModule.ensureListingHasGeocode.mockResolvedValue();
  });

  describe("GET /_health", () => {
    it("should return status 200 and OK status", async () => {
      const res = await request(app).get("/_health");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("OK");
      expect(res.body).toHaveProperty("uptime");
    });
  });

  describe("Authentication & Session", () => {
    it("should sign in and set session cookie for a valid token", async () => {
      const mockUser = { uid: "user_123", email: "user@example.com", name: "John Doe" };
      appModule.verifyFirebaseIdToken.mockResolvedValue(mockUser);

      const res = await request(app)
        .post("/auth/session")
        .send({ idToken: "valid_token" });

      expect(res.status).toBe(200);
      expect(res.body.currentUser).toEqual(mockUser);
      expect(res.headers["set-cookie"][0]).toContain("stayFinderSession=valid_token");
    });

    it("should return 401 when token is invalid", async () => {
      appModule.verifyFirebaseIdToken.mockResolvedValue(null);

      const res = await request(app)
        .post("/auth/session")
        .send({ idToken: "invalid_token" });

      expect(res.status).toBe(401);
      expect(res.headers["set-cookie"]).toBeUndefined();
    });

    it("should logout and clear session cookie", async () => {
      const res = await request(app).delete("/auth/session");
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.headers["set-cookie"][0]).toContain("stayFinderSession=;");
    });
  });

  describe("Listings CRUD", () => {
    const defaultListingData = {
      title: "Cozy Beach Hut",
      description: "Beautiful hut by the ocean",
      price: 2000,
      location: "Goa",
      country: "India",
      guests: 2,
      bedrooms: 1,
      beds: 1,
      baths: 1,
      category: "Trending",
      propertyType: "Entire room",
    };

    it("should list only approved listings for anonymous users", async () => {
      // Create one approved and one pending listing
      await Listing.create({
        ...defaultListingData,
        title: "Approved Hut",
        approvalStatus: "approved",
      });
      await Listing.create({
        ...defaultListingData,
        title: "Pending Hut",
        approvalStatus: "pending",
      });

      const res = await request(app).get("/listings");
      expect(res.status).toBe(200);
      expect(res.text).toContain("Approved Hut");
      expect(res.text).not.toContain("Pending Hut");
    });

    it("should block creating a listing if unauthenticated", async () => {
      const res = await request(app)
        .post("/listings")
        .send({ listing: defaultListingData });

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain("/login");
    });

    it("should create a listing with pending status for a regular host", async () => {
      const mockUser = { uid: "host_123", email: "host@example.com", name: "Host User" };
      appModule.verifyFirebaseIdToken.mockResolvedValue(mockUser);

      const res = await request(app)
        .post("/listings")
        .set("Cookie", ["stayFinderSession=host_token"])
        .send({ listing: defaultListingData });

      expect(res.status).toBe(302); // Redirect to show listing

      const listing = await Listing.findOne({ title: "Cozy Beach Hut" });
      expect(listing).toBeDefined();
      expect(listing.approvalStatus).toBe("pending");
      expect(listing.host.uid).toBe("host_123");
    });

    it("should auto-approve a listing created by an allowlisted admin", async () => {
      const adminEmail = "akashswaero@gmail.com";
      const mockAdmin = { uid: "admin_123", email: adminEmail, name: "Admin User" };
      appModule.verifyFirebaseIdToken.mockResolvedValue(mockAdmin);

      const res = await request(app)
        .post("/listings")
        .set("Cookie", ["stayFinderSession=admin_token"])
        .send({ listing: defaultListingData });

      expect(res.status).toBe(302);

      const listing = await Listing.findOne({ title: "Cozy Beach Hut" });
      expect(listing).toBeDefined();
      expect(listing.approvalStatus).toBe("approved");
    });

    it("should show approved listings to anyone", async () => {
      const listing = await Listing.create({
        ...defaultListingData,
        approvalStatus: "approved",
      });

      const res = await request(app).get(`/listings/${listing._id}`);
      expect(res.status).toBe(200);
      expect(res.text).toContain("Cozy Beach Hut");
    });

    it("should block showing pending listing to non-owners", async () => {
      const listing = await Listing.create({
        ...defaultListingData,
        approvalStatus: "pending",
        host: { uid: "host_123", email: "host@example.com", name: "Host" },
      });

      const mockVisitor = { uid: "visitor_123", email: "visitor@example.com", name: "Visitor" };
      appModule.verifyFirebaseIdToken.mockResolvedValue(mockVisitor);

      const res = await request(app)
        .get(`/listings/${listing._id}`)
        .set("Cookie", ["stayFinderSession=visitor_token"]);

      expect(res.status).toBe(404); // returns 404 per app design
    });

    it("should allow editing listing for the owner", async () => {
      const hostUser = { uid: "host_123", email: "host@example.com", name: "Host" };
      const listing = await Listing.create({
        ...defaultListingData,
        host: hostUser,
      });

      appModule.verifyFirebaseIdToken.mockResolvedValue(hostUser);

      const res = await request(app)
        .put(`/listings/${listing._id}`)
        .set("Cookie", ["stayFinderSession=host_token"])
        .send({ listing: { ...defaultListingData, title: "Updated Hut Title" } });

      expect(res.status).toBe(302);

      const updated = await Listing.findById(listing._id);
      expect(updated.title).toBe("Updated Hut Title");
    });

    it("should block updating listing if not the owner", async () => {
      const hostUser = { uid: "host_123", email: "host@example.com", name: "Host" };
      const listing = await Listing.create({
        ...defaultListingData,
        host: hostUser,
      });

      const visitorUser = { uid: "visitor_123", email: "visitor@example.com", name: "Visitor" };
      appModule.verifyFirebaseIdToken.mockResolvedValue(visitorUser);

      const res = await request(app)
        .put(`/listings/${listing._id}`)
        .set("Cookie", ["stayFinderSession=visitor_token"])
        .send({ listing: { ...defaultListingData, title: "Hacked Title" } });

      expect(res.status).toBe(403);
    });

    it("should delete listing by listing owner", async () => {
      const hostUser = { uid: "host_123", email: "host@example.com", name: "Host" };
      const listing = await Listing.create({
        ...defaultListingData,
        host: hostUser,
      });

      appModule.verifyFirebaseIdToken.mockResolvedValue(hostUser);

      const res = await request(app)
        .delete(`/listings/${listing._id}`)
        .set("Cookie", ["stayFinderSession=host_token"]);

      expect(res.status).toBe(302);

      const deleted = await Listing.findById(listing._id);
      expect(deleted).toBeNull();
    });
  });

  describe("Bookings & Payments", () => {
    let listing;
    const guestUser = { uid: "guest_123", email: "guest@example.com", name: "Guest User" };
    const hostUser = { uid: "host_123", email: "host@example.com", name: "Host User" };

    beforeEach(async () => {
      listing = await Listing.create({
        title: "Grand Palace",
        price: 1000,
        location: "Delhi",
        country: "India",
        guests: 4,
        approvalStatus: "approved",
        host: hostUser,
      });
    });

    it("should create booking request successfully for valid payload", async () => {
      appModule.verifyFirebaseIdToken.mockResolvedValue(guestUser);

      const checkIn = new Date();
      checkIn.setDate(checkIn.getDate() + 1); // tomorrow
      const checkOut = new Date();
      checkOut.setDate(checkOut.getDate() + 3); // 2 nights

      const checkInStr = checkIn.toISOString().split("T")[0];
      const checkOutStr = checkOut.toISOString().split("T")[0];

      const res = await request(app)
        .post(`/listings/${listing._id}/bookings`)
        .set("Cookie", ["stayFinderSession=guest_token"])
        .send({
          booking: {
            guestName: "Guest User",
            email: "guest@example.com",
            checkIn: checkInStr,
            checkOut: checkOutStr,
            guests: 2,
            paymentOption: "online",
            message: "Excited to stay!",
          },
        });

      expect(res.status).toBe(302); // Redirect to booking confirmation

      const booking = await Booking.findOne({ listing: listing._id });
      expect(booking).toBeDefined();
      expect(booking.status).toBe("requested");
      expect(booking.nights).toBe(2);
      expect(booking.amounts.total).toBe(2400); // 2000 subtotal + 120 cleaning + 280 service fee
    });

    it("should reject booking overlap", async () => {
      const checkIn = new Date();
      checkIn.setDate(checkIn.getDate() + 1);
      const checkOut = new Date();
      checkOut.setDate(checkOut.getDate() + 3);

      // Create pre-existing confirmed booking
      await Booking.create({
        listing: listing._id,
        guest: guestUser,
        dates: { checkIn, checkOut },
        status: "confirmed",
        nights: 2,
        guests: 2,
        amounts: { subtotal: 2000, cleaningFee: 120, serviceFee: 280, total: 2400 },
      });

      appModule.verifyFirebaseIdToken.mockResolvedValue(guestUser);

      const res = await request(app)
        .post(`/listings/${listing._id}/bookings`)
        .set("Cookie", ["stayFinderSession=guest_token"])
        .send({
          booking: {
            guestName: "Another Guest",
            email: "other@example.com",
            checkIn: checkIn.toISOString().split("T")[0],
            checkOut: checkOut.toISOString().split("T")[0],
            guests: 2,
            paymentOption: "online",
          },
        });

      expect(res.status).toBe(409); // conflict
    });

    it("should perform Razorpay checkout flow", async () => {
      const checkIn = new Date();
      checkIn.setDate(checkIn.getDate() + 1);
      const checkOut = new Date();
      checkOut.setDate(checkOut.getDate() + 2);

      const booking = await Booking.create({
        listing: listing._id,
        listingSnapshot: { title: "Grand Palace", price: 1000, location: "Delhi", country: "India" },
        guest: guestUser,
        dates: { checkIn, checkOut },
        nights: 1,
        guests: 2,
        amounts: { subtotal: 1000, cleaningFee: 120, serviceFee: 140, total: 1260 },
        payment: { method: "online", status: "pending" },
        status: "confirmed", // Host has approved
      });

      appModule.verifyFirebaseIdToken.mockResolvedValue(guestUser);
      appModule.createRazorpayOrder.mockResolvedValue({ id: "order_xyz", currency: "INR", amount: 126000 });

      // Request payment order
      const orderRes = await request(app)
        .post(`/bookings/${booking._id}/payment/order`)
        .set("Cookie", ["stayFinderSession=guest_token"]);

      expect(orderRes.status).toBe(200);
      expect(orderRes.body.orderId).toBe("order_xyz");

      // Verify payment signature
      appModule.verifyRazorpaySignature.mockReturnValue(true);

      const verifyRes = await request(app)
        .post(`/bookings/${booking._id}/payment/verify`)
        .set("Cookie", ["stayFinderSession=guest_token"])
        .send({
          payment: {
            orderId: "order_xyz",
            paymentId: "pay_abc",
            signature: "sig_123",
          },
        });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.ok).toBe(true);

      const updatedBooking = await Booking.findById(booking._id);
      expect(updatedBooking.payment.status).toBe("paid");
    });
  });

  describe("Host & Admin Workflows", () => {
    let listing;
    let booking;
    const guestUser = { uid: "guest_123", email: "guest@example.com", name: "Guest" };
    const hostUser = { uid: "host_123", email: "host@example.com", name: "Host" };
    const adminUser = { uid: "admin_123", email: "akashswaero@gmail.com", name: "Admin" };

    beforeEach(async () => {
      listing = await Listing.create({
        title: "Mountain Villa",
        price: 5000,
        location: "Manali",
        country: "India",
        approvalStatus: "pending",
        host: hostUser,
      });

      booking = await Booking.create({
        listing: listing._id,
        listingSnapshot: { title: "Mountain Villa", price: 5000, location: "Manali", country: "India" },
        guest: guestUser,
        dates: { checkIn: new Date(), checkOut: new Date() },
        status: "requested",
        nights: 1,
        guests: 1,
        amounts: { subtotal: 5000, cleaningFee: 600, serviceFee: 700, total: 6300 },
      });
    });

    it("should restrict admin dashboard access to allowlisted admins", async () => {
      // 1. Unauthenticated gets redirected
      const res1 = await request(app).get("/admin");
      expect(res1.status).toBe(302);

      // 2. Host user gets 403
      appModule.verifyFirebaseIdToken.mockResolvedValue(hostUser);
      const res2 = await request(app)
        .get("/admin")
        .set("Cookie", ["stayFinderSession=host_token"]);
      expect(res2.status).toBe(403);

      // 3. Admin gets 200
      appModule.verifyFirebaseIdToken.mockResolvedValue(adminUser);
      const res3 = await request(app)
        .get("/admin")
        .set("Cookie", ["stayFinderSession=admin_token"]);
      expect(res3.status).toBe(200);
    });

    it("should moderate listings via admin approval", async () => {
      appModule.verifyFirebaseIdToken.mockResolvedValue(adminUser);

      const res = await request(app)
        .post(`/admin/listings/${listing._id}/moderate`)
        .set("Cookie", ["stayFinderSession=admin_token"])
        .send({ moderation: { status: "approved", note: "Looks good" } });

      expect(res.status).toBe(302);

      const moderated = await Listing.findById(listing._id);
      expect(moderated.approvalStatus).toBe("approved");
      expect(moderated.moderation.note).toBe("Looks good");
    });

    it("should respond to bookings via host response", async () => {
      appModule.verifyFirebaseIdToken.mockResolvedValue(hostUser);

      const res = await request(app)
        .post(`/host/bookings/${booking._id}/respond`)
        .set("Cookie", ["stayFinderSession=host_token"])
        .send({ response: { decision: "approve" } });

      expect(res.status).toBe(302);

      const approvedBooking = await Booking.findById(booking._id);
      expect(approvedBooking.status).toBe("confirmed");
    });

    it("should allow admin to cancel a booking", async () => {
      appModule.verifyFirebaseIdToken.mockResolvedValue(adminUser);

      const res = await request(app)
        .post(`/admin/bookings/${booking._id}/cancel`)
        .set("Cookie", ["stayFinderSession=admin_token"]);

      expect(res.status).toBe(302);

      const cancelledBooking = await Booking.findById(booking._id);
      expect(cancelledBooking.status).toBe("cancelled");
    });
  });
});
