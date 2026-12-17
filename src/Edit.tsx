import { useMemo, useState } from 'preact/hooks';
import { remove, rows, save, state, uploadPhoto, useStore } from './store';
import { go } from './util';
import { Img } from './Img';
import type { Recipe } from './types';

const FIELDS = ['category', 'cuisine', 'course', 'meal_type'] as const;
const LABELS: Record<string, string> = { category: 'Category', cuisine: 'Cuisine', course: 'Course', meal_type: 'Meal type' };

export function Edit({ id }: { id?: string }) {
  const s = useStore();
  const existing = id ? s.t.recipes.get(id) : undefined;
  const [f, setF] = useState<Partial<Recipe>>(() => existing ? { ...existing } : { name: '', tags: [], sources: [], made_it: false, has_recipe: false });
  const [tags, setTags] = useState((existing?.tags ?? []).join(', '));
  const [busy, setBusy] = useState<string | null>(null);
  const options = useMemo(() => {
    const all = rows('recipes'); const o: Record<string, string[]> = {};
    for (const k of [...FIELDS, 'tags'] as const) o[k] = [...new Set(all.flatMap((r) => (k === 'tags' ? r.tags : [r[k]]) as string[]).filter(Boolean))].sort();
    return o;
  }, [s.t.recipes.size]);
  const photos = id ? rows('recipe_photos').filter((p) => p.recipe_id === id).sort((a, b) => a.position - b.position) : [];
  const set = (k: keyof Recipe) => (e: any) => setF({ ...f, [k]: e.currentTarget.value || null });

  async function submit(e: Event) {
    e.preventDefault();
    if (!f.name?.trim()) return;
    const r = await save('recipes', { ...f, name: f.name.trim(), tags: tags.split(',').map((t) => t.trim()).filter(Boolean) });
    go(`r/${r.id}`);
  }
  async function addPhotos(files: FileList | null) {
    if (!files?.length || !id) return;
    try {
      let pos = photos.length ? photos[photos.length - 1].position + 1 : 0;
      for (const file of files) { setBusy(`Uploading ${file.name}…`); await uploadPhoto(id, file, pos++); }
    } catch (err: any) { alert('Photo upload failed: ' + (err?.message ?? err)); }
    setBusy(null);
  }
  async function del() {
    if (!id || !confirm(`Delete "${existing?.name}"?`)) return;
    await remove('recipes', id); go('');
  }

  return (
    <main class="edit">
      <header class="bar">
        <a class="icon" href={id ? `#/r/${id}` : '#/'}>✕</a>
        <span class="grow title">{id ? 'Edit recipe' : 'New recipe'}</span>
        <button class="primary" form="edit">Save</button>
      </header>
      <form id="edit" class="pad form" onSubmit={submit}>
        <label>Name<input required value={f.name ?? ''} onInput={set('name')} /></label>
        <div class="grid2">
          {FIELDS.map((k) => (
            <label>{LABELS[k]}<input list={'opt-' + k} value={(f[k] as string) ?? ''} onInput={set(k)} />
              <datalist id={'opt-' + k}>{options[k].map((o) => <option value={o} />)}</datalist></label>
          ))}
        </div>
        <label>Tags <span class="muted small">(comma separated)</span><input list="opt-tags" value={tags} onInput={(e) => setTags(e.currentTarget.value)} />
          <datalist id="opt-tags">{options.tags.map((o) => <option value={o} />)}</datalist></label>
        <label class="check"><input type="checkbox" checked={!!f.made_it} onChange={() => setF({ ...f, made_it: !f.made_it })} /> Made it</label>
        <label>Ingredients <span class="muted small">(one per line, start with “- ”)</span><textarea rows={10} value={f.ingredients_md ?? ''} onInput={set('ingredients_md')} /></label>
        <label>Instructions <span class="muted small">(numbered steps: “1. …”)</span><textarea rows={12} value={f.instructions_md ?? ''} onInput={set('instructions_md')} /></label>
        <label>Notes<textarea rows={3} value={f.comments ?? ''} onInput={set('comments')} /></label>
        <label>Recipe page link<input type="url" value={f.source_url ?? ''} onInput={set('source_url')} /></label>
        <label>Video link<input type="url" value={f.youtube_url ?? ''} onInput={set('youtube_url')} /></label>
        {id ? (
          <section>
            <h2>Photos</h2>
            <div class="photo-grid">
              {photos.map((p) => (
                <div class="photo-cell"><Img class="thumb-lg" path={p.thumb_path ?? p.storage_path} />
                  <button type="button" class="small" onClick={() => confirm('Remove this photo?') && remove('recipe_photos', p.id)}>Remove</button></div>
              ))}
            </div>
            <label class="button">Add photos<input type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos(e.currentTarget.files)} /></label>
            {busy && <p class="muted">{busy}</p>}
          </section>
        ) : <p class="muted small">You can add photos after saving.</p>}
        {id && <button type="button" class="danger" onClick={del}>Delete recipe</button>}
        {!state.householdId && <p class="note">Can't save yet: this account isn't linked to the household.</p>}
      </form>
    </main>
  );
}
