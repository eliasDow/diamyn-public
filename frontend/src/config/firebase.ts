import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Get Firebase configuration from Vite environment variables
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Validate required Firebase configuration
const requiredFields = ["apiKey", "authDomain", "projectId"];
const missingFields = requiredFields.filter(
  (field) => !firebaseConfig[field as keyof typeof firebaseConfig],
);

if (missingFields.length > 0) {
  const errorMessage =
    `Missing Firebase configuration for: ${missingFields.join(", ")}. ` +
    "Please ensure your .env file contains all required VITE_FIREBASE_* variables. " +
    "See FIREBASE_SETUP.md for detailed instructions.";

  // Fail fast in production to prevent security issues
  if (import.meta.env.PROD) {
    throw new Error(errorMessage);
  } else {
    console.warn(`⚠️  ${errorMessage}`);
  }
}

// Use actual config or fail in production
const finalConfig = {
  apiKey:
    firebaseConfig.apiKey ||
    (import.meta.env.PROD ? undefined : "demo-api-key"),
  authDomain:
    firebaseConfig.authDomain ||
    (import.meta.env.PROD ? undefined : "demo-project.firebaseapp.com"),
  projectId:
    firebaseConfig.projectId ||
    (import.meta.env.PROD ? undefined : "demo-project"),
  storageBucket:
    firebaseConfig.storageBucket ||
    (import.meta.env.PROD ? undefined : "demo-project.appspot.com"),
  messagingSenderId:
    firebaseConfig.messagingSenderId ||
    (import.meta.env.PROD ? undefined : "123456789"),
  appId:
    firebaseConfig.appId ||
    (import.meta.env.PROD ? undefined : "1:123456789:web:abcdef123456"),
};

// Additional validation for production
if (
  import.meta.env.PROD &&
  Object.values(finalConfig).some((value) => value === undefined)
) {
  throw new Error(
    "Firebase configuration is incomplete for production deployment",
  );
}

// Initialize Firebase
const app = initializeApp(finalConfig);

// Initialize Firebase Authentication and get a reference to the service
export const auth = getAuth(app);

// Initialize Cloud Firestore and get a reference to the service
export const db = getFirestore(app);

export default app;
