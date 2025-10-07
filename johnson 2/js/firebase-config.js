// Firebase Configuration
// Replace these with your actual Firebase project credentials
const firebaseConfig = {
    apiKey: "AIzaSyCERXRk-FZBSJkOZ5LmAExZwdjXHE2F2M0",
    authDomain: "bug-tracker-885fe.firebaseapp.com",
    projectId: "bug-tracker-885fe",
    storageBucket: "bug-tracker-885fe.firebasestorage.app",
    messagingSenderId: "785174804873",
    appId: "1:785174804873:web:e07d88bacfa65491ab4958",
    measurementId: "G-HC5V0CQ4RZ"
};

// Initialize Firebase
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Platform Settings
export const PLATFORM_COMMISSION = 0.10; // 10% commission
