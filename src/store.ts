import { get, getMany, set, del, createStore } from 'idb-keyval';
import { useEffect, useState } from 'preact/hooks';
import type { Rows, TableName } from './types';
import { HOME_TABLES } from './homeTypes';

// The Supabase client is ~60% of the app's code. It loads after the first paint,
// so the cached recipes show before it is even parsed.
type SB = typeof import('./supabase');
let sbMod: Promise<SB> | null = null;
export const client = () => (sbMod ??= import('./supabase'));
const BUCKET = 'recipe-photos';
// Files of other records (homes, projects, quotes…) live in the 'files' bucket, under <household>/<table>/<id>/.
const FILE_PATH = /^[^/]+\/(homes|home_projects|quotes|vendors|home_items)\//;
const bucketFor = (path: string) => (FILE_PATH.test(path) ? 'files' : BUCKET);
const AUTH_KEY = 'sb-kabpjkwkcofqxanrofnc-auth-token';

// ---- local cache (IndexedDB) -------------------------------------------------
const dataDb = createStore('home-data', 'kv');
const imgDb = createStore('home-images', 'kv');
export const TABLES: TableName[] = ['recipes', 'recipe_photos', 'recipe_links', 'events', 'event_items', ...HOME_TABLES];

type Tables = { [K in TableName]: Map<string, Rows[K]> };
interface User { email?: string }
interface State {
  ready: boolean; user: User | null; householdId: string | null;
  t: Tables; rev: Record<TableName, number>;
  syncing: boolean; lastSync: string | null; error: string | null; pending: number;
}
const emptyTables = () => Object.fromEntries(TABLES.map((k) => [k, new Map()])) as unknown as Tables;
const zeroRev = () => Object.fromEntries(TABLES.map((k) => [k, 0])) as Record<TableName, number>;

export const state: State = { ready: false, user: null, householdId: null, t: emptyTables(), rev: zeroRev(), syncing: false, lastSync: null, error: null, pending: 0 };
let version = 0;
const subs = new Set<() => void>();
function emit() { version++; subs.forEach((f) => f()); }
export function useStore() {
  const [, setV] = useState(version);
  useEffect(() => { const f = () => setV(version); subs.add(f); return () => { subs.delete(f); }; }, []);
  return state;
}
export function rows<K extends TableName>(k: K): Rows[K][] { return [...state.t[k].values()]; }
function put(k: TableName, r: any) { if (r.deleted_at) state.t[k].delete(r.id); else (state.t[k] as Map<string, any>).set(r.id, r); state.rev[k]++; }
async function saveTable(k: TableName) { await set(k, [...state.t[k].values()], dataDb); }

/** Show cached data right away. Sign-in is checked from local storage, with no network wait. */
export async function boot() {
  try { state.user = JSON.parse(localStorage.getItem(AUTH_KEY) ?? 'null')?.user ?? null; } catch { state.user = null; }
  const [hid, last, outbox, ...lists] = await getMany(['householdId', 'lastSync', 'outbox', ...TABLES], dataDb);
  TABLES.forEach((k, i) => { for (const r of (lists[i] as any[]) ?? []) (state.t[k] as Map<string, any>).set(r.id, r); });
  state.householdId = hid ?? null; state.lastSync = last ?? null; state.pending = (outbox ?? []).length;
  await warmThumbs(thumbsInListOrder().slice(0, 16)); // the first screenful, before the first paint
  state.ready = true; emit();
  await new Promise((r) => setTimeout(r, 0));
  await warmThumbs(); // the rest, right after (rows already on screen pick them up themselves)
  navigator.storage?.persist?.(); // ask the browser not to evict the cache
  // Everything below happens after the first paint.
  const { sb } = await client();
  sb.auth.onAuthStateChange((event, s) => {
    if (event === 'SIGNED_OUT') { state.user = null; emit(); return; }
    if (s) { const was = !!state.user; state.user = s.user; emit(); if (!was) sync(); }
  });
  if (state.user) sync();
  addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
}

// ---- sync: pull rows changed since last pull, push queued edits --------------
let syncing: Promise<void> | null = null;
export function sync() { if (!syncing) syncing = doSync().finally(() => { syncing = null; }); return syncing; }

