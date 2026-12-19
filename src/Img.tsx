import { useEffect, useState } from 'preact/hooks';
import { cachedUrl, imageUrl } from './store';

/** Shows a cached photo with no wait. If the full photo isn't ready, shows `fallback` (the thumbnail) until it is. */
export function Img({ path, fallback, alt = '', class: cls, ratio }: { path: string | null | undefined; fallback?: string | null; alt?: string; class?: string; ratio?: number }) {
  const [src, setSrc] = useState(() => (path && cachedUrl(path)) || (fallback ? cachedUrl(fallback) : undefined));
  useEffect(() => {
    if (!path) return;
    const hit = cachedUrl(path);
    if (hit) { setSrc(hit); return; }
    let live = true;
    imageUrl(path).then((u) => { if (live && u) setSrc(u); });
    return () => { live = false; };
  }, [path]);
  const style = ratio ? { aspectRatio: String(ratio) } : undefined;
  return src
    ? <img class={cls} src={src} alt={alt} decoding="async" style={style} />
    : <div class={(cls ?? '') + ' img-ph'} style={style} />;
}
