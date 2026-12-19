import { rows, state } from './store';
import type { HomeProject, ProjectStatus, Quote, Vendor } from './homeTypes';

/** What kind of provider a vendor is. Each workflow asks only for the domains it cares about. */
export const DOMAINS: { key: string; name: string }[] = [
  { key: 'home', name: 'Home services' },
  { key: 'insurance', name: 'Insurance' },
  { key: 'finance', name: 'Finance & tax' },
  { key: 'utilities', name: 'Utilities' },
  { key: 'auto', name: 'Auto' },
  { key: 'health', name: 'Health' },
  { key: 'other', name: 'Other' },
];
export const domainName = (k: string) => DOMAINS.find((d) => d.key === k)?.name ?? k;

export const STATUSES: { key: ProjectStatus; name: string }[] = [
  { key: 'in_progress', name: 'In progress' },
  { key: 'next', name: 'Up next' },
  { key: 'planned', name: 'Planned' },
  { key: 'idea', name: 'Idea' },
  { key: 'done', name: 'Done' },
  { key: 'cancelled', name: 'Cancelled' },
];
export const statusName = (k: string) => STATUSES.find((s) => s.key === k)?.name ?? k;
export const PRIORITIES = ['', 'Highest', 'High', 'Normal', 'Low', 'Lowest'];

const fmt0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const fmt2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (n: number | null | undefined) => (n == null ? '' : Number.isInteger(+n) ? fmt0.format(+n) : fmt2.format(+n));
export const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/[$,\s]/g, '')));

export function vendorDomains(v: Vendor) {
  return new Set(v.category_ids.map((id) => state.t.vendor_categories.get(id)?.domain).filter(Boolean) as string[]);
}
/** Vendors for a workflow. A vendor with no category yet shows everywhere, so nothing goes missing. */
export function vendorsIn(domains: string[]) {
  return rows('vendors').filter((v) => {
    if (v.archived) return false;
    const d = vendorDomains(v);
    return d.size === 0 || domains.some((x) => d.has(x));
  });
}
export const categoryNames = (v: Vendor) => v.category_ids.map((id) => state.t.vendor_categories.get(id)?.name).filter(Boolean) as string[];

export const quotesFor = (projectId: string): Quote[] => rows('quotes').filter((q) => q.project_ids.includes(projectId));
export const projectsFor = (homeId: string) => rows('home_projects').filter((p) => p.home_id === homeId);

/** Best guess of what an open project will cost: its budget, or else its lowest live quote. */
export function estimate(p: HomeProject) {
  if (p.budget != null) return +p.budget;
  const qs = quotesFor(p.id).filter((q) => !q.archived && q.amount != null && q.project_ids.length === 1).map((q) => +q.amount!);
  return qs.length ? Math.min(...qs) : null;
}
export const spent = (list: HomeProject[]) => list.reduce((s, p) => s + (p.final_cost != null ? +p.final_cost : 0), 0);
export const yearOf = (p: HomeProject) => (p.completed_on ?? (p.status === 'done' ? p.updated_at : '')).slice(0, 4);

export const tel = (s: string) => 'tel:' + s.replace(/[^\d+]/g, '');
export const href = (u: string) => (/^https?:\/\//.test(u) ? u : 'https://' + u);
