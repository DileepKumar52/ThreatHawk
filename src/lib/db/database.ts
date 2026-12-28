import type { StoreMap, StoreName } from '../../types/models';

export const DB_NAME = 'website-manager-db';
export const DB_VERSION = 2;

export const ALL_STORES: StoreName[] = [
  'websites',
  'tasks',
  'domains',
  'infrastructure',
  'repositories',
  'notes',
  'activities',
  'settings',
];

let dbPromise: Promise<IDBDatabase> | null = null;

function applyMigrations(db: IDBDatabase, tx: IDBTransaction | null, oldVersion: number): void {
  if (oldVersion < 1) {
    const websites = db.createObjectStore('websites', { keyPath: 'id' });
    websites.createIndex('status', 'status', { unique: false });
    websites.createIndex('updatedAt', 'updatedAt', { unique: false });
    websites.createIndex('createdAt', 'createdAt', { unique: false });
    websites.createIndex('name', 'name', { unique: false });

    const tasks = db.createObjectStore('tasks', { keyPath: 'id' });
    tasks.createIndex('websiteId', 'websiteId', { unique: false });
    tasks.createIndex('status', 'status', { unique: false });
    tasks.createIndex('priority', 'priority', { unique: false });
    tasks.createIndex('dueDate', 'dueDate', { unique: false });
    tasks.createIndex('updatedAt', 'updatedAt', { unique: false });

    const domains = db.createObjectStore('domains', { keyPath: 'id' });
    domains.createIndex('websiteId', 'websiteId', { unique: false });
    domains.createIndex('domainName', 'domainName', { unique: false });
    domains.createIndex('renewalDate', 'renewalDate', { unique: false });

    const infrastructure = db.createObjectStore('infrastructure', { keyPath: 'id' });
    infrastructure.createIndex('websiteId', 'websiteId', { unique: false });
    infrastructure.createIndex('hostingProvider', 'hostingProvider', { unique: false });

    const repositories = db.createObjectStore('repositories', { keyPath: 'id' });
    repositories.createIndex('websiteId', 'websiteId', { unique: false });
    repositories.createIndex('name', 'name', { unique: false });

    const notes = db.createObjectStore('notes', { keyPath: 'id' });
    notes.createIndex('websiteId', 'websiteId', { unique: false });
    notes.createIndex('updatedAt', 'updatedAt', { unique: false });

    const activities = db.createObjectStore('activities', { keyPath: 'id' });
    activities.createIndex('createdAt', 'createdAt', { unique: false });
    activities.createIndex('websiteId', 'websiteId', { unique: false });
    activities.createIndex('entityType', 'entityType', { unique: false });

    db.createObjectStore('settings', { keyPath: 'id' });
  }

  // Non-destructive v2 migration: add action index on activities for filtering
  // while preserving all existing v1 records and relationships.
  if (oldVersion < 2 && db.objectStoreNames.contains('activities') && tx) {
    const activitiesStore = tx.objectStore('activities');
    if (!activitiesStore.indexNames.contains('action')) {
      activitiesStore.createIndex('action', 'action', { unique: false });
    }
  }
}

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available in this environment.'));
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      applyMigrations(db, request.transaction, event.oldVersion);
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB database.'));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('Database upgrade is blocked. Please close other open tabs and reload.'));
    };
  });

  return dbPromise;
}

function wrapRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed.'));
  });
}

export function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

export async function getAll<K extends StoreName>(storeName: K): Promise<StoreMap[K][]> {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const result = await wrapRequest(store.getAll() as IDBRequest<StoreMap[K][]>);
  await waitForTransaction(tx);
  return result;
}

export async function getById<K extends StoreName>(
  storeName: K,
  id: string
): Promise<StoreMap[K] | undefined> {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const result = await wrapRequest(store.get(id) as IDBRequest<StoreMap[K] | undefined>);
  await waitForTransaction(tx);
  return result;
}

export async function getByIndex<K extends StoreName>(
  storeName: K,
  indexName: string,
  value: IDBValidKey
): Promise<StoreMap[K][]> {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  const index = tx.objectStore(storeName).index(indexName);
  const result = await wrapRequest(index.getAll(value) as IDBRequest<StoreMap[K][]>);
  await waitForTransaction(tx);
  return result;
}

export async function putRecord<K extends StoreName>(
  storeName: K,
  record: StoreMap[K]
): Promise<StoreMap[K]> {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  await wrapRequest(store.put(record));
  await waitForTransaction(tx);
  return record;
}

export async function deleteRecord<K extends StoreName>(
  storeName: K,
  id: string
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  await wrapRequest(store.delete(id));
  await waitForTransaction(tx);
}

export async function clearAllStores(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(ALL_STORES, 'readwrite');
  for (const name of ALL_STORES) {
    tx.objectStore(name).clear();
  }
  await waitForTransaction(tx);
}

export async function runInTransaction(
  stores: StoreName[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => void
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(stores, mode);
  fn(tx);
  await waitForTransaction(tx);
}
