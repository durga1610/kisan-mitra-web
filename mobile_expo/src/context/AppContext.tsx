import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { deleteUser, onAuthStateChanged, signOut, User } from 'firebase/auth';
import { ApiConfig } from '../config/apiConfig';
import { FarmModel, MarketPrice, UserModel, WeatherModel } from '../types/models';
import { getFirebaseAuth } from '../services/firebaseClient';
import {
  createFarmDoc,
  deleteAllUserData,
  deleteFarmDoc,
  saveFarmPlantedCrops,
  subscribeUserFarms,
  subscribeUserProfile,
  updateFarmCoords,
  updateFarmDoc,
  updateUserDoc,
} from '../services/firestoreService';
import { authorizedFetch } from '../services/apiClient';
import {
  fetchOpenMeteoWeather,
  geocodeLocationAddress,
  getFreshCachedWeather,
  parseBackendWeather,
  reverseGeocodeNominatim,
  saveCachedWeather,
} from '../services/weatherService';
import { fetchLiveMarketPrices } from '../services/marketService';
import { translateText } from '../localization/translations';

const LANG_STORAGE_KEY = 'app_language';

export interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  userProfile: UserModel | null;
  farms: FarmModel[];
  farmsLoading: boolean;
  selectedFarm: FarmModel | null;
  language: string;
  setLanguage: (langCode: string) => Promise<void>;
  t: (key: string) => string;
  weather: WeatherModel | null;
  weatherLoading: boolean;
  weatherError: string | null;
  weatherLastUpdated: string | null;
  detectedLocationName: string;
  marketPrices: MarketPrice[];
  marketLoading: boolean;
  marketError: string | null;
  marketLastUpdated: string | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  refreshWeather: (forceRefresh?: boolean) => Promise<void>;
  refreshMarket: () => Promise<void>;
  selectFarm: (farmId: string) => Promise<void>;
  createFarm: (farmInput: Omit<FarmModel, 'id' | 'ownerId' | 'updatedAt'>) => Promise<string>;
  updateFarm: (farmId: string, patch: Partial<Omit<FarmModel, 'id'>>) => Promise<void>;
  deleteFarm: (farmId: string) => Promise<void>;
  plantCrop: (farm: FarmModel, cropName: string, landArea: number) => Promise<void>;
  updateCropArea: (farm: FarmModel, cropName: string, newArea: number) => Promise<void>;
  deleteCrop: (farm: FarmModel, cropName: string) => Promise<void>;
  saveUserProfile: (patch: Partial<UserModel>) => Promise<void>;
  signOutUser: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<UserModel | null>(null);
  const [farms, setFarms] = useState<FarmModel[]>([]);
  const [farmsLoading, setFarmsLoading] = useState(true);
  const [language, setLanguageState] = useState('en');

  const [weather, setWeather] = useState<WeatherModel | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherLastUpdated, setWeatherLastUpdated] = useState<string | null>(null);
  const [detectedLocationName, setDetectedLocationName] = useState('Detecting location...');

  const [marketPrices, setMarketPrices] = useState<MarketPrice[]>([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [marketLastUpdated, setMarketLastUpdated] = useState<string | null>(null);

  const geocodedAttempted = useRef<Set<string>>(new Set());

  useEffect(() => {
    AsyncStorage.getItem(LANG_STORAGE_KEY)
      .then((saved) => {
        if (saved) setLanguageState(saved);
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback(async (langCode: string) => {
    setLanguageState(langCode);
    try {
      await AsyncStorage.setItem(LANG_STORAGE_KEY, langCode);
    } catch {
      // ignore storage error
    }
  }, []);

  const t = useCallback((key: string) => translateText(language, key), [language]);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const current = getFirebaseAuth().currentUser;
    if (!current) return null;
    return current.getIdToken(forceRefresh);
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthLoading(false);
      if (!fbUser) {
        setUserProfile(null);
        setFarms([]);
        setWeather(null);
        setWeatherError(null);
        setWeatherLastUpdated(null);
        setMarketPrices([]);
        setMarketError(null);
        setMarketLastUpdated(null);
        setFarmsLoading(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    setFarmsLoading(true);

    const unsubProfile = subscribeUserProfile(
      user.uid,
      {
        displayName: user.displayName,
        email: user.email,
        phoneNumber: user.phoneNumber,
        photoURL: user.photoURL,
      },
      setUserProfile,
    );

    const unsubFarms = subscribeUserFarms(user.uid, (loaded) => {
      setFarms(loaded);
      setFarmsLoading(false);
      loaded.forEach(async (farm) => {
        if ((farm.latitude == null || farm.longitude == null) && !geocodedAttempted.current.has(farm.id)) {
          geocodedAttempted.current.add(farm.id);
          const geo = await geocodeLocationAddress(farm.village, farm.district, farm.state);
          if (geo) {
            updateFarmCoords(farm.id, geo.latitude, geo.longitude).catch(() => {});
          }
        }
      });
    });

    return () => {
      unsubProfile();
      unsubFarms();
    };
  }, [user?.uid]);

  const selectedFarm = useMemo(() => {
    if (farms.length === 0) return null;
    if (userProfile?.selectedFarmId) {
      const match = farms.find((f) => f.id === userProfile.selectedFarmId);
      if (match) return match;
    }
    return farms[0];
  }, [farms, userProfile?.selectedFarmId]);

  const refreshWeather = useCallback(
    async (forceRefresh = false) => {
      if (!user) return;
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        let lat: number | null = null;
        let lon: number | null = null;
        let resolvedName = 'Unknown Location';

        if (selectedFarm) {
          const v = selectedFarm.village.trim();
          const d = selectedFarm.district.trim();
          const s = selectedFarm.state.trim();
          resolvedName = v && d ? `${v}, ${d}` : d ? d : s || 'Unknown Location';
          setDetectedLocationName(resolvedName);
          lat = selectedFarm.latitude ?? null;
          lon = selectedFarm.longitude ?? null;
          if (lat == null || lon == null) {
            const geo = await geocodeLocationAddress(v, d, s);
            if (geo) {
              lat = geo.latitude;
              lon = geo.longitude;
            }
          }
        } else {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status === 'granted') {
            const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            lat = pos.coords.latitude;
            lon = pos.coords.longitude;
            const addr = await reverseGeocodeNominatim(lat, lon);
            resolvedName =
              addr.district && addr.state
                ? `${addr.district}, ${addr.state}`
                : addr.district || addr.state || 'Unknown Location';
            setDetectedLocationName(resolvedName);
          }
        }

        if (lat == null || lon == null) {
          throw new Error('Coordinates unavailable');
        }

        if (!forceRefresh) {
          const cached = await getFreshCachedWeather(lat, lon);
          if (cached) {
            setWeather(cached);
            setWeatherLastUpdated(new Date().toISOString());
            return;
          }
        }

        try {
          const resp = await authorizedFetch(
            `${ApiConfig.backendUrl}/api/v1/weather?lat=${lat}&lon=${lon}&lang=${language}`,
            getIdToken,
            { method: 'GET' },
            14000,
          );
          if (resp.ok) {
            const data = await resp.json();
            const parsed = parseBackendWeather(data, resolvedName);
            await saveCachedWeather(lat, lon, parsed);
            setWeather(parsed);
            setWeatherLastUpdated(new Date().toISOString());
            return;
          }
        } catch {
          // fallback cleanly to live Open-Meteo API
        }

        const openMeteo = await fetchOpenMeteoWeather(lat, lon, resolvedName);
        await saveCachedWeather(lat, lon, openMeteo);
        setWeather(openMeteo);
        setWeatherLastUpdated(new Date().toISOString());
      } catch {
        setWeather(null);
        setWeatherError('Live weather service unavailable');
      } finally {
        setWeatherLoading(false);
      }
    },
    [
      user?.uid,
      selectedFarm?.id,
      selectedFarm?.latitude,
      selectedFarm?.longitude,
      selectedFarm?.village,
      selectedFarm?.district,
      selectedFarm?.state,
      language,
      getIdToken,
    ],
  );

  const plantedCropsSignature =
    selectedFarm?.plantedCrops.map((c) => c.cropName).join(',') ?? '';

  const refreshMarket = useCallback(async () => {
    if (!user) return;
    setMarketLoading(true);
    setMarketError(null);
    try {
      const { prices, lastUpdated } = await fetchLiveMarketPrices(selectedFarm, getIdToken);
      setMarketPrices(prices);
      setMarketLastUpdated(lastUpdated);
    } catch (e: any) {
      setMarketPrices([]);
      setMarketError(e?.message || 'Live AGMARKNET market prices are currently unavailable.');
    } finally {
      setMarketLoading(false);
    }
  }, [
    user?.uid,
    selectedFarm?.id,
    selectedFarm?.state,
    selectedFarm?.district,
    selectedFarm?.latitude,
    selectedFarm?.longitude,
    plantedCropsSignature,
    getIdToken,
  ]);

  useEffect(() => {
    if (user && !farmsLoading) {
      refreshWeather();
    }
  }, [
    user?.uid,
    farmsLoading,
    selectedFarm?.id,
    selectedFarm?.latitude,
    selectedFarm?.longitude,
    language,
  ]);

  useEffect(() => {
    if (!user) return;
    refreshMarket();
    const timer = setInterval(() => {
      refreshMarket();
    }, 30 * 60 * 1000);
    return () => clearInterval(timer);
  }, [
    user?.uid,
    selectedFarm?.id,
    selectedFarm?.state,
    selectedFarm?.district,
    selectedFarm?.latitude,
    selectedFarm?.longitude,
    plantedCropsSignature,
  ]);

  const selectFarm = useCallback(
    async (farmId: string) => {
      if (!user) return;
      await updateUserDoc(user.uid, { selectedFarmId: farmId });
    },
    [user?.uid],
  );

  const createFarm = useCallback(
    async (farmInput: Omit<FarmModel, 'id' | 'ownerId' | 'updatedAt'>) => {
      if (!user) throw new Error('User not signed in');
      return createFarmDoc(user.uid, farmInput);
    },
    [user?.uid],
  );

  const updateFarm = useCallback(
    async (farmId: string, patch: Partial<Omit<FarmModel, 'id'>>) => {
      await updateFarmDoc(farmId, patch);
    },
    [],
  );

  const deleteFarm = useCallback(async (farmId: string) => {
    await deleteFarmDoc(farmId);
  }, []);

  const plantCrop = useCallback(
    async (farm: FarmModel, cropName: string, landArea: number) => {
      const cleanName = cropName.trim();
      const updatedPlanted = farm.plantedCrops.filter(
        (c) => c.cropName.trim().toLowerCase() !== cleanName.toLowerCase(),
      );
      updatedPlanted.push({
        cropName: cleanName,
        plantedDate: new Date().toISOString(),
        landArea,
      });
      const hasPref = farm.preferredCrops.some(
        (p) => p.trim().toLowerCase() === cleanName.toLowerCase(),
      );
      const updatedPreferred = hasPref ? farm.preferredCrops : [...farm.preferredCrops, cleanName];
      await saveFarmPlantedCrops(farm.id, updatedPlanted, updatedPreferred);
    },
    [],
  );

  const updateCropArea = useCallback(
    async (farm: FarmModel, cropName: string, newArea: number) => {
      const updatedPlanted = farm.plantedCrops.map((c) =>
        c.cropName.trim().toLowerCase() === cropName.trim().toLowerCase()
          ? { ...c, landArea: newArea }
          : c,
      );
      await saveFarmPlantedCrops(farm.id, updatedPlanted, farm.preferredCrops);
    },
    [],
  );

  const deleteCrop = useCallback(async (farm: FarmModel, cropName: string) => {
    const norm = cropName.trim().toLowerCase();
    const updatedPlanted = farm.plantedCrops.filter((c) => c.cropName.trim().toLowerCase() !== norm);
    const updatedPreferred = farm.preferredCrops.filter((p) => p.trim().toLowerCase() !== norm);
    await saveFarmPlantedCrops(farm.id, updatedPlanted, updatedPreferred);
  }, []);

  const saveUserProfile = useCallback(
    async (patch: Partial<UserModel>) => {
      if (!user) return;
      await updateUserDoc(user.uid, patch);
    },
    [user?.uid],
  );

  const signOutUser = useCallback(async () => {
    await signOut(getFirebaseAuth());
  }, []);

  const deleteAccount = useCallback(async () => {
    const current = getFirebaseAuth().currentUser;
    if (!current) return;
    await deleteAllUserData(current.uid);
    await deleteUser(current);
  }, []);

  const value: AppContextValue = {
    user,
    authLoading,
    userProfile,
    farms,
    farmsLoading,
    selectedFarm,
    language,
    setLanguage,
    t,
    weather,
    weatherLoading,
    weatherError,
    weatherLastUpdated,
    detectedLocationName,
    marketPrices,
    marketLoading,
    marketError,
    marketLastUpdated,
    getIdToken,
    refreshWeather,
    refreshMarket,
    selectFarm,
    createFarm,
    updateFarm,
    deleteFarm,
    plantCrop,
    updateCropArea,
    deleteCrop,
    saveUserProfile,
    signOutUser,
    deleteAccount,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