async function doSync() {
  if (!state.user || !navigator.onLine) return;
  state.syncing = true; state.error = null; emit();
  try {
    const { sb } = await client();
    const { data: sess } = await sb.auth.getSession();
    if (!sess.session) { state.syncing = false; return; }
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
        for (const r of data as any[]) { put(k, r); since = r.updated_at; changed = true; }
        if (data.length < 1000) break;
      }
      if (changed) { marks[k] = since; await saveTable(k); emit(); }
    }
    await set('marks', marks, dataDb);
    state.lastSync = new Date().toISOString(); await set('lastSync', state.lastSync, dataDb);
    prefetchPhotos();
  } catch (e: any) {
    state.error = e?.message ?? String(e);
  } finally { state.syncing = false; emit(); }
}

// ---- writes: apply locally right away, then send (queued if offline) ---------
type Op = { table: TableName; row: any };
async function flushOutbox() {
  const { sb } = await client();
  let box: Op[] = (await get('outbox', dataDb)) ?? [];
  while (box.length) {
    const op = box[0];
    const { data, error } = await sb.from(op.table).upsert(op.row).select().single();
    if (error) throw error;
    put(op.table, data); await saveTable(op.table);
    box = box.slice(1); await set('outbox', box, dataDb); state.pending = box.length;
  }
}

export async function save<K extends TableName>(table: K, row: Partial<Rows[K]>): Promise<Rows[K]> {
  const now = new Date().toISOString();
  const full: any = { ...(row.id ? state.t[table].get(row.id) : {}), ...row };
  if (!full.id) { full.id = crypto.randomUUID(); full.created_at = now; }
  full.household_id = state.householdId;
  const local = { ...full, updated_at: now };
  put(table, local); emit();
  await saveTable(table);
  const { updated_at, ...send } = full; // the server sets updated_at itself
  const box: Op[] = (await get('outbox', dataDb)) ?? [];
  box.push({ table, row: send }); await set('outbox', box, dataDb); state.pending = box.length;
  emit(); sync();
  return local;
}
export const remove = (table: TableName, id: string) => save(table, { id, deleted_at: new Date().toISOString() } as any);

// ---- images ------------------------------------------------------------------
// Thumbnails are all read into memory in one go at startup, so the list paints with photos.
// Full-size photos are read when needed (or when a finger touches a row) and kept once read.
const urlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
export function cachedUrl(path: string) { return urlCache.get(path); }

/** Thumbnails in the list's default (A–Z) order, so the first screenful can be read first. */
function thumbsInListOrder() {
  const first = new Map<string, Rows['recipe_photos']>();
  for (const p of state.t.recipe_photos.values()) { const c = first.get(p.recipe_id); if (!c || p.position < c.position) first.set(p.recipe_id, p); }
  const c = new Intl.Collator(undefined, { sensitivity: 'base' });
  return rows('recipes').sort((a, b) => c.compare(a.name, b.name)).map((r) => first.get(r.id)?.thumb_path).filter((p): p is string => !!p);
}

async function warmThumbs(only?: string[]) {
  const paths = (only ?? rows('recipe_photos').map((p) => p.thumb_path)).filter((p): p is string => !!p && !urlCache.has(p));
  if (!paths.length) return;
  const blobs = await getMany(paths, imgDb);
  paths.forEach((p, i) => { if (blobs[i]) urlCache.set(p, URL.createObjectURL(blobs[i])); });
}

async function download(path: string): Promise<Blob | null> {
  if (!navigator.onLine || !state.user) return null;
  const { sb } = await client();
  const { data } = await sb.storage.from(bucketFor(path)).download(path);
  if (data) await set(path, data, imgDb);
  return data ?? null;
}

export function imageUrl(path: string): Promise<string | null> {
  const hit = urlCache.get(path);
  if (hit) return Promise.resolve(hit);
  if (!inflight.has(path)) inflight.set(path, (async () => {
    const blob: Blob | null = (await get(path, imgDb)) ?? (await download(path));
    if (!blob) return null;
    const u = URL.createObjectURL(blob);
    // Decode before showing, so the photo appears whole instead of painting in.
    await new Promise<void>((res) => { const i = new Image(); i.src = u; i.decode().then(res, res); });
    urlCache.set(path, u); return u;
  })().finally(() => inflight.delete(path)));
  return inflight.get(path)!;
}

