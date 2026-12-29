let opening;
function open() {
  return opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('presyo', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('items', { keyPath: 'id' });
      req.result.createObjectStore('settings');
    };
    req.onsuccess = () => {
      // iOS can drop the connection while the app is in the background.
      req.result.onclose = () => { opening = undefined; };
      resolve(req.result);
    };
    req.onerror = () => { opening = undefined; reject(req.error); };
  });
}

// Resolves only once the whole transaction is safely stored.
async function run(store, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let req;
    tx.oncomplete = () => resolve(req?.result);
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Storage failed'));
    try {
      req = work(tx.objectStore(store));
    } catch (error) {
      // Undo everything, so a failed restore never leaves the list half replaced.
      reject(error);
      tx.abort();
    }
  });
}

export const allItems = () => run('items', 'readonly', s => s.getAll());
export const saveItem = item => run('items', 'readwrite', s => s.put(item));
export const deleteItem = id => run('items', 'readwrite', s => s.delete(id));
export const replaceAll = items => run('items', 'readwrite', s => { s.clear(); for (const i of items) s.put(i); });
export const getSetting = key => run('settings', 'readonly', s => s.get(key));
export const setSetting = (key, value) => run('settings', 'readwrite', s => s.put(value, key));
