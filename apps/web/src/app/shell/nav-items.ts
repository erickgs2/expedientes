/** A permission key as the API grants it, e.g. `appointments:view`. */
export type PermissionKey = `${string}:${string}`;

interface NavItemBase {
  /** Stable id: the `@for` track key and the DOM id of a group's child list. */
  readonly id: string;
  /** Transloco key of the label (also the tooltip and aria-label when the rail is collapsed). */
  readonly labelKey: string;
  /** Material icon ligature. */
  readonly icon: string;
  /** Shown only to users holding this permission. Omit for everyone signed in. */
  readonly permission?: PermissionKey;
}

/** A place: always has a route, never children. */
export interface NavLink extends NavItemBase {
  readonly route: string;
  /** Match the route exactly (the root `/` would otherwise be active everywhere). */
  readonly exact?: boolean;
  readonly children?: never;
}

/** A section: always has links, never a route of its own. */
export interface NavGroup extends NavItemBase {
  readonly children: readonly NavLink[];
  readonly route?: never;
  readonly exact?: never;
}

/**
 * One entry of the side navigation: a link with a `route`, or a group with `children` that is shown
 * only when at least one child is. Every item has somewhere to go. Adding a screen to the navigation
 * is one line in `NAV_ITEMS`.
 */
export type NavItem = NavLink | NavGroup;

export function isNavGroup(item: NavItem): item is NavGroup {
  return item.children !== undefined;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'today', labelKey: 'shell.nav.today', icon: 'today', route: '/', exact: true },
  { id: 'patients', labelKey: 'shell.nav.patients', icon: 'group', route: '/pacientes' },
  { id: 'calendar', labelKey: 'shell.nav.calendar', icon: 'calendar_month', route: '/calendar', permission: 'appointments:view' },
  {
    id: 'admin',
    labelKey: 'shell.nav.admin',
    icon: 'settings',
    children: [
      { id: 'users', labelKey: 'shell.nav.users', icon: 'manage_accounts', route: '/admin/users', permission: 'rbac-admin:view' },
      { id: 'roles', labelKey: 'shell.nav.roles', icon: 'admin_panel_settings', route: '/admin/roles', permission: 'rbac-admin:view' },
      { id: 'treatments', labelKey: 'shell.nav.treatmentCatalog', icon: 'medical_services', route: '/admin/treatments', permission: 'treatments:view' },
      { id: 'clinic', labelKey: 'shell.nav.clinicSettings', icon: 'business', route: '/admin/clinic', permission: 'clinic-settings:view' },
      { id: 'plan', labelKey: 'shell.nav.plan', icon: 'workspace_premium', route: '/admin/plan', permission: 'clinic-settings:view' },
    ],
  },
];

/**
 * The items this user may see: leaves without a permission or with one they hold, and groups that
 * keep at least one visible child (pruned to those children).
 */
export function visibleNavItems(
  items: readonly NavItem[],
  can: (permission: PermissionKey) => boolean
): NavItem[] {
  const allowed = (item: NavItem) => !item.permission || can(item.permission);
  const result: NavItem[] = [];
  for (const item of items) {
    if (!allowed(item)) continue;
    if (isNavGroup(item)) {
      const children = item.children.filter(allowed);
      if (children.length > 0) result.push({ ...item, children });
    } else {
      result.push(item);
    }
  }
  return result;
}

/** Whether a URL (path only, no query or fragment) is inside the given route. */
export function isUnderRoute(url: string, route: string): boolean {
  const path = url.split(/[?#]/)[0];
  return route === '/' ? path === '/' : path === route || path.startsWith(`${route}/`);
}