/** Start reading a recipe's first full-size photo, e.g. on touch, so it's ready when the page opens. */
export function preloadRecipe(id: string) {
  let best: Rows['recipe_photos'] | undefined;
  for (const p of state.t.recipe_photos.values()) if (p.recipe_id === id && (!best || p.position < best.position)) best = p;
  if (best) imageUrl(best.storage_path);
}

async function fetchMissing(paths: string[], workers: number) {
  const have = await getMany(paths, imgDb);
  const missing = paths.filter((_, i) => !have[i]);
  let i = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (i < missing.length && navigator.onLine) { const p = missing[i++]; try { await download(p); } catch { /* retried next sync */ } }
  }));
  return missing.length;
}

let prefetching = false;
async function prefetchPhotos() {
  if (prefetching) return; prefetching = true;
  try {
    const photos = rows('recipe_photos');
    if (await fetchMissing(photos.map((p) => p.thumb_path).filter(Boolean) as string[], 8)) { await warmThumbs(); emit(); }
    await fetchMissing(rows('attachments').map((a) => a.thumb_path).filter(Boolean) as string[], 4);
    if (!(navigator as any).connection?.saveData) await fetchMissing(photos.map((p) => p.storage_path), 4);
  } finally { prefetching = false; }
}

export async function uploadPhoto(recipeId: string, file: File, position: number) {
  const { sb } = await client();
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
    await set(p, b, imgDb); urlCache.set(p, URL.createObjectURL(b));
  }
  return save('recipe_photos', { recipe_id: recipeId, storage_path: `${base}.jpg`, thumb_path: `${base}_thumb.jpg`, width: full.w, height: full.h, position });
}

/** Attach a file to any record. Photos are resized (1600px + 480px thumb); other files are stored as they are. */
export async function uploadAttachment(ownerTable: string, ownerId: string, file: File, role = 'file') {
  const { sb } = await client();
  const base = `${state.householdId}/${ownerTable}/${ownerId}/${crypto.randomUUID()}`;
  const put1 = async (p: string, b: Blob, type: string) => {
    const { error } = await sb.storage.from('files').upload(p, b, { contentType: type, cacheControl: '31536000' });
    if (error) throw error;
    await set(p, b, imgDb);
  };
  const position = rows('attachments').filter((a) => a.owner_id === ownerId).length;
  if (file.type.startsWith('image/')) {
    try {
      const bmp = await createImageBitmap(file);
      const enc = async (max: number, q: number) => {
        const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
        const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
        c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
        return { blob: await c.convertToBlob({ type: 'image/jpeg', quality: q }), w: c.width, h: c.height };
      };
      const full = await enc(1600, 0.82), thumb = await enc(480, 0.75);
      await put1(`${base}.jpg`, full.blob, 'image/jpeg'); await put1(`${base}_thumb.jpg`, thumb.blob, 'image/jpeg');
      return save('attachments', { owner_table: ownerTable, owner_id: ownerId, role: role === 'file' ? 'photo' : role, storage_path: `${base}.jpg`, thumb_path: `${base}_thumb.jpg`, filename: file.name, mime: 'image/jpeg', size: full.blob.size, width: full.w, height: full.h, position });
    } catch { /* not decodable here (e.g. HEIC on some browsers): store as is */ }
  }
  const ext = (file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? '').toLowerCase();
  await put1(base + ext, file, file.type || 'application/octet-stream');
  return save('attachments', { owner_table: ownerTable, owner_id: ownerId, role, storage_path: base + ext, thumb_path: null, filename: file.name, mime: file.type || null, size: file.size, width: null, height: null, position });
}

/** Open a stored file (PDF etc.) in a new tab, from the device cache when it's there. */
export async function openFile(path: string) {
  const w = window.open('', '_blank');
  let blob: Blob | null = (await get(path, imgDb)) ?? (await download(path));
  if (!blob) { w?.close(); alert('This file is not on this device yet. Try again when online.'); return; }
  const u = URL.createObjectURL(blob);
  if (w) w.location.href = u; else location.href = u;
}

export async function signIn(email: string, password: string, create: boolean) {
  const { sb } = await client();
  return create
    ? sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
    : sb.auth.signInWithPassword({ email, password });
}

export async function signOut() {
  const { sb } = await client();
  await sb.auth.signOut();
  for (const k of [...TABLES, 'marks', 'householdId', 'lastSync', 'outbox']) await del(k, dataDb);
  state.t = emptyTables(); state.rev = zeroRev(); state.householdId = null; state.user = null; emit();
}
