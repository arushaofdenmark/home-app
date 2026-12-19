import { useState } from 'preact/hooks';
import { remove, rows, save, state, useStore } from './store';
import { go } from './util';
import { Img } from './Img';
import { Card } from './Card';
import { Files } from './Files';
import { Field, Notes, Select } from './Fields';
import { PRIORITIES, STATUSES, estimate, money, num, projectsFor, spent, statusName, yearOf } from './homeUtil';
import type { Home, HomeProject } from './homeTypes';

const OPEN = new Set(['idea', 'planned', 'next', 'in_progress']);
const thisYear = String(new Date().getFullYear());

export function Homes() {
  useStore();
  const homes = rows('homes').sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  async function add() {
    const name = prompt('Name of the home?'); if (!name) return;
    const h = await save('homes', { name, position: homes.length }); go(`homes/${h.id}`);
  }
  return (
    <main>
      <header class="bar"><span class="grow title">Homes</span><a class="button small" href="#/vendors">Vendors</a><button class="icon" title="Add a home" onClick={add}>＋</button></header>
      <div class="pad">
        {homes.map((h) => {
          const ps = projectsFor(h.id); const open = ps.filter((p) => OPEN.has(p.status));
          return (
            <a class="home-card" href={`#/homes/${h.id}`}>
              {h.photo_path ? <Img class="home-photo" path={h.photo_path} /> : <div class="home-photo img-ph" />}
              <div class="home-card-text">
                <div class="row-name">{h.name}</div>
                <div class="row-meta">{h.address}</div>
                <div class="row-meta">{money(spent(ps))} spent · {open.length} open project{open.length === 1 ? '' : 's'}</div>
              </div>
            </a>
          );
        })}
        {!homes.length && <p class="muted">{state.syncing ? 'Loading…' : 'No homes yet.'}</p>}
        <UpNext />
      </div>
    </main>
  );
}

/** Projects marked up next or in progress, across all homes. */
function UpNext() {
  const list = rows('home_projects').filter((p) => p.status === 'next' || p.status === 'in_progress').sort(byPriority);
  if (!list.length) return null;
  return <><h2>Up next</h2><ul class="list flush">{list.map((p) => <ProjectRow p={p} showHome />)}</ul></>;
}

const byPriority = (a: HomeProject, b: HomeProject) => (a.priority ?? 9) - (b.priority ?? 9) || a.name.localeCompare(b.name);

function ProjectRow({ p, showHome }: { p: HomeProject; showHome?: boolean }) {
  const v = p.vendor_id ? state.t.vendors.get(p.vendor_id) : undefined;
  const h = showHome && p.home_id ? state.t.homes.get(p.home_id) : undefined;
  const est = p.status !== 'done' ? estimate(p) : null;
  const meta = [h?.name, p.area, p.priority ? PRIORITIES[p.priority] : '', p.status === 'done' ? (p.completed_on ?? '').slice(0, 7) : '', v?.name ?? (p.diy ? 'DIY' : ''), p.payment_pending ? 'payment pending' : ''].filter(Boolean);
  return (
    <li><a class="row" href={`#/projects/${p.id}`}>
      <div class="row-text grow">
        <div class="row-name">{p.name}</div>
        <div class="row-meta">{meta.join(' · ')}</div>
      </div>
      <div class="amount">{p.final_cost != null ? money(p.final_cost) : est != null ? <span class="muted">~{money(est)}</span> : ''}</div>
    </a></li>
  );
}

