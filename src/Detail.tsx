import { rows, save, state, useStore } from './store';
import { go, md } from './util';
import { Img } from './Img';

export function Detail({ id }: { id: string }) {
  const s = useStore();
  const r = s.t.recipes.get(id);
  if (!r) return <main class="pad"><a href="#/">← Recipes</a><p class="muted">{s.syncing ? 'Loading…' : 'Recipe not found.'}</p></main>;
  const photos = rows('recipe_photos').filter((p) => p.recipe_id === id).sort((a, b) => a.position - b.position);
  const links = rows('recipe_links').filter((l) => l.recipe_id === id);
  const events = rows('event_items').filter((i) => i.recipe_id === id).map((i) => state.t.events.get(i.event_id)).filter(Boolean);
  const meta = [r.category, r.cuisine, r.course, r.meal_type].filter(Boolean);
  return (
    <main class="detail">
      <header class="bar">
        <a class="icon" href="#/">←</a>
        <span class="grow" />
        <button onClick={() => go(`r/${id}/edit`)}>Edit</button>
        <button class="primary" onClick={() => go(`r/${id}/cook`)}>Cook</button>
      </header>
      {photos.length > 0 && <div class="gallery">{photos.map((p) => <Img class="hero" path={p.storage_path} ratio={p.width && p.height ? p.width / p.height : 4 / 3} />)}</div>}
      <div class="pad">
        <h1>{r.name}</h1>
        <div class="chips static">
          {meta.map((m) => <span class="chip">{m}</span>)}
          {r.tags.map((t) => <span class="chip tag">{t}</span>)}
          {r.sources.map((t) => <span class="chip tag">from {t}</span>)}
        </div>
        <label class="check"><input type="checkbox" checked={r.made_it} onChange={() => save('recipes', { id, made_it: !r.made_it })} /> Made it</label>
        {(r.source_url || r.youtube_url || links.length > 0) && (
          <ul class="links">
            {r.source_url && <li><a href={r.source_url} target="_blank" rel="noopener">Recipe page ↗</a></li>}
            {r.youtube_url && <li><a href={r.youtube_url} target="_blank" rel="noopener">Video ↗</a></li>}
            {links.map((l) => <li><a href={l.url ?? '#'} target="_blank" rel="noopener">{l.name || l.type || 'Link'} ↗</a></li>)}
          </ul>
        )}
        {r.ingredients_md && <section><h2>Ingredients</h2><div class="md" dangerouslySetInnerHTML={{ __html: md(r.ingredients_md) }} /></section>}
        {r.instructions_md && <section><h2>Instructions</h2><div class="md" dangerouslySetInnerHTML={{ __html: md(r.instructions_md) }} /></section>}
        {r.comments && <section><h2>Notes</h2><div class="md" dangerouslySetInnerHTML={{ __html: md(r.comments) }} /></section>}
        {!r.ingredients_md && !r.instructions_md && <p class="muted">No recipe written in yet. <a href={`#/r/${id}/edit`}>Add one</a></p>}
        {events.length > 0 && <section><h2>Served at</h2><ul class="links">{events.map((e) => <li><a href={`#/events/${e!.id}`}>{e!.name}</a></li>)}</ul></section>}
      </div>
    </main>
  );
}
