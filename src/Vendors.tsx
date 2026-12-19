import { useMemo, useState } from 'preact/hooks';
import { remove, rows, save, state, useStore } from './store';
import { fold, go } from './util';
import { Card } from './Card';
import { Files } from './Files';
import { Field, Notes } from './Fields';
import { DOMAINS, categoryNames, domainName, href, money, num, tel, vendorDomains } from './homeUtil';
import type { Vendor } from './homeTypes';

let saved = { q: '', domain: '', cat: '' };

/** The master directory of every service provider we deal with. */
export function Vendors() {
  const s = useStore();
  const [q, setQ] = useState(saved.q); const [domain, setDomain] = useState(saved.domain); const [cat, setCat] = useState(saved.cat);
  saved = { q, domain, cat };
  const all = useMemo(() => rows('vendors').sort((a, b) => a.name.localeCompare(b.name)), [s.rev.vendors]);
  const cats = rows('vendor_categories').filter((c) => !domain || c.domain === domain).sort((a, b) => a.position - b.position);
  const used = new Set(all.flatMap((v) => v.category_ids));
  const terms = fold(q).split(/\s+/).filter(Boolean);
  const list = all.filter((v) => {
    if (v.archived && !q) return false;
    if (domain === '_none') { if (v.category_ids.length) return false; }
    else if (domain && !vendorDomains(v).has(domain)) return false;
    if (cat && !v.category_ids.includes(cat)) return false;
    if (!terms.length) return true;
    const contacts = rows('vendor_contacts').filter((c) => c.vendor_id === v.id).map((c) => c.name);
    const hay = fold([v.name, v.phone, v.email, v.referred_by, v.notes, ...categoryNames(v), ...contacts].join(' '));
    return terms.every((t) => hay.includes(t));
  });
  async function add() {
    const name = prompt('Vendor or company name?'); if (!name) return;
    const c = cat ? [cat] : [];
    const v = await save('vendors', { name, category_ids: c, archived: false }); go(`vendors/${v.id}`);
  }
  const uncategorized = all.filter((v) => !v.category_ids.length).length;
  return (
    <main>
      <header class="bar">
        <input class="search" type="search" placeholder={`Search ${all.length} vendors`} value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <button class="icon" title="New vendor" onClick={add}>＋</button>
      </header>
      <div class="chips">
        <button class={!domain ? 'chip on' : 'chip'} onClick={() => { setDomain(''); setCat(''); }}>All</button>
        {DOMAINS.filter((d) => all.some((v) => vendorDomains(v).has(d.key))).map((d) => <button class={domain === d.key ? 'chip on' : 'chip'} onClick={() => { setDomain(domain === d.key ? '' : d.key); setCat(''); }}>{d.name}</button>)}
        {uncategorized > 0 && <button class={domain === '_none' ? 'chip on' : 'chip'} onClick={() => { setDomain(domain === '_none' ? '' : '_none'); setCat(''); }}>No type ({uncategorized})</button>}
      </div>
      {domain && domain !== '_none' && <div class="chips">{cats.filter((c) => used.has(c.id)).map((c) => <button class={cat === c.id ? 'chip on' : 'chip tag'} onClick={() => setCat(cat === c.id ? '' : c.id)}>{c.name}</button>)}</div>}
      <ul class="list">
        {list.map((v) => {
          const primary = rows('vendor_contacts').find((c) => c.vendor_id === v.id && c.is_primary);
          return (
            <li><a class="row" href={`#/vendors/${v.id}`}>
              <div class="row-text grow">
                <div class="row-name">{v.name}{primary ? <span class="muted"> · {primary.name}</span> : ''}</div>
                <div class="row-meta">{categoryNames(v).join(', ') || 'No type yet'}{v.archived ? ' · archived' : ''}</div>
              </div>
              {v.phone && <a class="icon small-icon" href={tel(v.phone)} onClick={(e) => e.stopPropagation()} title={`Call ${v.phone}`}>📞</a>}
            </a></li>
          );
        })}
        {!list.length && <li class="muted pad">{all.length ? 'No matches.' : 'No vendors yet.'}</li>}
      </ul>
    </main>
  );
}

