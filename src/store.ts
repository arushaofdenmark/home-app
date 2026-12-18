import { get, set, del, createStore } from 'idb-keyval';
import { useEffect, useState } from 'preact/hooks';
import type { Session } from '@supabase/supabase-js';
import { sb, BUCKET } from './supabase';
import type { Rows, TableName } from './types';

// ---- local cache (IndexedDB) -------------------------------------------------
const dataDb = createStore('home-data', 'kv');
const imgDb = createStore('home-images', 'kv');
export const TABLES: TableName[] = ['recipes', 'recipe_photos', 'recipe_links', 'events', 'event_items'];

type Tables = { [K in TableName]: Map<string, Rows[K]> };
interface State {
  ready: boolean; session: Session | null; householdId: string | null;
  t: Tables; syncing: boolean; lastSync: string | null; error: string | null; pending: number;
}
const emptyTables = (): Tables => ({ recipes: new Map(), recipe_photos: new Map(), recipe_links: new Map(), events: new Map(), event_items: new Map() });

export const state: State = { ready: false, session: null, householdId: null, t: emptyTables(), syncing: false, lastSync: null, error: null, pending: 0 };
let version = 0;
const subs = new Set<() => void>();
function emit() { version++; subs.forEach((f) => f()); }
export function useStore() {
  const [, setV] = useState(version);
  useEffect(() => { const f = () => setV(version); subs.add(f); return () => { subs.delete(f); }; }, []);
  return state;
}

export function rows<K extends TableName>(k: K): Rows[K][] { return [...state.t[k].values()]; }

async function saveTable(k: TableName) { await set(k, [...state.t[k].values()], dataDb); }

/** Load the cache first so the UI renders instantly, before any network call. */
export async function boot() {
  const [hid, last, ...lists] = await Promise.all([get('householdId', dataDb), get('lastSync', dataDb), ...TABLES.map((k) => get(k, dataDb))]);
  TABLES.forEach((k, i) => { for (const r of (lists[i] as any[]) ?? []) (state.t[k] as Map<string, any>).set(r.id, r); });
  state.householdId = hid ?? null; state.lastSync = last ?? null;
  state.pending = ((await get('outbox', dataDb)) ?? []).length;
  const { data } = await sb.auth.getSession();
  state.session = data.session; state.ready = true; emit();
  sb.auth.onAuthStateChange((_e, s) => { const was = !!state.session; state.session = s; emit(); if (s && !was) sync(); });
  if (state.session) sync();
  addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
}

// ---- sync: pull rows changed since last pull, push queued edits --------------
let syncing: Promise<void> | null = null;
export function sync() { if (!syncing) syncing = doSync().finally(() => { syncing = null; }); return syncing; }

async function doSync() {
  if (!state.session || !navigator.onLine) return;
  state.syncing = true; state.error = null; emit();
  try {
    if (!state.householdId) {
      const { data, error } = await sb.from('household_members').select('household_id').limit(1);
      if (error) throw error;
      state.householdId = data?.[0]?.household_id ?? null;
      await set('householdId', state.householdId, dataDb);
      if (!state.householdId) throw new Error('This account is not part of a household yet.');
    }
    await flushOutbox();
    const marks: Record<string, string> = (await get('marks', dataDb)) ?? {};
    for (const k of TABLES) {
      let since = marks[k] ?? '1970-01-01T00:00:00Z';
      let changed = false;
      for (;;) {
        const { data, error } = await sb.from(k).select('*').gt('updated_at', since).order('updated_at').limit(1000);
        if (error) throw error;
        for (const r of data as any[]) {
          if (r.deleted_at) state.t[k].delete(r.id); else (state.t[k] as Map<string, any>).set(r.id, r);
          since = r.updated_at; changed = true;
        }
        if (data.length < 1000) break;
      }
      if (changed) { marks[k] = since; await saveTable(k); emit(); }
    }
    await set('marks', marks, dataDb);
    state.lastSync = new Date().toISOString(); await set('lastSync', state.lastSync, dataDb);
    prefetchThumbs();
  } catch (e: any) {
    state.error = e?.message ?? String(e);
  } finally { state.syncing = false; emit(); }
}

