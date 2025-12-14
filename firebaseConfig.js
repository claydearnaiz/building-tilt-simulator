/**
 * Firebase Configuration for Expo/React Native
 */

import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: "AIzaSyAZ5zS23CuMj6kpvnMFGmUCLWpbbUMjqNg",
  authDomain: "building-tilt.firebaseapp.com",
  databaseURL: "https://building-tilt-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "building-tilt",
  storageBucket: "building-tilt.firebasestorage.app",
  messagingSenderId: "768792471542",
  appId: "1:768792471542:web:e98555e2051f9100df09d7"
};

let app = null;
let database = null;

try {
  app = initializeApp(firebaseConfig);
  database = getDatabase(app);
  console.log('Firebase initialized successfully');
} catch (error) {
  console.error('Firebase initialization error:', error);
}

export { database };
