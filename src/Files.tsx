import { useState } from 'preact/hooks';
import { openFile, remove, rows, uploadAttachment, useStore } from './store';
import { Img } from './Img';

/** The photos and files attached to one record, with an Add button. */
export function Files({ table, id, role }: { table: string; id: string; role?: string }) {
  useStore();
  const [busy, setBusy] = useState(false);
  const list = rows('attachments').filter((a) => a.owner_id === id).sort((a, b) => a.position - b.position);
  async function add(e: Event) {
    const files = [...((e.currentTarget as HTMLInputElement).files ?? [])];
    (e.currentTarget as HTMLInputElement).value = '';
    if (!files.length) return;
    setBusy(true);
    try { for (const f of files) await uploadAttachment(table, id, f, role); }
    catch (err: any) { alert('Upload failed: ' + (err?.message ?? err)); }
    finally { setBusy(false); }
  }
  return (
    <div>
      <div class="photo-grid">
        {list.map((a) => (
          <div class="photo-cell">
            <button class="file-tile" onClick={() => openFile(a.storage_path)} title={a.filename ?? ''}>
              {a.thumb_path ? <Img class="thumb-lg" path={a.thumb_path} /> : <div class="thumb-lg file-ph">{(a.filename?.split('.').pop() ?? 'file').toUpperCase()}</div>}
            </button>
            <span class="small muted file-name">{a.role !== 'photo' && a.role !== 'file' ? a.role.toUpperCase() + ' · ' : ''}{a.filename}</span>
            <button class="small danger" onClick={() => confirm('Remove this file?') && remove('attachments', a.id)}>Remove</button>
          </div>
        ))}
      </div>
      <label class="button small">{busy ? 'Uploading…' : '＋ Add photo or file'}<input type="file" multiple hidden onChange={add} disabled={busy} /></label>
    </div>
  );
}
