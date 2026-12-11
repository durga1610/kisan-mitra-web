import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseDb } from './firebaseClient';
import {
  CropProfit,
  ExpenseModel,
  FarmModel,
  PlantedCropModel,
  UserModel,
} from '../types/models';
import { formatArea } from '../utils/farmArea';

function parseIsoDate(raw: unknown): string {
  if (raw && typeof (raw as any).toDate === 'function') {
    return ((raw as Timestamp).toDate()).toISOString();
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw);
    if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  }
  return new Date().toISOString();
}

export function mapFarmDoc(id: string, data: Record<string, any>): FarmModel {
  const rawPlanted = Array.isArray(data.plantedCrops) ? data.plantedCrops : [];
  const planted: PlantedCropModel[] = rawPlanted.map((item: any) => ({
    cropName: String(item?.cropName ?? ''),
    plantedDate: parseIsoDate(item?.plantedDate),
    landArea: typeof item?.landArea === 'number' ? item.landArea : null,
  }));
  const preferredCrops: string[] = Array.isArray(data.preferredCrops)
    ? data.preferredCrops.map((c: any) => String(c))
    : [];

  for (const pref of preferredCrops) {
    if (!planted.some((c) => c.cropName.toLowerCase() === pref.toLowerCase())) {
      planted.push({
        cropName: pref,
        plantedDate: new Date(Date.now() - 86400000).toISOString(),
        landArea: null,
      });
    }
  }

  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? 'My Field'),
    state: String(data.state ?? ''),
    district: String(data.district ?? ''),
    village: String(data.village ?? ''),
    soilType: String(data.soilType ?? ''),
    landArea: Number(data.landArea ?? 0),
    waterAvailability: String(data.waterAvailability ?? 'Medium'),
    preferredCrops,
    plantedCrops: planted,
    updatedAt: parseIsoDate(data.updatedAt),
    latitude: typeof data.latitude === 'number' ? data.latitude : null,
    longitude: typeof data.longitude === 'number' ? data.longitude : null,
  };
}

export function subscribeUserProfile(
  uid: string,
  defaults: { displayName?: string | null; email?: string | null; phoneNumber?: string | null; photoURL?: string | null },
  onChange: (profile: UserModel) => void,
) {
  const db = getFirebaseDb();
  const userRef = doc(db, 'users', uid);

  return onSnapshot(userRef, async (snap) => {
    if (snap.exists()) {
      const d = snap.data() as Record<string, any>;
      onChange({
        uid: String(d.uid ?? uid),
        name: String(d.name ?? defaults.displayName ?? 'Kisan Farmer'),
        phone: String(d.phone ?? ''),
        email: d.email ? String(d.email) : defaults.email ?? null,
        location: d.location ? String(d.location) : null,
        setupCompleted: Boolean(d.setupCompleted),
        profileImageUrl: d.profileImageUrl ? String(d.profileImageUrl) : null,
        updatedAt: parseIsoDate(d.updatedAt),
        selectedFarmId: d.selectedFarmId ? String(d.selectedFarmId) : null,
      });
    } else {
      const created: UserModel = {
        uid,
        name: defaults.displayName || 'Kisan Farmer',
        phone: defaults.phoneNumber || '',
        email: defaults.email || '',
        location: 'India',
        setupCompleted: false,
        profileImageUrl: defaults.photoURL || null,
        updatedAt: new Date().toISOString(),
        selectedFarmId: null,
      };
      await setDoc(userRef, created);
      onChange(created);
    }
  });
}

export async function updateUserDoc(uid: string, patch: Partial<UserModel>): Promise<void> {
  const db = getFirebaseDb();
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, { ...patch, updatedAt: new Date().toISOString() });
  } else {
    await setDoc(ref, {
      uid,
      name: 'Kisan Farmer',
      phone: '',
      setupCompleted: false,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }
}

export function subscribeUserFarms(uid: string, onChange: (farms: FarmModel[]) => void) {
  const db = getFirebaseDb();
  const q = query(collection(db, 'farms'), where('ownerId', '==', uid));
  return onSnapshot(q, (snapshot) => {
    const farms = snapshot.docs.map((d) => mapFarmDoc(d.id, d.data() as Record<string, any>));
    onChange(farms);
  });
}

export async function createFarmDoc(
  uid: string,
  input: Omit<FarmModel, 'id' | 'ownerId' | 'updatedAt'>,
): Promise<string> {
  const db = getFirebaseDb();
  const docRef = await addDoc(collection(db, 'farms'), {
    ...input,
    ownerId: uid,
    updatedAt: new Date().toISOString(),
  });
  return docRef.id;
}

export async function updateFarmCoords(farmId: string, latitude: number, longitude: number) {
  const db = getFirebaseDb();
  await updateDoc(doc(db, 'farms', farmId), { latitude, longitude });
}

export async function saveFarmPlantedCrops(
  farmId: string,
  plantedCrops: PlantedCropModel[],
  preferredCrops: string[],
) {
  const db = getFirebaseDb();
  await updateDoc(doc(db, 'farms', farmId), {
    plantedCrops,
    preferredCrops,
    updatedAt: new Date().toISOString(),
  });
}

export function subscribeProfitRecords(
  uid: string,
  onChange: (records: CropProfit[]) => void,
) {
  const db = getFirebaseDb();
  const q = query(
    collection(db, 'users', uid, 'profit_records'),
    orderBy('createdAt', 'desc'),
  );
  return onSnapshot(q, (snapshot) => {
    const list: CropProfit[] = snapshot.docs.map((d) => {
      const data = d.data() as Record<string, any>;
      const e = (data.expenses ?? {}) as Record<string, any>;
      const expenses: ExpenseModel = {
        seed: Number(e.seed ?? 0),
        fertilizer: Number(e.fertilizer ?? 0),
        pesticide: Number(e.pesticide ?? 0),
        irrigation: Number(e.irrigation ?? 0),
        labor: Number(e.labor ?? 0),
        machinery: Number(e.machinery ?? 0),
        transport: Number(e.transport ?? 0),
        other: Number(e.other ?? 0),
      };
      return {
        id: d.id,
        cropName: String(data.cropName ?? ''),
        season: String(data.season ?? 'Rabi'),
        landArea: Number(data.landArea ?? 1),
        expenses,
        yieldAmount: Number(data.yieldAmount ?? 0),
        pricePerQuintal: Number(data.pricePerQuintal ?? 0),
        createdAt: parseIsoDate(data.createdAt),
      };
    });
    onChange(list);
  });
}

export async function addProfitRecord(
  uid: string,
  record: Omit<CropProfit, 'id'>,
): Promise<void> {
  const db = getFirebaseDb();
  await addDoc(collection(db, 'users', uid, 'profit_records'), {
    ...record,
    createdAt: Timestamp.fromDate(new Date(record.createdAt)),
  });
}

export async function removeProfitRecord(uid: string, recordId: string): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, 'users', uid, 'profit_records', recordId));
}

export function formatCropAuditSummary(cropName: string, area: number): string {
  return `${cropName} (${formatArea(area)} Acres)`;
}
