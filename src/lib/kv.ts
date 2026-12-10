/** Tiny async key-value storage. IndexedDB in the browser (room for thousands of transactions); memory elsewhere (tests). */
export interface KV {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
}

export function memoryKV(): KV {
  const m = new Map<string, unknown>()
  return {
    get: async <T,>(k: string) => (m.has(k) ? structuredClone(m.get(k)) as T : undefined),
    set: async (k, v) => { m.set(k, structuredClone(v)) },
    del: async (k) => { m.delete(k) },
  }
}

export function indexedKV(dbName = 'family-budget-offline'): KV {
  if (typeof indexedDB === 'undefined') return memoryKV()
  let dbp: Promise<IDBDatabase> | null = null
  const db = () => (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(dbName, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  }))
  const run = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> => {
    const d = await db()
    return new Promise((res, rej) => {
      const tx = d.transaction('kv', mode)
      const req = f(tx.objectStore('kv'))
      tx.oncomplete = () => res(req.result as T)
      tx.onerror = () => rej(tx.error)
      tx.onabort = () => rej(tx.error)
    })
  }
  const fallback = memoryKV()
  // Private browsing on some phones has no IndexedDB: keep working from memory then.
  const safe = <A extends unknown[], R>(f: (...a: A) => Promise<R>, g: (...a: A) => Promise<R>) =>
    async (...a: A) => { try { return await f(...a) } catch { return g(...a) } }
  return {
    get: async <T,>(k: string) => { try { return await run<T | undefined>('readonly', (s) => s.get(k)) } catch { return fallback.get<T>(k) } },
    set: safe((k: string, v: unknown) => run<void>('readwrite', (s) => s.put(v, k)).then(() => undefined), fallback.set),
    del: safe((k: string) => run<void>('readwrite', (s) => s.delete(k)).then(() => undefined), fallback.del),
  }
}
