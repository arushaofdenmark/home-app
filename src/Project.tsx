import { useState } from 'preact/hooks';
import { remove, rows, save, state, useStore } from './store';
import { Card } from './Card';
import { Files } from './Files';
import { Field, Notes, Select } from './Fields';
import { Items } from './Homes';
import { PRIORITIES, STATUSES, money, num, quotesFor, vendorsIn } from './homeUtil';
import type { HomeProject, Quote } from './homeTypes';

// Project quotes only offer home-service vendors (plumbers, roofers…), not insurers or accountants.
const QUOTE_DOMAINS = ['home'];

export function ProjectView({ id }: { id: string }) {
  const s = useStore();
  const p = s.t.home_projects.get(id);
  if (!p) return <main class="pad"><a href="#/homes">← Homes</a><p class="muted">{s.syncing ? 'Loading…' : 'Project not found.'}</p></main>;
  const upd = (patch: Partial<HomeProject>) => save('home_projects', { id, ...patch });
  const home = p.home_id ? s.t.homes.get(p.home_id) : undefined;
  const back = home ? `#/homes/${home.id}` : '#/homes';
  const quotes = quotesFor(id);
  const hired = p.vendor_id ? s.t.vendors.get(p.vendor_id) : undefined;
  const vendors = vendorsIn(QUOTE_DOMAINS).sort((a, b) => a.name.localeCompare(b.name));
  const items = rows('home_items').filter((i) => i.project_id === id);
  return (
    <main>
      <header class="bar"><a class="icon" href={back}>←</a><span class="grow title">{home?.name ?? 'Project'}</span></header>
      <div class="pad">
        <input class="title-input" value={p.name} onChange={(e) => e.currentTarget.value.trim() && upd({ name: e.currentTarget.value.trim() })} />
        <div class="chips static">
          {STATUSES.map((st) => <button class={p.status === st.key ? 'chip on' : 'chip'} onClick={() => upd({ status: st.key, completed_on: st.key === 'done' && !p.completed_on ? new Date().toISOString().slice(0, 10) : p.completed_on })}>{st.name}</button>)}
        </div>
        <div class="form">
          <div class="grid2">
            <Select label="Priority" value={String(p.priority ?? '')} options={PRIORITIES.map((n, i) => [i ? String(i) : '', n || '—'])} onSave={(v) => upd({ priority: v ? +v : null })} />
            <Select label="Home" value={p.home_id} options={[['', '—'], ...rows('homes').map((h) => [h.id, h.name] as [string, string])]} onSave={(v) => upd({ home_id: v || null })} />
            <Field label="Area" value={p.area} placeholder="Kitchen, Garage, Roof…" onSave={(v) => upd({ area: v || null })} />
            <Field label="Category" value={p.category} placeholder="Heating, Walls…" onSave={(v) => upd({ category: v || null })} />
            <Field label="Budget" kind="number" value={p.budget} onSave={(v) => upd({ budget: num(v) })} />
            <Field label="Final cost" kind="number" value={p.final_cost} onSave={(v) => upd({ final_cost: num(v) })} />
            <Field label="Started" kind="date" value={p.started_on} onSave={(v) => upd({ started_on: v || null })} />
            <Field label="Completed" kind="date" value={p.completed_on} onSave={(v) => upd({ completed_on: v || null })} />
          </div>
          <Select label="Who did it" value={p.vendor_id} options={[['', p.diy ? 'Us (DIY)' : '—'], ...vendors.map((v) => [v.id, v.name] as [string, string])]} onSave={(v) => upd({ vendor_id: v || null })} />
          {hired && <p class="small"><a href={`#/vendors/${hired.id}`}>{hired.name} →</a></p>}
          <div class="row-actions">
            <label class="check"><input type="checkbox" checked={p.diy} onChange={() => upd({ diy: !p.diy })} /> We did it ourselves</label>
            <label class="check"><input type="checkbox" checked={p.payment_pending} onChange={() => upd({ payment_pending: !p.payment_pending })} /> Payment pending</label>
          </div>
          <Field label="Receipt link" kind="url" value={p.receipt_url} onSave={(v) => upd({ receipt_url: v || null })} />
          {p.receipt_url && <p class="small"><a href={p.receipt_url} target="_blank" rel="noopener">Open receipt ↗</a></p>}
        </div>
        <Card title="Quotes" extra={quotes.length ? `${quotes.length}` : undefined}><Quotes p={p} quotes={quotes} /></Card>
        <Card title="Notes"><Notes value={p.notes} onSave={(v) => upd({ notes: v })} /></Card>
        <Card title="Products & ideas" extra={items.length ? String(items.length) : undefined}><Items list={items} homeId={p.home_id} projectId={id} /></Card>
        <Card title="Photos, invoices & COIs"><Files table="home_projects" id={id} /></Card>
        <p><button class="danger small" onClick={() => { if (confirm(`Delete "${p.name}"?`)) { remove('home_projects', id); location.hash = back; } }}>Delete project</button></p>
      </div>
    </main>
  );
}

