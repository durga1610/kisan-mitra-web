import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { ApiConfig } from '../config/apiConfig';
import { FarmModel, MarketPrice, UserModel, WeatherModel } from '../types/models';
import { getFirebaseAuth } from '../services/firebaseClient';
import {
  createFarmDoc,
  saveFarmPlantedCrops,
  subscribeUserFarms,
  subscribeUserProfile,
  updateFarmCoords,
  updateUserDoc,
} from '../services/firestoreService';
import { authorizedFetch } from '../services/apiClient';
import {
  fetchOpenMeteoWeather,
  geocodeLocationAddress,
  parseBackendWeather,
} from '../services/weatherService';
import { fetchLiveMarketPrices } from '../services/marketService';

export interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  userProfile: UserModel | null;
  farms: FarmModel[];
  farmsLoading: boolean;
  selectedFarm: FarmModel | null;
  weather: WeatherModel | null;
  weatherLoading: boolean;
  weatherError: string | null;
  marketPrices: MarketPrice[];
  marketLoading: boolean;
  marketError: string | null;
  marketLastUpdated: string | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  refreshWeather: () => Promise<void>;
  refreshMarket: () => Promise<void>;
  selectFarm: (farmId: string) => Promise<void>;
  createFarm: (farmInput: Omit<FarmModel, 'id' | 'ownerId' | 'updatedAt'>) => Promise<string>;
  plantCrop: (farm: FarmModel, cropName: string, landArea: number) => Promise<void>;
  updateCropArea: (farm: FarmModel, cropName: string, newArea: number) => Promise<void>;
  deleteCrop: (farm: FarmModel, cropName: string) => Promise<void>;
  saveUserProfile: (patch: Partial<UserModel>) => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<UserModel | null>(null);
  const [farms, setFarms] = useState<FarmModel[]>([]);
  const [farmsLoading, setFarmsLoading] = useState(true);

  const [weather, setWeather] = useState<WeatherModel | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [marketPrices, setMarketPrices] = useState<MarketPrice[]>([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [marketLastUpdated, setMarketLastUpdated] = useState<string | null>(null);

  const geocodedAttempted = useRef<Set<string>>(new Set());

  const getIdToken = useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      const current = getFirebaseAuth().currentUser;
      if (!current) return null;
      return current.getIdToken(forceRefresh);
    },
    [],
  );

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthLoading(false);
      if (!fbUser) {
        setUserProfile(null);
        setFarms([]);
        setWeather(null);
        setMarketPrices([]);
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

  const refreshWeather = useCallback(async () => {
    if (!selectedFarm) return;
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      let lat = selectedFarm.latitude;
      let lon = selectedFarm.longitude;
      if (lat == null || lon == null) {
        const geo = await geocodeLocationAddress(
          selectedFarm.village,
          selectedFarm.district,
          selectedFarm.state,
        );
        if (geo) {
          lat = geo.latitude;
          lon = geo.longitude;
        }
      }
      if (lat == null || lon == null) {
        throw new Error('Farm coordinates unavailable');
      }

      try {
        const resp = await authorizedFetch(
          `${ApiConfig.backendUrl}/api/v1/weather?lat=${lat}&lon=${lon}&lang=en`,
          getIdToken,
          { method: 'GET' },
          14000,
        );
        if (resp.ok) {
          const data = await resp.json();
          setWeather(parseBackendWeather(data, selectedFarm.name));
          return;
        }
      } catch {
        // fallback cleanly to live Open-Meteo API
      }

      const openMeteo = await fetchOpenMeteoWeather(lat, lon, selectedFarm.name);
      setWeather(openMeteo);
    } catch {
      setWeatherError('Live weather service unavailable');
    } finally {
      setWeatherLoading(false);
    }
  }, [selectedFarm?.id, selectedFarm?.latitude, selectedFarm?.longitude, getIdToken]);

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
    selectedFarm?.plantedCrops.map((c) => c.cropName).join(','),
    getIdToken,
  ]);

  useEffect(() => {
    if (selectedFarm) {
      refreshWeather();
    }
  }, [selectedFarm?.id, selectedFarm?.latitude, selectedFarm?.longitude]);

  useEffect(() => {
    if (user) {
      refreshMarket();
    }
  }, [user?.uid, selectedFarm?.id, selectedFarm?.plantedCrops.map((c) => c.cropName).join(',')]);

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
      const updatedPreferred = Array.from(new Set([...farm.preferredCrops, cleanName]));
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

  const value: AppContextValue = {
    user,
    authLoading,
    userProfile,
    farms,
    farmsLoading,
    selectedFarm,
    weather,
    weatherLoading,
    weatherError,
    marketPrices,
    marketLoading,
    marketError,
    marketLastUpdated,
    getIdToken,
    refreshWeather,
    refreshMarket,
    selectFarm,
    createFarm,
    plantCrop,
    updateCropArea,
    deleteCrop,
    saveUserProfile,
    signOutUser,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
