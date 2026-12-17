import { useEffect, useState } from 'preact/hooks';
import { cachedUrl, imageUrl } from './store';

export function Img({ path, alt = '', class: cls, ratio }: { path: string | null | undefined; alt?: string; class?: string; ratio?: number }) {
  const [src, setSrc] = useState(path ? cachedUrl(path) : undefined);
  useEffect(() => {
    if (!path) return;
    let live = true;
    imageUrl(path).then((u) => { if (live && u) setSrc(u); });
    return () => { live = false; };
  }, [path]);
  return src
    ? <img class={cls} src={src} alt={alt} loading="lazy" decoding="async" />
    : <div class={(cls ?? '') + ' img-ph'} style={ratio ? { aspectRatio: String(ratio) } : undefined} />;
}
