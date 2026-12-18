import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';

/** A section card whose body slides open and closed. Open/closed is remembered per section title. */
export function Card({ title, children, extra }: { title: string; children: ComponentChildren; extra?: ComponentChildren }) {
  const key = 'card:' + title;
  const [open, setOpen] = useState(() => localStorage.getItem(key) !== '0');
  const toggle = () => { setOpen(!open); localStorage.setItem(key, open ? '0' : '1'); };
  return (
    <section class={open ? 'card open' : 'card'}>
      <button type="button" class="card-head" aria-expanded={open} onClick={toggle}>
        <span class="card-title">{title}</span>
        {extra && <span class="card-extra">{extra}</span>}
        <span class="chev" aria-hidden="true" />
      </button>
      <div class="card-body"><div class="card-inner">{children}</div></div>
    </section>
  );
}
