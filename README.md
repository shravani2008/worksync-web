# WORKSYNC Web Admin Portal

Desktop-first React + Vite + Tailwind CSS Admin Dashboard for **WORKSYNC (Student Welfare Foundation)**, sharing the exact same Firebase project (`worksync-429ab`), Firestore database, security rules (`firestore.rules`), and business rules as the WORKSYNC Android application (`C:\Users\Shree\AndroidStudioProjects\worksync2`).

## 1. Local Setup

1. Install dependencies:
   ```powershell
   cd C:\Users\Shree\AndroidStudioProjects\worksync-web
   npm install
   ```
2. Register a **Web App** inside **Firebase Console → `worksync-429ab` → Project Settings → Your apps** (and ensure `localhost` is enabled in **Authentication → Settings → Authorized domains** for Google Sign-In).
3. Copy `.env.local.example` to `.env.local` and paste your public Firebase Web SDK configuration:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=worksync-429ab.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=worksync-429ab
   VITE_FIREBASE_STORAGE_BUCKET=worksync-429ab.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=502125451666
   VITE_FIREBASE_APP_ID=...
   ```
4. Start the local dev server:
   ```powershell
   npm run dev
   ```
5. Run domain calculator unit tests:
   ```powershell
   npm test
   ```

## 2. Authorized Admin Access
Only `coo@samiti.org` and `08shravanipatil@gmail.com` can sign in (Email/Password or Google Sign-In), enforced by both Firebase Auth checks and `firestore.rules`.
