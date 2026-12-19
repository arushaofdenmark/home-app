import { useEffect, useState } from 'preact/hooks';
import { useStore } from './store';
import { ingredientLines, md, mdFor } from './util';
import { Card } from './Card';

export function Cook({ id }: { id: string }) {
  const s = useStore();
  const r = s.t.recipes.get(id);
  const key = 'cook:' + id;
  const [done, setDone] = useState<Record<number, boolean>>(() => JSON.parse(sessionStorage.getItem(key) ?? '{}'));
  const [big, setBig] = useState(true);
  const [awake, setAwake] = useState(false);
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(done)); }, [done]);
  useEffect(() => {
    let lock: any = null; let live = true;
    const get = async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); if (live) setAwake(!!lock); } catch { setAwake(false); } };
    const vis = () => { if (document.visibilityState === 'visible') get(); };
    get(); document.addEventListener('visibilitychange', vis);
    return () => { live = false; document.removeEventListener('visibilitychange', vis); lock?.release?.(); };
  }, []);
  if (!r) return <main class="pad"><a href="#/">← Recipes</a></main>;
  const lines = ingredientLines(r.ingredients_md);
  return (
    <main class={big ? 'cook big' : 'cook'}>
      <header class="bar">
        <a class="icon" href={`#/r/${id}`}>✕</a>
        <span class="grow title">{r.name}</span>
        <button onClick={() => setBig(!big)}>{big ? 'A−' : 'A+'}</button>
        <button onClick={() => setDone({})}>Reset</button>
      </header>
      <div class="pad">
        {awake && <p class="muted small">Screen will stay on while this is open.</p>}
        {lines.length > 0 && <Card title="Ingredients" extra={`${Object.values(done).filter(Boolean).length} of ${lines.filter((l) => l.kind === 'item').length}`}>
          <ul class="ingredients">{lines.map((l, i) => l.kind === 'head'
            ? <li class="sub">{l.text}</li>
            : <li class={done[i] ? 'done' : ''} onClick={() => setDone({ ...done, [i]: !done[i] })}><span class="box">{done[i] ? '✓' : ''}</span><span dangerouslySetInnerHTML={{ __html: md(l.text) }} /></li>)}
          </ul></Card>}
        {r.instructions_md && <Card title="Steps"><div class="md steps" onClick={(e) => {
          const li = (e.target as HTMLElement).closest('li'); li?.classList.toggle('done');
        }} dangerouslySetInnerHTML={{ __html: mdFor(r, 'instructions_md') }} /></Card>}
      </div>
    </main>
  );
}
