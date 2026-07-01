import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-analytics.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDJ1bjHfNwTw-kbLAQW135x5j9jqHhnCdA",
  authDomain: "stays-60a1a.firebaseapp.com",
  projectId: "stays-60a1a",
  storageBucket: "stays-60a1a.firebasestorage.app",
  messagingSenderId: "75960206660",
  appId: "1:75960206660:web:8d340745b871a9e5f38311",
  measurementId: "G-ZR8KTGRX3H",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

isSupported()
  .then((supported) => {
    if (supported) {
      getAnalytics(app);
    }
  })
  .catch(() => {});
