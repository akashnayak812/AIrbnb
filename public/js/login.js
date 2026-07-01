import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { auth } from "./firebase-config.js";

const authStatus = document.querySelector("#authStatus");
const googleLoginBtn = document.querySelector("#googleLoginBtn");
const emailAuthForm = document.querySelector("#emailAuthForm");
const emailSignupBtn = document.querySelector("#emailSignupBtn");
const phoneAuthForm = document.querySelector("#phoneAuthForm");
const otpVerifyForm = document.querySelector("#otpVerifyForm");
const signedInPanel = document.querySelector("#signedInPanel");
const signedInUser = document.querySelector("#signedInUser");
const logoutBtn = document.querySelector("#logoutBtn");

let confirmationResult;
let recaptchaVerifier;

function setStatus(message, type = "info") {
  authStatus.hidden = false;
  authStatus.textContent = message;
  authStatus.className = `auth-status ${type}`;
}

function getFriendlyError(error) {
  const messages = {
    "auth/email-already-in-use": "That email already has an account. Try logging in instead.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/invalid-phone-number": "Enter the mobile number with country code, for example +91 98765 43210.",
    "auth/invalid-verification-code": "That OTP is not correct. Check the code and try again.",
    "auth/popup-closed-by-user": "The Google sign-in popup was closed before finishing.",
    "auth/too-many-requests": "Too many attempts. Wait a bit, then try again.",
    "auth/user-not-found": "No account exists for that email. Create one first.",
    "auth/wrong-password": "The password is incorrect.",
  };

  return messages[error.code] || error.message || "Authentication failed. Please try again.";
}

function getRecaptchaVerifier() {
  if (!recaptchaVerifier) {
    recaptchaVerifier = new RecaptchaVerifier(auth, "recaptcha-container", {
      size: "normal",
    });
  }

  return recaptchaVerifier;
}

async function runAuthAction(action, successMessage) {
  try {
    setStatus("Working...", "info");
    await action();
    setStatus(successMessage, "success");
  } catch (error) {
    setStatus(getFriendlyError(error), "error");
  }
}

googleLoginBtn.addEventListener("click", () => {
  runAuthAction(async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, "Signed in with Google.");
});

emailAuthForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const email = document.querySelector("#authEmail").value.trim();
  const password = document.querySelector("#authPassword").value;

  runAuthAction(
    () => signInWithEmailAndPassword(auth, email, password),
    "Signed in with email."
  );
});

emailSignupBtn.addEventListener("click", () => {
  const email = document.querySelector("#authEmail").value.trim();
  const password = document.querySelector("#authPassword").value;

  runAuthAction(
    () => createUserWithEmailAndPassword(auth, email, password),
    "Account created and signed in."
  );
});

phoneAuthForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const phoneNumber = document.querySelector("#phoneNumber").value.trim();

  runAuthAction(async () => {
    confirmationResult = await signInWithPhoneNumber(auth, phoneNumber, getRecaptchaVerifier());
    otpVerifyForm.hidden = false;
  }, "OTP sent. Enter the verification code below.");
});

otpVerifyForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = document.querySelector("#otpCode").value.trim();

  runAuthAction(async () => {
    if (!confirmationResult) {
      throw new Error("Send an OTP before verifying.");
    }

    await confirmationResult.confirm(code);
  }, "Mobile number verified.");
});

logoutBtn.addEventListener("click", () => {
  runAuthAction(() => signOut(auth), "Signed out.");
});

onAuthStateChanged(auth, (user) => {
  signedInPanel.hidden = !user;

  if (user) {
    signedInUser.textContent = user.displayName || user.email || user.phoneNumber || "your account";
  }
});
