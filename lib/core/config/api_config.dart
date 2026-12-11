import 'package:flutter/foundation.dart';

class ApiConfig {
  ApiConfig._();

  // OpenWeather API Key
  static const String openWeatherApiKey = String.fromEnvironment('OPENWEATHER_API_KEY', defaultValue: 'YOUR_OPENWEATHER_API_KEY');

  static const String geminiApiKey = String.fromEnvironment('GEMINI_API_KEY', defaultValue: 'YOUR_GEMINI_API_KEY');

  // Gemini model for text-only tasks
  static const String geminiModel = 'gemini-2.5-flash';
  
  // Gemini model for vision/image tasks
  static const String geminiVisionModel = 'gemini-2.5-flash';

  // Custom AI Backend URL
  // Uses CUSTOM_AI_BACKEND_URL if set; local FastAPI in Web debug mode, Render in Release, or 10.0.2.2:8000 for Android emulator
  static String get customAiBackendUrl {
    const customUrl = String.fromEnvironment('CUSTOM_AI_BACKEND_URL');
    if (customUrl.isNotEmpty) return customUrl;
    if (kIsWeb && !kReleaseMode) {
      return 'http://127.0.0.1:8000';
    }
    if (kIsWeb || kReleaseMode) {
      return 'https://kisan-mitra-backend-v2.onrender.com';
    }
    return 'http://10.0.2.2:8000';
  }

  // Mandi (Market) Data API — data.gov.in (Ministry of Agriculture)
  static const String mandiApiKey = String.fromEnvironment('MANDI_API_KEY', defaultValue: 'YOUR_MANDI_API_KEY'); 
  static const String mandiApiBaseUrl = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';

  // Toggle to completely disable Firebase Storage upload/download attempts
  static const bool enableFirebaseStorage = bool.fromEnvironment('ENABLE_FIREBASE_STORAGE', defaultValue: false);
}
