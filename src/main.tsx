import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { boot, signOut, sync, useStore } from './store';
import { useHash } from './util';
import { Login } from './Login';
import { List } from './List';
import { Detail } from './Detail';
import { Cook } from './Cook';
import { Edit } from './Edit';
import { Events, EventView } from './Events';
import './styles.css';

function App() {
  const s = useStore();
  const [a, b, c] = useHash();
  if (!s.ready) return null;
  if (!s.session) return <Login />;
  let view;
  if (a === 'r' && b && c === 'cook') view = <Cook id={b} />;
  else if (a === 'r' && b && c === 'edit') view = <Edit id={b} />;
  else if (a === 'r' && b) view = <Detail id={b} />;
  else if (a === 'new') view = <Edit />;
  else if (a === 'events' && b) view = <EventView id={b} />;
  else if (a === 'events') view = <Events />;
  else if (a === 'settings') view = <Settings />;
  else view = <List />;
  const tab = a === 'events' ? 'events' : a === 'settings' ? 'settings' : 'recipes';
  return (
    <>
      {view}
      {c !== 'cook' && (
        <nav class="tabs">
          <a class={tab === 'recipes' ? 'on' : ''} href="#/">Recipes</a>
          <a class={tab === 'events' ? 'on' : ''} href="#/events">Events</a>
          <a class={tab === 'settings' ? 'on' : ''} href="#/settings">{s.syncing ? 'Syncing…' : s.error ? 'Offline ⚠' : s.pending ? `${s.pending} to send` : 'Account'}</a>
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
      <p>Signed in as <strong>{s.session?.user.email}</strong></p>
      <p class="muted">Last synced: {s.lastSync ? new Date(s.lastSync).toLocaleString() : 'never'}{s.pending ? ` · ${s.pending} change(s) waiting to send` : ''}</p>
      {s.error && <p class="note">{s.error}</p>}
      <p><button onClick={() => sync()}>Sync now</button></p>
      <p><button class="danger" onClick={() => confirm('Sign out? Recipes will be removed from this device until you sign in again.') && signOut()}>Sign out</button></p>
    </main>
  );
}

registerSW({ immediate: true });
boot();
render(<App />, document.getElementById('app')!);
