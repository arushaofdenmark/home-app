import { useState } from 'preact/hooks';
import { state, useStore } from './store';
import { APPS, icon } from './apps';

/** The launcher: one tile per sub app. */
export function Home() {
  const s = useStore();
  const count = (table?: string) => (table && (state.t as any)[table]?.size) || 0;
  return (
    <main class="pad home">
      <header class="home-head"><h1>Home</h1><p class="muted small">{s.user?.email}</p></header>
      <ul class="tiles">
        {APPS.map((x) => {
          const n = count(x.table);
          return (
            <li><a class="tile" href={x.route}>
              <img src={icon(x.key)} alt="" width={56} height={56} />
              <span class="tile-name">{x.name}</span>
              <span class="tile-meta">{n ? `${n} ${x.name.toLowerCase()}` : x.blurb}</span>
            </a></li>
          );
        })}
      </ul>
      <p class="muted small center"><a href="#/settings">Add one of these to your Home Screen on its own</a></p>
    </main>
  );
}

/** Links to each sub app's own entry page, for adding it to the iPhone Home Screen as a separate icon. */
export function IconLinks() {
  const [copied, setCopied] = useState('');
  const url = (page: string) => new URL(page, location.href).href.replace(/#.*$/, '');
  async function copy(page: string) {
    try { await navigator.clipboard.writeText(url(page)); setCopied(page); setTimeout(() => setCopied(''), 2000); }
    catch { prompt('Copy this link:', url(page)); }
  }
  const pages = [{ key: 'launcher', name: 'Home (all apps)', page: 'index.html' }, ...APPS.map((x) => ({ key: x.key, name: x.name, page: `${x.key}.html` }))];
  return (
    <>
      <h2>Home Screen icons</h2>
      <p class="small">Each app can have its own icon that opens straight into it. Copy a link, open it in Safari, tap Share, then <strong>Add to Home Screen</strong>. Each icon asks you to sign in once.</p>
      <ul class="icon-links">
        {pages.map((p) => (
          <li><img src={icon(p.key)} alt="" width={36} height={36} /><span class="grow">{p.name}</span>
            <button class="small" onClick={() => copy(p.page)}>{copied === p.page ? 'Copied' : 'Copy link'}</button></li>
        ))}
      </ul>
    </>
  );
}
