/**
 * Lightweight IndexedDB cache for offline trail dossiers.
 * Safely degrades to no-op in non-browser / test environments without indexedDB.
 */

const DB_NAME = 'viewpoint_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'dossiers';

const hasIndexedDB = () => typeof indexedDB !== 'undefined';

const openDb = () =>
  new Promise((resolve, reject) => {
    if (!hasIndexedDB()) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export const saveDossierOffline = async (location, reviews = []) => {
  if (!location || (!location.id && !location._id) || !hasIndexedDB()) return false;
  const id = String(location.id || location._id);
  try {
    const db = await openDb();
    if (!db) return false;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id,
        location: { ...location, id, _id: id },
        reviews: Array.isArray(reviews) ? reviews : [],
        savedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
};

export const getOfflineDossier = async (id) => {
  if (!id || !hasIndexedDB()) return null;
  try {
    const db = await openDb();
    if (!db) return null;
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(String(id));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
};

export const removeOfflineDossier = async (id) => {
  if (!id || !hasIndexedDB()) return false;
  try {
    const db = await openDb();
    if (!db) return false;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(String(id));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
};

export const listOfflineDossierIds = async () => {
  if (!hasIndexedDB()) return [];
  try {
    const db = await openDb();
    if (!db) return [];
    const keys = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return keys.map(String);
  } catch {
    return [];
  }
};
