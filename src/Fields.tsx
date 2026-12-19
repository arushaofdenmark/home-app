import { useState } from 'preact/hooks';
import { md } from './util';

type Kind = 'text' | 'number' | 'date' | 'url' | 'tel' | 'email';
/** A labelled input that saves when it loses focus or Enter is pressed. */
export function Field({ label, value, kind = 'text', onSave, placeholder }: { label: string; value: string | number | null | undefined; kind?: Kind; onSave: (v: string) => void; placeholder?: string }) {
  return (
    <label>{label}
      <input type={(kind === 'number' ? 'text' : kind) as any} inputMode={kind === 'number' ? 'decimal' : undefined} placeholder={placeholder}
        value={value == null ? '' : String(value)} onChange={(e) => onSave(e.currentTarget.value)} />
    </label>
  );
}
export function Select({ label, value, options, onSave }: { label: string; value: string | null | undefined; options: [string, string][]; onSave: (v: string) => void }) {
  return (
    <label>{label}
      <select value={value ?? ''} onChange={(e) => onSave(e.currentTarget.value)}>{options.map(([k, n]) => <option value={k}>{n}</option>)}</select>
    </label>
  );
}
/** Markdown notes: shown formatted, tap Edit to change. */
export function Notes({ value, onSave, empty = 'No notes yet.' }: { value: string | null; onSave: (v: string | null) => void; empty?: string }) {
  const [edit, setEdit] = useState(false);
  if (edit) return (
    <div>
      <textarea rows={8} value={value ?? ''} onChange={(e) => onSave(e.currentTarget.value.trim() || null)} />
      <p><button class="small" onClick={() => setEdit(false)}>Done</button></p>
    </div>
  );
  return (
    <div>
      {value ? <div class="md" dangerouslySetInnerHTML={{ __html: md(value) }} /> : <p class="muted">{empty}</p>}
      <button class="small" onClick={() => setEdit(true)}>Edit notes</button>
    </div>
  );
}
