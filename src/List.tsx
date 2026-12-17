import { useMemo, useState } from 'preact/hooks';
import { rows, useStore } from './store';
import { fold, go } from './util';
import { Img } from './Img';
import type { Photo, Recipe } from './types';

let saved = { q: '', cat: '', made: false, sort: 'name' as 'name' | 'new' };

export function List() {
  const s = useStore();
  const [q, setQ] = useState(saved.q); const [cat, setCat] = useState(saved.cat);
  const [made, setMade] = useState(saved.made); const [sort, setSort] = useState(saved.sort);
  saved = { q, cat, made, sort };

  const { recipes, thumbs, cats, hay } = useMemo(() => {
    const recipes = rows('recipes');
    const thumbs = new Map<string, Photo>();
    for (const p of rows('recipe_photos')) { const c = thumbs.get(p.recipe_id); if (!c || p.position < c.position) thumbs.set(p.recipe_id, p); }
    const cats = [...new Set(recipes.map((r) => r.category).filter(Boolean) as string[])].sort();
    const hay = new Map(recipes.map((r) => [r.id, fold([r.name, r.category, r.cuisine, r.course, ...r.tags, r.ingredients_md, r.comments].join(' '))]));
    return { recipes, thumbs, cats, hay };
  }, [s.t.recipes.size, s.t.recipe_photos.size, s.lastSync, s.pending]);

  const terms = fold(q).split(/\s+/).filter(Boolean);
  const list = recipes
    .filter((r) => (!cat || r.category === cat) && (!made || r.made_it) && terms.every((t) => hay.get(r.id)!.includes(t)))
    .sort(sort === 'name' ? (a, b) => fold(a.name).localeCompare(fold(b.name)) : (a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <main>
      <header class="bar">
        <input class="search" type="search" placeholder={`Search ${recipes.length} recipes`} value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <button class="icon" title="New recipe" onClick={() => go('new')}>＋</button>
      </header>
      <div class="chips">
        <button class={!cat && !made ? 'chip on' : 'chip'} onClick={() => { setCat(''); setMade(false); }}>All</button>
        <button class={made ? 'chip on' : 'chip'} onClick={() => setMade(!made)}>Made it</button>
        <button class="chip" onClick={() => setSort(sort === 'name' ? 'new' : 'name')}>{sort === 'name' ? 'A–Z' : 'Newest'}</button>
        {cats.map((c) => <button class={cat === c ? 'chip on' : 'chip'} onClick={() => setCat(cat === c ? '' : c)}>{c}</button>)}
      </div>
      <ul class="list">
        {list.map((r) => <Row r={r} p={thumbs.get(r.id)} />)}
        {!list.length && <li class="muted pad">{recipes.length ? 'No matches.' : s.syncing ? 'Loading your recipes…' : 'No recipes yet.'}</li>}
      </ul>
    </main>
  );
}

function Row({ r, p }: { r: Recipe; p?: Photo }) {
  return (
    <li><a class="row" href={`#/r/${r.id}`}>
      {p ? <Img class="thumb" path={p.thumb_path ?? p.storage_path} /> : <div class="thumb img-ph" />}
      <div class="row-text">
        <div class="row-name">{r.name}</div>
        <div class="row-meta">{[r.category, r.cuisine, r.made_it ? '✓ made' : ''].filter(Boolean).join(' · ')}</div>
      </div>
    </a></li>
  );
}
