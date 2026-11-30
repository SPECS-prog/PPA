import type { AudioClip, PhotoItem, PropertyFile } from "../types/appraisal";
import { createSampleWavBlob } from "../utils/audio";

const DB_NAME = "ppa_appraisal_db";
const DB_VERSION = 1;
const SEEDED_FLAG_KEY = "ppa_sample_seeded_v1";
const THEME_KEY = "ppa_theme_mode";

export const SAMPLE_PROPERTY_ID = "sample-1428-maplewood";

const SAMPLE_PHOTOS: PhotoItem[] = [
  {
    id: "sample-photo-front",
    propertyId: SAMPLE_PROPERTY_ID,
    tag: "Front Elevation",
    caption:
      "Two-story Craftsman single-family dwelling; fiber-cement lap and board-and-batten siding, attached two-car garage, level concrete driveway, manicured lawn.",
    mimeType: "image/jpeg",
    fileName: "front-elevation-1428-maplewood.jpg",
    createdAt: "2026-11-28T10:12:00.000Z",
    assetUrl: "/src/assets/images/sample_front_elevation_1796069753247.jpg",
  },
  {
    id: "sample-photo-kitchen",
    propertyId: SAMPLE_PROPERTY_ID,
    tag: "Kitchen",
    caption:
      "Updated kitchen featuring white shaker cabinetry, gray quartz slab countertops, tile backsplash, stainless steel gas range and refrigerator, engineered oak flooring.",
    mimeType: "image/jpeg",
    fileName: "kitchen-interior-1428-maplewood.jpg",
    createdAt: "2026-11-28T10:26:00.000Z",
    assetUrl: "/src/assets/images/sample_kitchen_interior_1796069753130.jpg",
  },
  {
    id: "sample-photo-roof",
    propertyId: SAMPLE_PROPERTY_ID,
    tag: "Deferred Maintenance - Roof",
    caption:
      "Minor moss accumulation and moderate granule wear along south-east valley flashing and aluminum gutter trough; localized fascia paint peeling observed.",
    mimeType: "image/jpeg",
    fileName: "roof-valley-deferred-1428-maplewood.jpg",
    createdAt: "2026-11-28T10:41:00.000Z",
    assetUrl: "/src/assets/images/sample_roof_deferred_1796069754101.jpg",
  },
];

function buildSampleClips(): AudioClip[] {
  return [
    {
      id: "sample-clip-exterior",
      propertyId: SAMPLE_PROPERTY_ID,
      label: "Exterior Walkthrough",
      mimeType: "audio/wav",
      durationSec: 3,
      createdAt: "2026-11-28T10:15:00.000Z",
      blob: createSampleWavBlob(3, 293.66),
      transcript:
        "Subject is a two-story Craftsman style residence on a level rectangular interior lot with public paved street frontage and concrete curbing. Fiber-cement lap siding is in good overall condition. Architectural asphalt composition roof shows typical weathering with localized moss accumulation at the southeast valley flashing and minor peeling paint on the gutter fascia trim. Double-pane vinyl windows throughout, concrete perimeter foundation, attached two-car garage.",
      addedToNotes: true,
    },
    {
      id: "sample-clip-interior",
      propertyId: SAMPLE_PROPERTY_ID,
      label: "Interior Main Level",
      mimeType: "audio/wav",
      durationSec: 3,
      createdAt: "2026-11-28T10:31:00.000Z",
      blob: createSampleWavBlob(3, 349.23),
      transcript:
        "Main level exhibits engineered white oak hardwood flooring in the foyer, living room, and kitchen. Kitchen appears remodeled within the past five years with white shaker wood cabinetry, quartz counters, subway tile backsplash, and stainless steel appliances. Forced-air gas furnace and central air conditioning condenser appeared operational at inspection. Overall interior shows minimal wear consistent with C3 condition.",
      addedToNotes: true,
    },
  ];
}