export function VendorView({ id }: { id: string }) {
  const s = useStore();
  const v = s.t.vendors.get(id);
  const [editing, setEditing] = useState(false);
  const [editCats, setEditCats] = useState(false);
  if (!v) return <main class="pad"><a href="#/vendors">← Vendors</a><p class="muted">{s.syncing ? 'Loading…' : 'Vendor not found.'}</p></main>;
  const upd = (patch: Partial<Vendor>) => save('vendors', { id, ...patch });
  const contacts = rows('vendor_contacts').filter((c) => c.vendor_id === id).sort((a, b) => +b.is_primary - +a.is_primary);
  const jobs = rows('home_projects').filter((p) => p.vendor_id === id).sort((a, b) => (b.completed_on ?? '').localeCompare(a.completed_on ?? ''));
  const quotes = rows('quotes').filter((q) => q.vendor_id === id).sort((a, b) => (b.quoted_on ?? '').localeCompare(a.quoted_on ?? ''));
  const paid = jobs.reduce((t, p) => t + +(p.final_cost ?? 0), 0);
  const allCats = rows('vendor_categories').sort((a, b) => a.position - b.position);
  const toggleCat = (cid: string) => upd({ category_ids: v.category_ids.includes(cid) ? v.category_ids.filter((x) => x !== cid) : [...v.category_ids, cid] });
  async function addCategory(domain: string) {
    const name = prompt(`New ${domainName(domain).toLowerCase()} type?`); if (!name) return;
    const c = await save('vendor_categories', { name, domain, position: allCats.length });
    toggleCat(c.id);
  }
  return (
    <main>
      <header class="bar"><a class="icon" href="#/vendors">←</a><span class="grow title">Vendors</span><button onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button></header>
      <div class="pad">
        <h1>{v.name}</h1>
        <div class="chips static">
          {categoryNames(v).map((n) => <span class="chip">{n}</span>)}
          <button class="chip tag" onClick={() => setEditCats(!editCats)}>{editCats ? 'Done' : v.category_ids.length ? 'Change type' : '＋ Set type'}</button>
        </div>
        {editCats && (
          <div class="cat-picker">
            <p class="small muted">The type decides where this vendor shows up. Only home-services vendors are offered when quoting a home project.</p>
            {DOMAINS.map((d) => (
              <div><h3 class="small">{d.name}</h3><div class="chips static">
                {allCats.filter((c) => c.domain === d.key).map((c) => <button class={v.category_ids.includes(c.id) ? 'chip on' : 'chip tag'} onClick={() => toggleCat(c.id)}>{c.name}</button>)}
                <button class="chip tag" onClick={() => addCategory(d.key)}>＋ new</button>
              </div></div>
            ))}
          </div>
        )}
        {editing ? (
          <div class="form">
            <Field label="Name" value={v.name} onSave={(x) => x && upd({ name: x })} />
            <div class="grid2">
              <Field label="Phone" kind="tel" value={v.phone} onSave={(x) => upd({ phone: x || null })} />
              <Field label="Email" kind="email" value={v.email} onSave={(x) => upd({ email: x || null })} />
              <Field label="Website" value={v.website} onSave={(x) => upd({ website: x || null })} />
              <Field label="Referred by" value={v.referred_by} onSave={(x) => upd({ referred_by: x || null })} />
              <Field label="Rate" kind="number" value={v.rate} onSave={(x) => upd({ rate: num(x) })} />
              <Field label="Rate per" value={v.rate_unit} placeholder="hour, visit…" onSave={(x) => upd({ rate_unit: x || null })} />
            </div>
            <label>Address<textarea rows={2} value={v.address ?? ''} onChange={(e) => upd({ address: e.currentTarget.value || null })} /></label>
            <label>Account / policy numbers<textarea rows={2} value={v.account_info ?? ''} onChange={(e) => upd({ account_info: e.currentTarget.value || null })} /></label>
            <div class="row-actions">
              <label class="check"><input type="checkbox" checked={!!v.insured} onChange={() => upd({ insured: !v.insured })} /> Insured / licensed</label>
              <label class="check"><input type="checkbox" checked={v.archived} onChange={() => upd({ archived: !v.archived })} /> Archived</label>
            </div>
          </div>
        ) : (
          <div>
            <ul class="contact">
              {v.phone && <li><a href={tel(v.phone)}>📞 {v.phone}</a></li>}
              {v.email && <li><a href={`mailto:${v.email}`}>✉️ {v.email}</a></li>}
              {v.website && <li><a href={href(v.website)} target="_blank" rel="noopener">🌐 {v.website.replace(/^https?:\/\//, '')}</a></li>}
              {v.address && <li class="pre">📍 {v.address}</li>}
            </ul>
            <dl class="facts">
              {v.rate != null && <><dt>Rate</dt><dd>{money(v.rate)}{v.rate_unit ? ` / ${v.rate_unit}` : ''}</dd></>}
              {v.insured && <><dt>Insured / licensed</dt><dd>Yes</dd></>}
              {v.referred_by && <><dt>Referred by</dt><dd>{v.referred_by}</dd></>}
              {v.account_info && <><dt>Account</dt><dd class="pre">{v.account_info}</dd></>}
            </dl>
          </div>
        )}
        <Card title="People" extra={contacts.length ? String(contacts.length) : undefined}>
          <ul class="items">{contacts.map((c) => (
            <li>
              {editing ? (
                <div class="form">
                  <div class="grid2">
                    <Field label="Name" value={c.name} onSave={(x) => x && save('vendor_contacts', { id: c.id, name: x })} />
                    <Field label="Role" value={c.role} onSave={(x) => save('vendor_contacts', { id: c.id, role: x || null })} />
                    <Field label="Phone" kind="tel" value={c.phone} onSave={(x) => save('vendor_contacts', { id: c.id, phone: x || null })} />
                    <Field label="Email" kind="email" value={c.email} onSave={(x) => save('vendor_contacts', { id: c.id, email: x || null })} />
                  </div>
                  <button class="danger small" onClick={() => confirm(`Remove ${c.name}?`) && remove('vendor_contacts', c.id)}>Remove</button>
                </div>
              ) : (
                <div class="item-head"><strong>{c.name}</strong><span class="row-meta">{c.role}</span>
                  {c.phone && c.phone !== v.phone && <a href={tel(c.phone)}>{c.phone}</a>}{c.email && c.email !== v.email && <a href={`mailto:${c.email}`}>{c.email}</a>}</div>
              )}
            </li>
          ))}</ul>
          <button class="small" onClick={() => { const n = prompt('Name?'); if (n) save('vendor_contacts', { vendor_id: id, name: n, is_primary: !contacts.length }); }}>＋ Add person</button>
        </Card>
        {(jobs.length > 0 || quotes.length > 0) && (
          <Card title="Work with us" extra={paid ? `${money(paid)} paid` : undefined}>
            {jobs.length > 0 && <><h3 class="small muted">Hired for</h3><ul class="list flush">{jobs.map((p) => (
              <li><a class="row" href={`#/projects/${p.id}`}><div class="row-text grow"><div class="row-name">{p.name}</div>
                <div class="row-meta">{[p.home_id ? state.t.homes.get(p.home_id)?.name : '', p.completed_on].filter(Boolean).join(' · ')}</div></div>
                <div class="amount">{money(p.final_cost)}</div></a></li>
            ))}</ul></>}
            {quotes.length > 0 && <><h3 class="small muted">Quotes</h3><ul class="list flush">{quotes.map((q) => {
              const names = q.project_ids.map((x) => state.t.home_projects.get(x)?.name).filter(Boolean).join(', ');
              const first = q.project_ids[0];
              return <li><a class="row" href={first ? `#/projects/${first}` : '#/vendors/' + id}><div class="row-text grow"><div class="row-name">{names || 'Quote'}</div>
                <div class="row-meta">{[q.quoted_on, q.kind, q.accepted ? 'accepted' : '', q.archived ? 'archived' : ''].filter(Boolean).join(' · ')}</div></div>
                <div class="amount">{money(q.amount)}</div></a></li>;
            })}</ul></>}
          </Card>
        )}
        <Card title="Notes"><Notes value={v.notes} onSave={(x) => upd({ notes: x })} /></Card>
        <Card title="Files"><Files table="vendors" id={id} /></Card>
        <p><button class="danger small" onClick={() => { if (confirm(`Delete ${v.name}? Archiving keeps their history instead.`)) { remove('vendors', id); go('vendors'); } }}>Delete vendor</button></p>
      </div>
    </main>
  );
}