export function HomeView({ id }: { id: string }) {
  const s = useStore();
  const h = s.t.homes.get(id);
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  const [area, setArea] = useState('');
  const [editing, setEditing] = useState(false);
  if (!h) return <main class="pad"><a href="#/homes">← Homes</a><p class="muted">{s.syncing ? 'Loading…' : 'Home not found.'}</p></main>;
  const all = projectsFor(id);
  const done = all.filter((p) => p.status === 'done' || p.final_cost != null);
  const open = all.filter((p) => OPEN.has(p.status));
  const total = spent(all);
  const yearSpent = spent(all.filter((p) => yearOf(p) === thisYear));
  const openEst = open.reduce((t, p) => t + (estimate(p) ?? 0), 0);
  const areas = [...new Set(all.map((p) => p.area).filter(Boolean) as string[])].sort();
  const shown = all.filter((p) => (filter === 'all' || (filter === 'open' ? OPEN.has(p.status) : p.status === 'done')) && (!area || p.area === area));
  const byYear = new Map<string, number>();
  for (const p of done) { const y = yearOf(p) || 'Unknown'; byYear.set(y, (byYear.get(y) ?? 0) + +(p.final_cost ?? 0)); }
  const items = rows('home_items').filter((i) => i.home_id === id && !i.project_id);
  const upd = (patch: Partial<Home>) => save('homes', { id, ...patch });
  async function addProject() {
    const name = prompt('What needs doing?'); if (!name) return;
    const p = await save('home_projects', { home_id: id, name, status: 'planned', area: area || null, diy: false, payment_pending: false }); go(`projects/${p.id}`);
  }
  const groups = filter === 'done' ? [['done', shown.sort((a, b) => (b.completed_on ?? '').localeCompare(a.completed_on ?? ''))] as const]
    : STATUSES.map((st) => [st.key, shown.filter((p) => p.status === st.key).sort(byPriority)] as const).filter(([, l]) => l.length);

  return (
    <main>
      <header class="bar"><a class="icon" href="#/homes">←</a><span class="grow title">{h.name}</span><button class="icon" title="New project" onClick={addProject}>＋</button></header>
      {h.photo_path && <Img class="hero" path={h.photo_path} ratio={16 / 9} />}
      <div class="pad">
        <h1>{h.name}</h1>
        {h.address && <p class="muted">{h.address}</p>}
        <div class="stats">
          <Stat label="Spent to date" value={money(total)} sub={h.budget ? `of ${money(h.budget)} budget` : undefined} />
          <Stat label={`Spent in ${thisYear}`} value={money(yearSpent)} sub={h.annual_budget ? `${money(h.annual_budget - yearSpent)} left of ${money(h.annual_budget)}` : 'no yearly budget set'} />
          <Stat label="Open projects" value={String(open.length)} sub={openEst ? `~${money(openEst)} estimated` : undefined} />
        </div>

        <div class="chips static">
          {(['open', 'done', 'all'] as const).map((f) => <button class={filter === f ? 'chip on' : 'chip'} onClick={() => setFilter(f)}>{f === 'open' ? 'Open' : f === 'done' ? 'Done' : 'All'}</button>)}
          {areas.map((a) => <button class={area === a ? 'chip on' : 'chip tag'} onClick={() => setArea(area === a ? '' : a)}>{a}</button>)}
        </div>
        {groups.map(([k, list]) => <section><h2>{statusName(k)} <span class="muted">({list.length})</span></h2><ul class="list flush">{list.map((p) => <ProjectRow p={p} />)}</ul></section>)}
        {!shown.length && <p class="muted">No projects here. <button class="small" onClick={addProject}>Add one</button></p>}

        {byYear.size > 0 && (
          <Card title="Spend by year" extra={money(total)}>
            <table class="tbl">{[...byYear].sort((a, b) => b[0].localeCompare(a[0])).map(([y, t]) => <tr><td>{y}</td><td class="amount">{money(t)}</td></tr>)}</table>
          </Card>
        )}
        <Card title="Home details">
          {editing ? (
            <div class="form">
              <div class="grid2">
                <Field label="Name" value={h.name} onSave={(v) => v && upd({ name: v })} />
                <Field label="Kind" value={h.kind} placeholder="house, apartment…" onSave={(v) => upd({ kind: v || null })} />
              </div>
              <Field label="Address" value={h.address} onSave={(v) => upd({ address: v || null })} />
              <div class="grid2">
                <Field label="Overall budget" kind="number" value={h.budget} onSave={(v) => upd({ budget: num(v) })} />
                <Field label="Yearly budget" kind="number" value={h.annual_budget} onSave={(v) => upd({ annual_budget: num(v) })} />
                <Field label="Purchased on" kind="date" value={h.purchased_on} onSave={(v) => upd({ purchased_on: v || null })} />
                <Field label="Purchase price" kind="number" value={h.purchase_price} onSave={(v) => upd({ purchase_price: num(v) })} />
                <Field label="Year built" kind="number" value={h.year_built} onSave={(v) => upd({ year_built: num(v) })} />
                <Field label="Square feet" kind="number" value={h.square_feet} onSave={(v) => upd({ square_feet: num(v) })} />
                <Field label="Roof last replaced" kind="date" value={h.roof_replaced_on} onSave={(v) => upd({ roof_replaced_on: v || null })} />
                <Field label="Deck size" value={h.deck_size} onSave={(v) => upd({ deck_size: v || null })} />
              </div>
              <Field label="Zillow link" kind="url" value={h.zillow_url} onSave={(v) => upd({ zillow_url: v || null })} />
              <Field label="File storage link" kind="url" value={h.storage_url} onSave={(v) => upd({ storage_url: v || null })} />
              <label>Mortgagee<textarea rows={3} value={h.mortgagee ?? ''} onChange={(e) => upd({ mortgagee: e.currentTarget.value || null })} /></label>
              <p><button class="small" onClick={() => setEditing(false)}>Done</button></p>
            </div>
          ) : (
            <div>
              <dl class="facts">
                {fact('Kind', h.kind)}{fact('Purchased', h.purchased_on)}{fact('Purchase price', money(h.purchase_price))}
                {fact('Year built', h.year_built)}{fact('Square feet', h.square_feet?.toLocaleString())}{fact('Roof replaced', h.roof_replaced_on)}
                {fact('Deck', h.deck_size)}{fact('Overall budget', money(h.budget))}{fact('Yearly budget', money(h.annual_budget))}
                {fact('Mortgagee', h.mortgagee)}
              </dl>
              <ul class="links">
                {h.zillow_url && <li><a href={h.zillow_url} target="_blank" rel="noopener">Zillow ↗</a></li>}
                {h.storage_url && <li><a href={h.storage_url} target="_blank" rel="noopener">File storage ↗</a></li>}
              </ul>
              <button class="small" onClick={() => setEditing(true)}>Edit details</button>
            </div>
          )}
        </Card>
        <Card title="Notes"><Notes value={h.notes} onSave={(v) => upd({ notes: v })} /></Card>
        <Card title="Resources & documents" extra={items.length ? String(items.length) : undefined}><Items list={items} homeId={id} /></Card>
        <Card title="Photos & files"><Files table="homes" id={id} /></Card>
        <p><button class="danger small" onClick={() => { if (confirm(`Delete ${h.name}? Its projects are kept.`)) { remove('homes', id); go('homes'); } }}>Delete home</button></p>
      </div>
    </main>
  );
}