function Quotes({ p, quotes }: { p: HomeProject; quotes: Quote[] }) {
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const live = quotes.filter((q) => showArchived || !q.archived).sort((a, b) => (a.amount ?? Infinity) - (b.amount ?? Infinity));
  const archived = quotes.filter((q) => q.archived).length;
  const low = Math.min(...quotes.filter((q) => !q.archived && q.amount != null && q.project_ids.length === 1).map((q) => +q.amount!));
  function accept(q: Quote) {
    const on = !q.accepted;
    save('quotes', { id: q.id, accepted: on });
    if (on && q.vendor_id) save('home_projects', { id: p.id, vendor_id: q.vendor_id, budget: p.budget ?? q.amount });
  }
  return (
    <div>
      <ul class="items">{live.map((q) => {
        const v = q.vendor_id ? state.t.vendors.get(q.vendor_id) : undefined;
        const others = q.project_ids.filter((x) => x !== p.id).map((x) => state.t.home_projects.get(x)?.name).filter(Boolean);
        return (
          <li class={q.archived ? 'archived' : ''}>
            <div class="item-head" onClick={() => setOpen(open === q.id ? null : q.id)}>
              <strong>{v?.name ?? 'Unknown vendor'}</strong>
              <span class="amount">{q.amount != null ? money(q.amount) : 'no price'}</span>
              {q.accepted && <span class="chip tag">✓ accepted</span>}
              {+(q.amount ?? -1) === low && quotes.length > 1 && !q.accepted && <span class="chip tag">lowest</span>}
              <span class="row-meta">{[q.kind, q.quoted_on, others.length ? `also covers ${others.join(', ')}` : ''].filter(Boolean).join(' · ')}</span>
            </div>
            {q.notes && open !== q.id && <p class="small muted pre">{q.notes}</p>}
            {open === q.id && <QuoteEdit q={q} />}
            <div class="row-actions"><button class="small" onClick={() => accept(q)}>{q.accepted ? 'Un-accept' : 'Accept'}</button></div>
          </li>
        );
      })}</ul>
      {archived > 0 && <button class="small" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Hide' : 'Show'} {archived} archived</button>}
      {adding ? <NewQuote p={p} done={() => setAdding(false)} /> : <button class="small" onClick={() => setAdding(true)}>＋ Add quote</button>}
    </div>
  );
}

function QuoteEdit({ q }: { q: Quote }) {
  const u = (patch: Partial<Quote>) => save('quotes', { id: q.id, ...patch });
  const projects = rows('home_projects').filter((x) => x.status !== 'done' || q.project_ids.includes(x.id)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div class="item-edit form">
      <div class="grid2">
        <Field label="Amount" kind="number" value={q.amount} onSave={(v) => u({ amount: num(v) })} />
        <Field label="Date" kind="date" value={q.quoted_on} onSave={(v) => u({ quoted_on: v || null })} />
        <Select label="Kind" value={q.kind} options={[['', '—'], ['repair', 'Repair'], ['replace', 'Replace'], ['remove', 'Remove'], ['install', 'Install']]} onSave={(v) => u({ kind: v || null })} />
      </div>
      <label>Notes<textarea rows={3} value={q.notes ?? ''} onChange={(e) => u({ notes: e.currentTarget.value || null })} /></label>
      <label>Covers projects
        <select multiple size={Math.min(6, projects.length)} onChange={(e) => u({ project_ids: [...e.currentTarget.selectedOptions].map((o) => o.value) })}>
          {projects.map((x) => <option value={x.id} selected={q.project_ids.includes(x.id)}>{x.name}</option>)}
        </select>
      </label>
      <h3 class="small muted">Quote documents</h3>
      <Files table="quotes" id={q.id} role="quote" />
      <div class="row-actions">
        <label class="check"><input type="checkbox" checked={q.archived} onChange={() => u({ archived: !q.archived })} /> Archived</label>
        <button class="danger small" onClick={() => confirm('Delete this quote?') && remove('quotes', q.id)}>Delete</button>
      </div>
    </div>
  );
}

function NewQuote({ p, done }: { p: HomeProject; done: () => void }) {
  const [all, setAll] = useState(false);
  const [vendorId, setVendorId] = useState('');
  const [amount, setAmount] = useState('');
  const [newName, setNewName] = useState('');
  const vendors = (all ? rows('vendors').filter((v) => !v.archived) : vendorsIn(QUOTE_DOMAINS)).sort((a, b) => a.name.localeCompare(b.name));
  async function add() {
    let vid = vendorId || null;
    if (!vid && newName.trim()) {
      const v = await save('vendors', { name: newName.trim(), category_ids: [], archived: false });
      vid = v.id;
    }
    await save('quotes', { vendor_id: vid, project_ids: [p.id], amount: num(amount), quoted_on: new Date().toISOString().slice(0, 10), accepted: false, archived: false });
    done();
  }
  return (
    <div class="form new-quote">
      <label>Vendor
        <select value={vendorId} onChange={(e) => setVendorId(e.currentTarget.value)}>
          <option value="">New vendor…</option>
          {vendors.map((v) => <option value={v.id}>{v.name}</option>)}
        </select>
      </label>
      <label class="check small"><input type="checkbox" checked={all} onChange={() => setAll(!all)} /> Show all vendors, not just home services</label>
      {!vendorId && <Field label="New vendor name" value={newName} onSave={setNewName} />}
      <Field label="Amount" kind="number" value={amount} onSave={setAmount} />
      <div class="row-actions"><button class="primary small" onClick={add} disabled={!vendorId && !newName.trim()}>Add quote</button><button class="small" onClick={done}>Cancel</button></div>
    </div>
  );
}
