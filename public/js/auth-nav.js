import { onIdTokenChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { auth } from "./firebase-config.js";

const navAuthLink = document.querySelector("#navAuthLink");

if (navAuthLink) {
  onIdTokenChanged(auth, (user) => {
    if (!user) {
      navAuthLink.textContent = "Log in";
      navAuthLink.href = "/login";
      return;
    }

    navAuthLink.textContent = user.displayName || user.email || user.phoneNumber || "Account";
    navAuthLink.href = "/account";
  });
}

window.stayFinderSignOut = () => signOut(auth);