// ---- writes: apply locally right away, then send (queued if offline) ---------
type Op = { table: TableName; row: any };
async function flushOutbox() {
  let box: Op[] = (await get('outbox', dataDb)) ?? [];
  while (box.length) {
    const op = box[0];
    const { data, error } = await sb.from(op.table).upsert(op.row).select().single();
    if (error) throw error;
    if (data.deleted_at) state.t[op.table].delete(data.id); else (state.t[op.table] as Map<string, any>).set(data.id, data);
    await saveTable(op.table);
    box = box.slice(1); await set('outbox', box, dataDb); state.pending = box.length;
  }
}

export async function save<K extends TableName>(table: K, row: Partial<Rows[K]>): Promise<Rows[K]> {
  const now = new Date().toISOString();
  const full: any = { ...(row.id ? state.t[table].get(row.id) : {}), ...row };
  if (!full.id) { full.id = crypto.randomUUID(); full.created_at = now; }
  full.household_id = state.householdId;
  const local = { ...full, updated_at: now };
  if (local.deleted_at) state.t[table].delete(local.id); else (state.t[table] as Map<string, any>).set(local.id, local);
  await saveTable(table);
  // Server sets updated_at itself; don't send the local one.
  const { updated_at, ...send } = full;
  const box: Op[] = (await get('outbox', dataDb)) ?? [];
  box.push({ table, row: send }); await set('outbox', box, dataDb); state.pending = box.length;
  emit(); sync();
  return local;
}
export const remove = (table: TableName, id: string) => save(table, { id, deleted_at: new Date().toISOString() } as any);

// ---- images: cached as blobs so they show offline ---------------------------
const urlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
export function imageUrl(path: string): Promise<string | null> {
  if (urlCache.has(path)) return Promise.resolve(urlCache.get(path)!);
  if (!inflight.has(path)) inflight.set(path, (async () => {
    let blob: Blob | undefined = await get(path, imgDb);
    if (!blob && navigator.onLine && state.session) {
      const { data } = await sb.storage.from(BUCKET).download(path);
      if (data) { blob = data; await set(path, data, imgDb); }
    }
    if (!blob) return null;
    const u = URL.createObjectURL(blob); urlCache.set(path, u); return u;
  })().finally(() => inflight.delete(path)));
  return inflight.get(path)!;
}
async function saveImage(path: string) {
  const { data } = await sb.storage.from(BUCKET).download(path);
  if (data) await set(path, data, imgDb);
}
export function cachedUrl(path: string) { return urlCache.get(path); }

/** Download paths a few at a time, so photos don't wait in one long single-file line. */
async function fetchAll(paths: string[], workers: number, keepInMemory: boolean) {
  const missing: string[] = [];
  for (const p of paths) if (!urlCache.has(p) && !(await get(p, imgDb))) missing.push(p);
  if (!missing.length || !navigator.onLine) return;
  paths = missing;
  let i = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (i < paths.length) { const p = paths[i++]; try { if (keepInMemory) await imageUrl(p); else await saveImage(p); } catch { /* retried next sync */ } }
  }));
}

let prefetching = false;
async function prefetchThumbs() {
  if (prefetching) return; prefetching = true;
  try {
    const photos = rows('recipe_photos');
    await fetchAll(photos.map((p) => p.thumb_path).filter(Boolean) as string[], 8, true);
    // Then the full-size photos (about 30 MB in all), so recipe pages open instantly and work offline.
    if (!(navigator as any).connection?.saveData) await fetchAll(photos.map((p) => p.storage_path), 4, false);
  } finally { prefetching = false; }
}

export async function uploadPhoto(recipeId: string, file: File, position: number) {
  const bmp = await createImageBitmap(file);
  const enc = async (max: number, q: number) => {
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return { blob: await c.convertToBlob({ type: 'image/jpeg', quality: q }), w: c.width, h: c.height };
  };
  const full = await enc(1600, 0.82), thumb = await enc(480, 0.75);
  const base = `${state.householdId}/${recipeId}/${crypto.randomUUID()}`;
  for (const [p, b] of [[`${base}.jpg`, full.blob], [`${base}_thumb.jpg`, thumb.blob]] as const) {
    const { error } = await sb.storage.from(BUCKET).upload(p, b, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    await set(p, b, imgDb);
  }
  return save('recipe_photos', { recipe_id: recipeId, storage_path: `${base}.jpg`, thumb_path: `${base}_thumb.jpg`, width: full.w, height: full.h, position });
}

export async function signOut() {
  await sb.auth.signOut();
  for (const k of [...TABLES, 'marks', 'householdId', 'lastSync', 'outbox']) await del(k, dataDb);
  state.t = emptyTables(); state.householdId = null; emit();
}
