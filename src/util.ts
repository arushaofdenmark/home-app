import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { useEffect, useState } from 'preact/hooks';

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function md(src: string | null | undefined) {
  if (!src) return '';
  return DOMPurify.sanitize(marked.parse(src, { async: false, breaks: true }) as string);
}

const mdCache = new Map<string, string>();
/** Markdown for a recipe field, converted once per edit rather than on every render. */
export function mdFor(r: { id: string; updated_at: string } & Record<string, any>, field: string) {
  const k = r.id + field + r.updated_at;
  let h = mdCache.get(k);
  if (h === undefined) { h = md(r[field]); mdCache.set(k, h); }
  return h;
}

export function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => { const f = () => setH(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h.replace(/^#\/?/, '').split('/').filter(Boolean);
}
export const go = (path: string) => { location.hash = '#/' + path; };

/** Split ingredient markdown into checkable lines and section headings. */
export function ingredientLines(src: string | null) {
  return (src ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const item = l.match(/^([-*•]|\d+[.)]|\d+\\\.)\s+(.*)$/);
    if (item) return { kind: 'item' as const, text: item[2] };
    return { kind: 'head' as const, text: l.replace(/^#+\s*/, '').replace(/\*\*/g, '') };
  });
}
