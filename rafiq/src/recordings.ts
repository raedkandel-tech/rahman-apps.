// Recordings of recitations, kept on the phone (IndexedDB), the latest 15 only.
const DB = "rafiq-rec";
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("rec");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function saveRecording(id: string, blob: Blob) {
  try {
    const db = await open();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction("rec", "readwrite");
      const st = tx.objectStore("rec");
      st.put(blob, id);
      const k = st.getAllKeys();
      k.onsuccess = () => {
        const keys = (k.result as string[]).sort(); // ids grow with time
        keys.slice(0, Math.max(0, keys.length - 15)).forEach((x) => st.delete(x));
      };
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    /* storage unavailable */
  }
}
export async function getRecording(id: string): Promise<Blob | null> {
  try {
    const db = await open();
    return await new Promise((res) => {
      const r = db.transaction("rec").objectStore("rec").get(id);
      r.onsuccess = () => res((r.result as Blob) || null);
      r.onerror = () => res(null);
    });
  } catch {
    return null;
  }
}
export async function deleteRecordings(ids: string[] | "all") {
  try {
    const db = await open();
    await new Promise<void>((res) => {
      const tx = db.transaction("rec", "readwrite");
      const st = tx.objectStore("rec");
      if (ids === "all") st.clear();
      else ids.forEach((x) => st.delete(x));
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    /* storage unavailable */
  }
}