const SAMPLE_PROPERTY: PropertyFile = {
  id: SAMPLE_PROPERTY_ID,
  address: "1428 Maplewood Crescent, Oakridge, OR 97035",
  clientName: "Pacific Crest Mortgage Corp.",
  fileNumber: "APR-2026-0419",
  inspectionDate: "2026-11-28",
  status: "In Progress",
  fieldNotes:
    "[Exterior Walkthrough — 10:15 AM]\nSubject is a two-story Craftsman style residence on a level rectangular interior lot with public paved street frontage and concrete curbing. Fiber-cement lap siding is in good overall condition. Architectural asphalt composition roof shows typical weathering with localized moss accumulation at the southeast valley flashing and minor peeling paint on the gutter fascia trim. Double-pane vinyl windows throughout, concrete perimeter foundation, attached two-car garage.\n\n[Interior Main Level — 10:31 AM]\nMain level exhibits engineered white oak hardwood flooring in the foyer, living room, and kitchen. Kitchen appears remodeled within the past five years with white shaker wood cabinetry, quartz counters, subway tile backsplash, and stainless steel appliances. Forced-air gas furnace and central air conditioning condenser appeared operational at inspection. Overall interior shows minimal wear consistent with C3 condition.",
  reportMarkdown: "",
  createdAt: "2026-11-28T10:00:00.000Z",
  updatedAt: "2026-11-28T10:45:00.000Z",
};