const fact = (k: string, v: unknown) => (v == null || v === '' ? null : <><dt>{k}</dt><dd>{String(v)}</dd></>);
function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div class="stat"><div class="stat-label">{label}</div><div class="stat-value">{value}</div>{sub && <div class="stat-sub">{sub}</div>}</div>;
}

/** Products, ideas, resources and documents. */
function Items({ list, homeId, projectId }: { list: ReturnType<typeof rows<'home_items'>>; homeId?: string | null; projectId?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const kinds = projectId ? ['product', 'idea'] : ['resource', 'document', 'product', 'idea'];
  async function add(kind: string) {
    const name = prompt(`Name of the ${kind}?`); if (!name) return;
    const i = await save('home_items', { kind: kind as any, name, home_id: homeId ?? null, project_id: projectId ?? null }); setOpen(i.id);
  }
  return (
    <div>
      <ul class="items">{list.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)).map((i) => (
        <li>
          <div class="item-head" onClick={() => setOpen(open === i.id ? null : i.id)}>
            <strong>{i.name}</strong><span class="chip tag">{i.kind}</span>
            <span class="row-meta">{[i.category, i.source, money(i.price)].filter(Boolean).join(' · ')}</span>
            {i.url && <a href={i.url} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>Link ↗</a>}
          </div>
          {open === i.id && (
            <div class="item-edit form">
              <div class="grid2">
                <Field label="Name" value={i.name} onSave={(v) => v && save('home_items', { id: i.id, name: v })} />
                <Select label="Kind" value={i.kind} options={kinds.map((k) => [k, k])} onSave={(v) => save('home_items', { id: i.id, kind: v as any })} />
                <Field label="Category" value={i.category} onSave={(v) => save('home_items', { id: i.id, category: v || null })} />
                <Field label="Source" value={i.source} onSave={(v) => save('home_items', { id: i.id, source: v || null })} />
                <Field label="Price" kind="number" value={i.price} onSave={(v) => save('home_items', { id: i.id, price: num(v) })} />
                <Field label="Link" kind="url" value={i.url} onSave={(v) => save('home_items', { id: i.id, url: v || null })} />
              </div>
              <Notes value={i.notes} onSave={(v) => save('home_items', { id: i.id, notes: v })} />
              <h3 class="small muted">Files</h3>
              <Files table="home_items" id={i.id} />
              <p><button class="danger small" onClick={() => confirm('Remove this?') && remove('home_items', i.id)}>Remove</button></p>
            </div>
          )}
        </li>
      ))}</ul>
      <div class="row-actions">{kinds.map((k) => <button class="small" onClick={() => add(k)}>＋ {k}</button>)}</div>
    </div>
  );
}
export { Items };
