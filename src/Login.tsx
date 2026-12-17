import { useState } from 'preact/hooks';
import { sb } from './supabase';

export function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: Event) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = mode === 'in'
      ? await sb.auth.signInWithPassword({ email, password: pw })
      : await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin + location.pathname } });
    setBusy(false);
    if (r.error) setMsg(r.error.message);
    else if (mode === 'up' && !r.data.session) setMsg('Account created, but it needs email confirmation before you can sign in.');
  }
  return (
    <main class="login">
      <h1>Home</h1>
      <form onSubmit={submit}>
        <input type="email" required autocomplete="email" placeholder="Email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
        <input type="password" required minLength={8} autocomplete={mode === 'in' ? 'current-password' : 'new-password'} placeholder="Password" value={pw} onInput={(e) => setPw(e.currentTarget.value)} />
        <button class="primary" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
      </form>
      <p class="muted">
        {mode === 'in'
          ? <>First time? <a href="javascript:" onClick={() => setMode('up')}>Create your account</a></>
          : <>Have an account? <a href="javascript:" onClick={() => setMode('in')}>Sign in</a></>}
      </p>
      {msg && <p class="note">{msg}</p>}
    </main>
  );
}
