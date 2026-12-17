import { useState } from 'preact/hooks';
import { remove, rows, save, state, useStore } from './store';
import { fold, go } from './util';
import type { EventItem } from './types';

export function Events() {
  useStore();
  const list = rows('events').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  async function add() {
    const name = prompt('Event name?'); if (!name) return;
    const e = await save('events', { name, date: null }); go(`events/${e.id}`);
  }
  return (
    <main>
      <header class="bar"><span class="grow title">Events & menus</span><button class="icon" onClick={add}>＋</button></header>
      <ul class="list">
        {list.map((e) => {
          const n = rows('event_items').filter((i) => i.event_id === e.id).length;
          return <li><a class="row" href={`#/events/${e.id}`}><div class="row-text"><div class="row-name">{e.name}</div>
            <div class="row-meta">{[e.date, `${n} dish${n === 1 ? '' : 'es'}`].filter(Boolean).join(' · ')}</div></div></a></li>;
        })}
      </ul>
    </main>
  );
}

const COLS: [keyof EventItem, string][] = [['type', 'Type'], ['person', 'Who'], ['status', 'Status'], ['oven', 'Oven?'], ['oven_round', 'Oven round'], ['cooking_dish', 'Cooking dish'], ['serving_dish', 'Serving dish'], ['pre_prepared', 'Pre-prepared?']];

export function EventView({ id }: { id: string }) {
  const s = useStore();
  const e = s.t.events.get(id);
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  if (!e) return <main class="pad"><a href="#/events">← Events</a></main>;
  const items = rows('event_items').filter((i) => i.event_id === id && (showArchived || !i.archived)).sort((a, b) => a.position - b.position);
  const archived = rows('event_items').filter((i) => i.event_id === id && i.archived).length;
  const recipes = rows('recipes');
  const matches = adding.length > 1 ? recipes.filter((r) => fold(r.name).includes(fold(adding))).slice(0, 6) : [];
  const nextPos = items.reduce((m, i) => Math.max(m, i.position + 1), 0);
  const addItem = (recipe_id: string | null, title: string) => { save('event_items', { event_id: id, recipe_id, title, optional: false, archived: false, position: nextPos }); setAdding(''); };
  const byType = new Map<string, EventItem[]>();
  for (const i of items) { const k = i.type ?? 'Other'; byType.set(k, [...(byType.get(k) ?? []), i]); }

  return (
    <main>
      <header class="bar">
        <a class="icon" href="#/events">←</a>
        <span class="grow title">{e.name}</span>
        <input type="date" value={e.date ?? ''} onChange={(ev) => save('events', { id, date: ev.currentTarget.value || null })} />
      </header>
      <div class="pad">
        <div class="add">
          <input placeholder="Add a dish or search recipes…" value={adding} onInput={(ev) => setAdding(ev.currentTarget.value)}
            onKeyDown={(ev) => { if (ev.key === 'Enter' && adding.trim()) addItem(null, adding.trim()); }} />
          {matches.map((r) => <button class="suggest" onClick={() => addItem(r.id, r.name)}>{r.name}</button>)}
        </div>
        {[...byType].map(([type, list]) => (
          <section><h2>{type}</h2>
            <ul class="items">{list.map((i) => {
              const r = i.recipe_id ? state.t.recipes.get(i.recipe_id) : undefined;
              const title = i.title || r?.name || 'Untitled';
              return (
                <li class={i.archived ? 'archived' : ''}>
                  <div class="item-head" onClick={() => setEditing(editing === i.id ? null : i.id)}>
                    <strong>{title}</strong>{i.optional && <span class="chip tag">optional</span>}
                    <span class="row-meta">{[i.person, i.status, i.oven === 'Yes' ? `oven ${i.oven_round ?? ''}`.trim() : '', i.start_at ? new Date(i.start_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''].filter(Boolean).join(' · ')}</span>
                  </div>
                  {editing === i.id && <ItemEdit i={i} recipeId={r?.id} />}
                </li>
              );
            })}</ul>
          </section>
        ))}
        {archived > 0 && <button class="small" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Hide' : 'Show'} {archived} archived</button>}
        <p><button class="danger small" onClick={() => { if (confirm(`Delete "${e.name}"?`)) { remove('events', id); go('events'); } }}>Delete event</button></p>
      </div>
    </main>
  );
}

function ItemEdit({ i, recipeId }: { i: EventItem; recipeId?: string }) {
  const upd = (k: keyof EventItem) => (ev: any) => save('event_items', { id: i.id, [k]: ev.currentTarget.value || null });
  return (
    <div class="item-edit">
      {recipeId && <a href={`#/r/${recipeId}`}>Open recipe →</a>}
      <div class="grid2">
        <label>Title<input value={i.title ?? ''} onChange={upd('title')} /></label>
        {COLS.map(([k, l]) => <label>{l}<input value={(i[k] as string) ?? ''} onChange={upd(k)} /></label>)}
        <label>Start<input type="datetime-local" value={i.start_at ? toLocal(i.start_at) : ''} onChange={(ev) => save('event_items', { id: i.id, start_at: ev.currentTarget.value ? new Date(ev.currentTarget.value).toISOString() : null })} /></label>
      </div>
      <label>Notes<textarea rows={2} value={i.comments ?? ''} onChange={upd('comments')} /></label>
      <div class="row-actions">
        <label class="check"><input type="checkbox" checked={i.optional} onChange={() => save('event_items', { id: i.id, optional: !i.optional })} /> Optional</label>
        <label class="check"><input type="checkbox" checked={i.archived} onChange={() => save('event_items', { id: i.id, archived: !i.archived })} /> Archived</label>
        <button class="danger small" onClick={() => confirm('Remove this dish?') && remove('event_items', i.id)}>Remove</button>
      </div>
    </div>
  );
}
const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
