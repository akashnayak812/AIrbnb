import { onIdTokenChanged } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { auth } from "./firebase-config.js";
import { clearServerSession, syncServerSession } from "./auth-session.js";

function setIfEmpty(selector, value) {
  const field = document.querySelector(selector);

  if (field && value && !field.value) {
    field.value = value;
  }
}

function setValue(selector, value) {
  const field = document.querySelector(selector);

  if (field) {
    field.value = value || "";
  }
}

function setBookingAuthState(user) {
  const reserveStayBtn = document.querySelector("#reserveStayBtn");
  const bookingAuthNotice = document.querySelector("#bookingAuthNotice");
  const bookingFields = ["#guestUid", "#guestName", "#guestEmail", "#guestPhone"];

  if (reserveStayBtn) {
    reserveStayBtn.disabled = !user;
    reserveStayBtn.textContent = user ? "Reserve" : "Log in to reserve";
  }

  if (bookingAuthNotice) {
    bookingAuthNotice.hidden = !!user;
  }

  if (!user) {
    bookingFields.forEach((selector) => setValue(selector, ""));
  }
}

onIdTokenChanged(auth, async (user) => {
  if (!user) {
    await clearServerSession();
    setBookingAuthState(null);
    return;
  }

  await syncServerSession(user);

  setValue("#listingHostUid", user.uid);
  setValue("#listingHostEmail", user.email);
  setValue("#listingHostPhone", user.phoneNumber);
  setIfEmpty("#hostName", user.displayName || user.email || user.phoneNumber);

  setValue("#guestUid", user.uid);
  setIfEmpty("#guestName", user.displayName);
  setIfEmpty("#guestEmail", user.email);
  setIfEmpty("#guestPhone", user.phoneNumber);
  setBookingAuthState(user);
});
