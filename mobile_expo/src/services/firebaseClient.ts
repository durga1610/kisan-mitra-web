import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import * as fbAuth from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';
import { FirebaseConfig } from '../config/apiConfig';

let _app: FirebaseApp | null = null;
let _auth: fbAuth.Auth | null = null;
let _db: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (_app) return _app;
  _app = getApps().length > 0 ? getApp() : initializeApp(FirebaseConfig);
  return _app;
}

export function getFirebaseAuth(): fbAuth.Auth {
  if (_auth) return _auth;
  const app = getFirebaseApp();
  try {
    const getRNPersistence = (fbAuth as any).getReactNativePersistence;
    if (typeof getRNPersistence === 'function') {
      _auth = fbAuth.initializeAuth(app, {
        persistence: getRNPersistence(AsyncStorage),
      });
      return _auth;
    }
  } catch {
    // Already initialized (e.g. Fast Refresh); retrieve existing instance below
  }
  _auth = fbAuth.getAuth(app);
  return _auth;
}

export function getFirebaseDb(): Firestore {
  if (_db) return _db;
  _db = getFirestore(getFirebaseApp());
  return _db;
}