// In-memory fallback if IndexedDB is blocked in strict sandbox contexts
const memoryFallback = {
  properties: new Map<string, PropertyFile>(),
  audioClips: new Map<string, AudioClip>(),
  photos: new Map<string, PhotoItem>(),
};

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("properties")) {
          db.createObjectStore("properties", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("audioClips")) {
          const audioStore = db.createObjectStore("audioClips", { keyPath: "id" });
          audioStore.createIndex("propertyId", "propertyId", { unique: false });
        }
        if (!db.objectStoreNames.contains("photos")) {
          const photoStore = db.createObjectStore("photos", { keyPath: "id" });
          photoStore.createIndex("propertyId", "propertyId", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function txGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result || []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

function txGetByProperty<T>(
  db: IDBDatabase,
  storeName: string,
  propertyId: string
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const index = store.index("propertyId");
    const req = index.getAll(propertyId);
    req.onsuccess = () => resolve((req.result || []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

function txPut<T>(db: IDBDatabase, storeName: string, item: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function txDelete(db: IDBDatabase, storeName: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function ensureSeededDatabase(): Promise<void> {
  const alreadySeeded = localStorage.getItem(SEEDED_FLAG_KEY) === "1";
  const db = await openDb();

  if (!db) {
    if (!alreadySeeded && memoryFallback.properties.size === 0) {
      memoryFallback.properties.set(SAMPLE_PROPERTY.id, SAMPLE_PROPERTY);
      for (const photo of SAMPLE_PHOTOS) {
        memoryFallback.photos.set(photo.id, photo);
      }
      for (const clip of buildSampleClips()) {
        memoryFallback.audioClips.set(clip.id, clip);
      }
      localStorage.setItem(SEEDED_FLAG_KEY, "1");
    }
    return;
  }

  const existing = await txGetAll<PropertyFile>(db, "properties");
  if (!alreadySeeded && existing.length === 0) {
    await txPut(db, "properties", SAMPLE_PROPERTY);
    for (const photo of SAMPLE_PHOTOS) {
      await txPut(db, "photos", photo);
    }
    for (const clip of buildSampleClips()) {
      await txPut(db, "audioClips", clip);
    }
    localStorage.setItem(SEEDED_FLAG_KEY, "1");
  }
}

export async function listProperties(): Promise<PropertyFile[]> {
  await ensureSeededDatabase();
  const db = await openDb();
  const items = db
    ? await txGetAll<PropertyFile>(db, "properties")
    : Array.from(memoryFallback.properties.values());
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveProperty(property: PropertyFile): Promise<void> {
  const updated: PropertyFile = {
    ...property,
    updatedAt: new Date().toISOString(),
  };
  const db = await openDb();
  if (db) {
    await txPut(db, "properties", updated);
  } else {
    memoryFallback.properties.set(updated.id, updated);
  }
}

export async function deletePropertyCascade(propertyId: string): Promise<void> {
  const db = await openDb();
  if (db) {
    const photos = await txGetByProperty<PhotoItem>(db, "photos", propertyId);
    const clips = await txGetByProperty<AudioClip>(db, "audioClips", propertyId);
    await txDelete(db, "properties", propertyId);
    for (const p of photos) await txDelete(db, "photos", p.id);
    for (const c of clips) await txDelete(db, "audioClips", c.id);
  } else {
    memoryFallback.properties.delete(propertyId);
    for (const [id, p] of memoryFallback.photos) {
      if (p.propertyId === propertyId) memoryFallback.photos.delete(id);
    }
    for (const [id, c] of memoryFallback.audioClips) {
      if (c.propertyId === propertyId) memoryFallback.audioClips.delete(id);
    }
  }
}

export async function listPropertyAudioClips(propertyId: string): Promise<AudioClip[]> {
  const db = await openDb();
  const clips = db
    ? await txGetByProperty<AudioClip>(db, "audioClips", propertyId)
    : Array.from(memoryFallback.audioClips.values()).filter((c) => c.propertyId === propertyId);
  return clips.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveAudioClip(clip: AudioClip): Promise<void> {
  const { isTranscribing: _ignored, ...persistable } = clip;
  const db = await openDb();
  if (db) {
    await txPut(db, "audioClips", persistable);
  } else {
    memoryFallback.audioClips.set(persistable.id, persistable);
  }
}

export async function deleteAudioClip(clipId: string): Promise<void> {
  const db = await openDb();
  if (db) {
    await txDelete(db, "audioClips", clipId);
  } else {
    memoryFallback.audioClips.delete(clipId);
  }
}

export async function listPropertyPhotos(propertyId: string): Promise<PhotoItem[]> {
  const db = await openDb();
  const photos = db
    ? await txGetByProperty<PhotoItem>(db, "photos", propertyId)
    : Array.from(memoryFallback.photos.values()).filter((p) => p.propertyId === propertyId);
  return photos.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function savePhoto(photo: PhotoItem): Promise<void> {
  const db = await openDb();
  if (db) {
    await txPut(db, "photos", photo);
  } else {
    memoryFallback.photos.set(photo.id, photo);
  }
}

export async function deletePhoto(photoId: string): Promise<void> {
  const db = await openDb();
  if (db) {
    await txDelete(db, "photos", photoId);
  } else {
    memoryFallback.photos.delete(photoId);
  }
}

export async function getAllPropertyMediaCounts(): Promise<
  Record<string, { photos: number; clips: number }>
> {
  const db = await openDb();
  const allPhotos = db
    ? await txGetAll<PhotoItem>(db, "photos")
    : Array.from(memoryFallback.photos.values());
  const allClips = db
    ? await txGetAll<AudioClip>(db, "audioClips")
    : Array.from(memoryFallback.audioClips.values());

  const counts: Record<string, { photos: number; clips: number }> = {};
  for (const p of allPhotos) {
    if (!counts[p.propertyId]) counts[p.propertyId] = { photos: 0, clips: 0 };
    counts[p.propertyId].photos += 1;
  }
  for (const c of allClips) {
    if (!counts[c.propertyId]) counts[c.propertyId] = { photos: 0, clips: 0 };
    counts[c.propertyId].clips += 1;
  }
  return counts;
}

export function getSavedTheme(): "light" | "dark" {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "dark" || saved === "light") return saved;
  return "light";
}

export function saveTheme(theme: "light" | "dark"): void {
  localStorage.setItem(THEME_KEY, theme);
}
