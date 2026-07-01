import { onIdTokenChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { auth } from "./firebase-config.js";
import { clearServerSession, syncServerSession } from "./auth-session.js";

const loading = document.querySelector("#accountLoading");
const signedOut = document.querySelector("#accountSignedOut");
const dashboard = document.querySelector("#accountDashboard");
const accountName = document.querySelector("#accountName");
const accountIdentity = document.querySelector("#accountIdentity");
const logoutBtn = document.querySelector("#accountLogoutBtn");
const touristPanel = document.querySelector("#touristPanel");
const hostPanel = document.querySelector("#hostPanel");
const tabs = document.querySelectorAll("[data-account-tab]");

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatDate(value) {
  return value ? dateFormat.format(new Date(value)) : "";
}

function setText(selector, value) {
  const element = document.querySelector(selector);

  if (element) {
    element.textContent = value;
  }
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });
}

function emptyMessage(message, href, label) {
  return `
    <div class="empty-inline">
      ${escapeHtml(message)}
      ${href ? `<a class="text-link ms-2" href="${href}">${escapeHtml(label)}</a>` : ""}
    </div>
  `;
}

function bookingRow(booking) {
  const stay = booking.listingSnapshot || {};

  return `
    <article class="trip-row">
      <img src="${escapeHtml(stay.image || "")}" alt="${escapeHtml(stay.title || "Stay")}">
      <div class="trip-row-main">
        <p class="status-pill ${escapeHtml(booking.status)}">${escapeHtml(booking.status)}</p>
        <h2><a href="/bookings/${booking.id}">${escapeHtml(stay.title || "Stay booking")}</a></h2>
        <p>${escapeHtml(stay.location || "")}${stay.country ? `, ${escapeHtml(stay.country)}` : ""}</p>
        <p>${formatDate(booking.dates?.checkIn)} to ${formatDate(booking.dates?.checkOut)} · ${booking.guests} guests</p>
      </div>
      <div class="trip-row-price">
        <strong>${currency.format(Number(booking.amounts?.total || 0))}</strong>
        <a class="text-link" href="/bookings/${booking.id}">View details</a>
      </div>
    </article>
  `;
}

function listingRow(listing) {
  return `
    <article class="host-listing-row">
      <img src="${escapeHtml(listing.image || "")}" alt="${escapeHtml(listing.title)}">
      <div>
        <p class="status-pill ${escapeHtml(listing.approvalStatus || "approved")}">${escapeHtml(listing.approvalStatus || "approved")}</p>
        <h3><a href="/listings/${listing.id}">${escapeHtml(listing.title)}</a></h3>
        <p>${escapeHtml(listing.location)}, ${escapeHtml(listing.country)} · ${currency.format(Number(listing.price || 0))} night</p>
      </div>
      <a class="text-link" href="/listings/${listing.id}/edit">Edit</a>
    </article>
  `;
}

function hostBookingRow(booking) {
  const stay = booking.listingSnapshot || {};

  return `
    <article class="host-booking-row">
      <div>
        <p class="status-pill ${escapeHtml(booking.status)}">${escapeHtml(booking.status)}</p>
        <h3><a href="/bookings/${booking.id}">${escapeHtml(booking.guest?.name || "Guest")}</a></h3>
        <p>${escapeHtml(stay.title || "Stay booking")}</p>
        <p>${formatDate(booking.dates?.checkIn)} to ${formatDate(booking.dates?.checkOut)}</p>
      </div>
      <strong>${currency.format(Number(booking.amounts?.total || 0))}</strong>
    </article>
  `;
}

function renderDashboard(data) {
  setText("#touristTotalBookings", data.tourist.stats.totalBookings);
  setText("#touristActiveBookings", data.tourist.stats.activeBookings);
  setText("#touristSpent", currency.format(Number(data.tourist.stats.spent || 0)));
  setText("#hostListingCount", data.host.stats.listings);
  setText("#hostBookingCount", data.host.stats.bookings);
  setText("#hostMonthEarnings", currency.format(Number(data.host.stats.monthEarnings || 0)));
  setText("#hostTotalEarnings", currency.format(Number(data.host.stats.totalEarnings || 0)));

  document.querySelector("#touristBookings").innerHTML = data.tourist.bookings.length
    ? data.tourist.bookings.map(bookingRow).join("")
    : emptyMessage("No bookings found for this account yet.", "/listings", "Explore stays");

  document.querySelector("#hostListings").innerHTML = data.host.listings.length
    ? data.host.listings.map(listingRow).join("")
    : emptyMessage("No places are linked to this account yet.", "/listings/new", "Add listing");

  document.querySelector("#hostBookings").innerHTML = data.host.bookings.length
    ? data.host.bookings.map(hostBookingRow).join("")
    : emptyMessage("Bookings for your places will appear here.");
}

function switchTab(tabName) {
  tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.accountTab === tabName));
  touristPanel.hidden = tabName !== "tourist";
  hostPanel.hidden = tabName !== "host";
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => switchTab(tab.dataset.accountTab));
});

logoutBtn.addEventListener("click", () => signOut(auth));

onIdTokenChanged(auth, async (user) => {
  loading.hidden = true;

  if (!user) {
    await clearServerSession();
    dashboard.hidden = true;
    signedOut.hidden = false;
    return;
  }

  await syncServerSession(user);

  signedOut.hidden = true;
  dashboard.hidden = false;
  accountName.textContent = user.displayName || user.email || user.phoneNumber || "Your account";
  accountIdentity.textContent = user.email || user.phoneNumber || user.uid;

  const response = await fetch("/api/account/dashboard", {
    credentials: "same-origin",
  });

  if (response.status === 401) {
    signedOut.hidden = false;
    dashboard.hidden = true;
    return;
  }

  const data = await response.json();

  renderDashboard(data);
});
