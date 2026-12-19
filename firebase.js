import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Configuration du projet GAMEX existant.
const firebaseConfig = {
  apiKey: "AIzaSyCIyKkhKmGg7uOEW8txMjSPhnz1YcSu8DA",
  authDomain: "gamex-b3eb0.firebaseapp.com",
  projectId: "gamex-b3eb0",
  storageBucket: "gamex-b3eb0.firebasestorage.app",
  messagingSenderId: "389003307916",
  appId: "1:389003307916:web:def638f01fe2e1de0404a9"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Cet UID doit correspondre au compte administrateur principal.
export const ADMIN_UID = "9J8sLpPRCYaiQs7d0TDoTZoNfur2";
