import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { boot, signOut, sync, useStore } from './store';
import { useHash } from './util';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Login } from './Login';
import { List } from './List';
import { Detail } from './Detail';
import { Cook } from './Cook';
import { Edit } from './Edit';
import { Events, EventView } from './Events';
import { Homes, HomeView } from './Homes';
import { ProjectView } from './Project';
import { Vendors, VendorView } from './Vendors';
import { Home, IconLinks } from './Home';
import { APPS, FOCUS, appFor, focusApp } from './apps';
import './styles.css';

// A sub app's own entry page opens straight into that sub app.
if (focusApp && !location.hash) history.replaceState(null, '', focusApp.route);

function App() {
  const s = useStore();
  const [a, b, c] = useHash();
  const route = [a, b, c].join('/');
  // The full app opens on the launcher (no hash, or #/home); #/ is the recipe list.
  const onHome = !FOCUS && (a === 'home' || location.hash === '' || location.hash === '#');
  const known = ['r', 'new', 'settings', 'home', ...APPS.flatMap((x) => x.routes)];
  const onList = !onHome && (!a || !known.includes(a));
  // The list stays mounted while other pages are open, so going back is instant and keeps its scroll spot.
  const listScroll = useRef(0); const prev = useRef(route); const prevOnList = useRef(onList);
  useLayoutEffect(() => {
    if (prev.current === route) return;
    if (onList) scrollTo(0, listScroll.current); else scrollTo(0, 0);
    prev.current = route; prevOnList.current = onList;
  }, [route]);
  useLayoutEffect(() => {
    const f = () => { if (prevOnList.current) listScroll.current = scrollY; };
    addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f);
  }, []);
  if (!s.ready) return null;
  if (!s.user) return <Login />;
  let view = null;
  if (a === 'r' && b && c === 'cook') view = <Cook id={b} />;
  else if (a === 'r' && b && c === 'edit') view = <Edit id={b} />;
  else if (a === 'r' && b) view = <Detail id={b} />;
  else if (a === 'new') view = <Edit />;
  else if (a === 'events' && b) view = <EventView id={b} />;
  else if (a === 'events') view = <Events />;
  else if (a === 'homes' && b) view = <HomeView id={b} />;
  else if (a === 'homes') view = <Homes />;
  else if (a === 'projects' && b) view = <ProjectView id={b} />;
  else if (a === 'vendors' && b) view = <VendorView id={b} />;
  else if (a === 'vendors') view = <Vendors />;
  else if (a === 'settings') view = <Settings />;
  else if (onHome) view = <Home />;
  // Tabs: the full app shows Home, the sub app you are in, and Account. A sub app's own icon shows just itself and Account.
  const cur = a === 'settings' || onHome ? undefined : appFor(onList ? '' : a);
  const section = focusApp ?? cur;
  return (
    <>
      <div hidden={!onList}><List /></div>
      {view}
      {c !== 'cook' && (
        <nav class="tabs">
          {!FOCUS && <a class={onHome ? 'on' : ''} href="#/home">Home</a>}
          {section && <a class={cur === section ? 'on' : ''} href={section.route}>{section.name}</a>}
          <a class={a === 'settings' ? 'on' : ''} href="#/settings">{s.syncing ? 'Syncing…' : s.error ? 'Offline ⚠' : s.pending ? `${s.pending} to send` : 'Account'}</a>
        </nav>
      )}
    </>
  );
}

function Settings() {
  const s = useStore();
  return (
    <main class="pad">
      <h1>Account</h1>
      <p>Signed in as <strong>{s.user?.email}</strong></p>
      <p class="muted">Last synced: {s.lastSync ? new Date(s.lastSync).toLocaleString() : 'never'}{s.pending ? ` · ${s.pending} change(s) waiting to send` : ''}</p>
      {s.error && <p class="note">{s.error}</p>}
      <p><button onClick={() => sync()}>Sync now</button></p>
      {FOCUS && <p><a href="./index.html#/home">Open all apps →</a></p>}
      <IconLinks />
      <p><button class="danger" onClick={() => confirm('Sign out? Recipes will be removed from this device until you sign in again.') && signOut()}>Sign out</button></p>
    </main>
  );
}

registerSW({ immediate: true });
boot();
render(<App />, document.getElementById('app')!);
