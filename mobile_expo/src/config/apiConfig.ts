export const ApiConfig = {
  backendUrl:
    process.env.EXPO_PUBLIC_BACKEND_URL?.trim() ||
    'https://kisan-mitra-backend-v2.onrender.com',
  mandiPrimaryUrl:
    'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070',
  mandiSecondaryUrl:
    'https://api.data.gov.in/resource/35985678-0d79-46b4-9ed6-6f13308a1d24',
  mandiApiKey: process.env.EXPO_PUBLIC_MANDI_API_KEY?.trim() || '',
};

export const FirebaseConfig = {
  apiKey:
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY?.trim() ||
    'AIzaSyAnrcoyypgPXyPMcP80uYKgrn3ll4n9Xtk',
  authDomain: 'kisanmitra-b9790.firebaseapp.com',
  projectId: 'kisanmitra-b9790',
  storageBucket: 'kisanmitra-b9790.firebasestorage.app',
  messagingSenderId: '957430701914',
  appId: '1:957430701914:web:4adece965eb0e689fd5d63',
};
