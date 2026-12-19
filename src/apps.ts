/** The sub apps. Each also has its own entry page (recipes.html, …) so it can get its own Home Screen icon. */
export interface SubApp { key: string; name: string; blurb: string; route: string; routes: string[]; table?: string }
export const APPS: SubApp[] = [
  { key: 'recipes', name: 'Recipes', blurb: 'Our cookbook', route: '#/', routes: ['', 'r', 'new'], table: 'recipes' },
  { key: 'events', name: 'Events', blurb: 'Menus and who brings what', route: '#/events', routes: ['events'], table: 'events' },
  { key: 'homes', name: 'Homes', blurb: 'Home projects', route: '#/homes', routes: ['homes', 'projects'], table: 'homes' },
  { key: 'vendors', name: 'Vendors', blurb: 'Contractors, insurers and other contacts', route: '#/vendors', routes: ['vendors'], table: 'vendors' },
];

/** Which entry page this is: undefined for the full app (index.html), or a sub app key. */
export const FOCUS: string | undefined = document.documentElement.dataset.app || undefined;
export const focusApp = APPS.find((x) => x.key === FOCUS);

/** The sub app that owns a route's first segment. */
export const appFor = (seg: string | undefined) => APPS.find((x) => x.routes.includes(seg ?? ''));

export const icon = (key: string, size: 192 | 512 = 192) => `./icons/icon-${key}-${size}.png`;
