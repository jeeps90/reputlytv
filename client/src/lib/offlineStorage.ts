const DB_NAME = 'reputly-player-cache';
const DB_VERSION = 1;
const CONFIG_STORE = 'player-config';
const MEDIA_STORE = 'media-cache';

interface CachedConfig {
  token: string;
  config: unknown;
  timestamp: number;
}

interface CachedMedia {
  url: string;
  blob: Blob;
  mimeType: string;
  timestamp: number;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      
      if (!db.objectStoreNames.contains(CONFIG_STORE)) {
        db.createObjectStore(CONFIG_STORE, { keyPath: 'token' });
      }
      
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE, { keyPath: 'url' });
      }
    };
  });
}

export async function saveConfigToCache(token: string, config: unknown): Promise<void> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(CONFIG_STORE, 'readwrite');
    const store = transaction.objectStore(CONFIG_STORE);
    
    const cachedConfig: CachedConfig = {
      token,
      config,
      timestamp: Date.now(),
    };
    
    store.put(cachedConfig);
    
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch (error) {
    console.warn('Failed to save config to cache:', error);
  }
}

export async function getConfigFromCache(token: string): Promise<unknown | null> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(CONFIG_STORE, 'readonly');
    const store = transaction.objectStore(CONFIG_STORE);
    
    return new Promise((resolve, reject) => {
      const request = store.get(token);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const result = request.result as CachedConfig | undefined;
        resolve(result?.config ?? null);
      };
    });
  } catch (error) {
    console.warn('Failed to get config from cache:', error);
    return null;
  }
}

export async function saveMediaToCache(url: string, mimeType: string): Promise<void> {
  try {
    const response = await fetch(url);
    if (!response.ok) return;
    
    const blob = await response.blob();
    const db = await openDatabase();
    const transaction = db.transaction(MEDIA_STORE, 'readwrite');
    const store = transaction.objectStore(MEDIA_STORE);
    
    const cachedMedia: CachedMedia = {
      url,
      blob,
      mimeType,
      timestamp: Date.now(),
    };
    
    store.put(cachedMedia);
    
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch (error) {
    console.warn('Failed to cache media:', error);
  }
}

export async function getMediaFromCache(url: string): Promise<string | null> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(MEDIA_STORE, 'readonly');
    const store = transaction.objectStore(MEDIA_STORE);
    
    return new Promise((resolve, reject) => {
      const request = store.get(url);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const result = request.result as CachedMedia | undefined;
        if (result?.blob) {
          const objectUrl = URL.createObjectURL(result.blob);
          resolve(objectUrl);
        } else {
          resolve(null);
        }
      };
    });
  } catch (error) {
    console.warn('Failed to get media from cache:', error);
    return null;
  }
}

export async function prefetchMedia(mediaUrls: { url: string; mimeType: string }[]): Promise<void> {
  const cachePromises = mediaUrls.map(({ url, mimeType }) => saveMediaToCache(url, mimeType));
  await Promise.allSettled(cachePromises);
}

export async function clearOldCache(maxAgeMs: number = 7 * 24 * 60 * 60 * 1000): Promise<void> {
  try {
    const db = await openDatabase();
    const now = Date.now();
    
    const mediaTransaction = db.transaction(MEDIA_STORE, 'readwrite');
    const mediaStore = mediaTransaction.objectStore(MEDIA_STORE);
    const mediaCursor = mediaStore.openCursor();
    
    mediaCursor.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest).result as IDBCursorWithValue | null;
      if (cursor) {
        const item = cursor.value as CachedMedia;
        if (now - item.timestamp > maxAgeMs) {
          cursor.delete();
        }
        cursor.continue();
      }
    };
  } catch (error) {
    console.warn('Failed to clear old cache:', error);
  }
}

export function isOnline(): boolean {
  return navigator.onLine;
}

export function onOnlineStatusChange(callback: (online: boolean) => void): () => void {
  const handleOnline = () => callback(true);
  const handleOffline = () => callback(false);
  
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  
  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}
