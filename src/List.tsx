import { Component } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { preloadRecipe, rows, save, useStore } from './store';
import { fold, go } from './util';
import { collator, sortByName } from './sort';
import { Img } from './Img';
import type { Photo, Recipe } from './types';

type View = 'list' | 'grid' | 'compact';
type Sort = 'name' | 'new';
type Group = 'none' | 'category' | 'cuisine' | 'course';
interface Prefs { view: View; sort: Sort; group: Group }
const PREFS_KEY = 'list-prefs';
const loadPrefs = (): Prefs => ({ view: 'list', sort: 'name', group: 'none', ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') });

let saved = { q: '', cat: '', made: false, starOnly: false };

type Item = { kind: 'head'; title: string; count: number } | { kind: 'recipe'; r: Recipe };

export function List() {
  const s = useStore();
  const [q, setQ] = useState(saved.q); const [cat, setCat] = useState(saved.cat);
  const [made, setMade] = useState(saved.made); const [starOnly, setStarOnly] = useState(saved.starOnly);
  const [prefs, setPrefsState] = useState(loadPrefs);
  const [panel, setPanel] = useState(false);
  saved = { q, cat, made, starOnly };
  const setPrefs = (p: Partial<Prefs>) => { const n = { ...prefs, ...p }; setPrefsState(n); localStorage.setItem(PREFS_KEY, JSON.stringify(n)); };

  const { recipes, thumbs, cats, byName, byNew } = useMemo(() => {
    const recipes = rows('recipes');
    const thumbs = new Map<string, Photo>();
    for (const p of rows('recipe_photos')) { const c = thumbs.get(p.recipe_id); if (!c || p.position < c.position) thumbs.set(p.recipe_id, p); }
    const cats = [...new Set(recipes.map((r) => r.category).filter(Boolean) as string[])].sort();
    const byName = sortByName(recipes);
    const byNew = [...recipes].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { recipes, thumbs, cats, byName, byNew };
  }, [s.rev.recipes, s.rev.recipe_photos]);
  // Search text is built on the first keystroke, not at startup.
  const hay = useMemo(() => q ? new Map(recipes.map((r) => [r.id, fold([r.name, r.category, r.cuisine, r.course, ...r.tags, r.ingredients_md, r.comments].join(' '))])) : null, [recipes, !!q]);
  // First paint draws one screenful; the rest follows a moment later.
  const [limit, setLimit] = useState(30);
  useEffect(() => { const t = setTimeout(() => setLimit(Infinity), 50); return () => clearTimeout(t); }, []);

  const terms = fold(q).split(/\s+/).filter(Boolean);
  const list = (prefs.sort === 'name' ? byName : byNew).filter((r) =>
    (!cat || r.category === cat) && (!made || r.made_it) && (!starOnly || r.starred) && (!hay || terms.every((t) => hay.get(r.id)!.includes(t))));

  // Starred recipes always come first, in their own section.
  const items: Item[] = [];
  const starred = list.filter((r) => r.starred), rest = list.filter((r) => !r.starred);
  const section = (title: string, rs: Recipe[]) => { if (rs.length) { items.push({ kind: 'head', title, count: rs.length }); for (const r of rs) items.push({ kind: 'recipe', r }); } };
  if (starred.length && !starOnly) section('★ Starred', starred); else for (const r of starred) items.push({ kind: 'recipe', r });
  if (prefs.group === 'none') {
    if (starred.length && !starOnly && rest.length) section('All recipes', rest); else for (const r of rest) items.push({ kind: 'recipe', r });
  } else {
    const groups = new Map<string, Recipe[]>();
    for (const r of rest) { const k = r[prefs.group] || 'Other'; groups.set(k, [...(groups.get(k) ?? []), r]); }
    for (const k of [...groups.keys()].sort((a, b) => (a === 'Other' ? 1 : b === 'Other' ? -1 : collator.compare(a, b)))) section(k, groups.get(k)!);
  }

  const shown = items.slice(0, limit);
  const blocks: preact.JSX.Element[] = [];
  let cur: Recipe[] = [];
  const flush = () => { if (cur.length) { blocks.push(<ul class={'list view-' + prefs.view}>{cur.map((r) => <Row key={r.id} r={r} p={thumbs.get(r.id)} view={prefs.view} />)}</ul>); cur = []; } };
  for (const it of shown) { if (it.kind === 'head') { flush(); blocks.push(<h2 class="list-head">{it.title} <span class="muted">{it.count}</span></h2>); } else cur.push(it.r); }
  flush();

  return (
    <main>
      <header class="bar">
        <input class="search" type="search" placeholder={`Search ${recipes.length} recipes`} value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <button class={panel ? 'icon on' : 'icon'} title="View options" aria-expanded={panel} onClick={() => setPanel(!panel)}>☰</button>
        <button class="icon" title="New recipe" onClick={() => go('new')}>＋</button>
      </header>
      {panel && (
        <div class="view-panel">
          <Seg label="View" value={prefs.view} set={(v) => setPrefs({ view: v })} opts={[['list', 'List'], ['grid', 'Photos'], ['compact', 'Compact']]} />
          <Seg label="Sort" value={prefs.sort} set={(v) => setPrefs({ sort: v })} opts={[['name', 'A–Z'], ['new', 'Newest']]} />
          <Seg label="Group" value={prefs.group} set={(v) => setPrefs({ group: v })} opts={[['none', 'None'], ['category', 'Category'], ['cuisine', 'Cuisine'], ['course', 'Course']]} />
        </div>
      )}
      <div class="chips">
        <button class={!cat && !made && !starOnly ? 'chip on' : 'chip'} onClick={() => { setCat(''); setMade(false); setStarOnly(false); }}>All</button>
        <button class={starOnly ? 'chip on' : 'chip'} onClick={() => setStarOnly(!starOnly)}>★ Starred</button>
        <button class={made ? 'chip on' : 'chip'} onClick={() => setMade(!made)}>Made it</button>
        {cats.map((c) => <button class={cat === c ? 'chip on' : 'chip'} onClick={() => setCat(cat === c ? '' : c)}>{c}</button>)}
      </div>
      {blocks}
      {!list.length && <p class="muted pad">{recipes.length ? (starOnly ? 'No starred recipes yet. Tap ☆ on a recipe to star it.' : 'No matches.') : s.syncing ? 'Loading your recipes…' : 'No recipes yet.'}</p>}
    </main>
  );
}

function Seg<T extends string>({ label, value, set, opts }: { label: string; value: T; set: (v: T) => void; opts: [T, string][] }) {
  return (
    <div class="seg-row"><span class="seg-label">{label}</span>
      <div class="seg">{opts.map(([v, l]) => <button class={v === value ? 'on' : ''} onClick={() => set(v)}>{l}</button>)}</div>
    </div>
  );
}

export function StarButton({ r, class: cls = '' }: { r: Recipe; class?: string }) {
  return (
    <button type="button" class={'star ' + (r.starred ? 'on ' : '') + cls} aria-pressed={!!r.starred} title={r.starred ? 'Unstar' : 'Star'}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); save('recipes', { id: r.id, starred: !r.starred }); }}
      onPointerDown={(e) => e.stopPropagation()}>{r.starred ? '★' : '☆'}</button>
  );
}

/** A list row. It only re-renders when its own recipe, photo or the view changes, so updates elsewhere stay cheap. */
type RowProps = { r: Recipe; p?: Photo; view: View };
class Row extends Component<RowProps> {
  shouldComponentUpdate(n: RowProps) { return n.r !== this.props.r || n.p !== this.props.p || n.view !== this.props.view; }
  render({ r, p, view }: RowProps) {
    const meta = [r.category, r.cuisine, r.made_it ? '✓ made' : ''].filter(Boolean).join(' · ');
    const img = view === 'compact' ? null : p ? <Img class="thumb" path={p.thumb_path ?? p.storage_path} /> : <div class="thumb img-ph" />;
    return (
      <li><a class="row" href={`#/r/${r.id}`} onPointerDown={() => preloadRecipe(r.id)}>
        {img}
        <div class="row-text">
          <div class="row-name">{r.name}</div>
          {view !== 'grid' && meta && <div class="row-meta">{meta}</div>}
        </div>
        <StarButton r={r} />
      </a></li>
    );
  }
}


