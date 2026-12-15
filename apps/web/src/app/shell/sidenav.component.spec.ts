import { Component, type Provider, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Router, type Routes, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService } from '../auth/auth.service';
import { AppComponent } from '../app.component';
import { NAV_ITEMS, isUnderRoute, visibleNavItems } from './nav-items';
import { SidenavComponent } from './sidenav.component';
import { SIDENAV_COLLAPSED_KEY, SidenavStateService } from './sidenav-state.service';

/** Just what the shell reads from AuthService: the user, their plan and their permissions. */
function fakeAuth(permissions: string[] | null) {
  const currentUser = signal<{
    fullName: string;
    roleName: string;
    clinic: { id: string; name: string };
    permissions: string[];
    plan: { tier: string };
    pendingLegal: [];
  } | null>(
    permissions
      ? {
          fullName: 'Ana Ruiz',
          roleName: 'Médica',
          clinic: { id: 'c1', name: 'Clínica Lotus' },
          permissions,
          plan: { tier: 'PREMIUM' },
          pendingLegal: [],
        }
      : null
  );
  return {
    currentUser,
    plan: computed(() => currentUser()?.plan ?? null),
    hasPermission: (module: string, action: string) =>
      currentUser()?.permissions.includes(`${module}:${action}`) ?? false,
    logout: async () => undefined,
    setPendingLegal: () => undefined,
  };
}

@Component({ standalone: true, template: '' })
class BlankPage {}

/** Every route the specs visit, each an empty page. */
const ROUTES: Routes = ['', 'pacientes', 'admin/users'].map((path) => ({ path, component: BlankPage }));

function configure(permissions: string[] | null, extraProviders: Provider[] = []) {
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { es: {} },
        translocoConfig: { availableLangs: ['es'], defaultLang: 'es' },
      }),
    ],
    providers: [
      provideRouter(ROUTES),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideNoopAnimations(),
      { provide: AuthService, useValue: fakeAuth(permissions) },
      ...extraProviders,
    ],
  });
}

/** The labels are the i18n keys here: the testing loader has no translations. */
function navLabels(root: HTMLElement): string[] {
  return Array.from(root.querySelectorAll('nav .row .label')).map((el) => el.textContent?.trim() ?? '');
}

describe('visibleNavItems', () => {
  it('keeps unrestricted items and drops a group with no permitted child', () => {
    const ids = visibleNavItems(NAV_ITEMS, () => false).map((item) => item.id);
    expect(ids).toEqual(['today', 'patients']);
  });

  it('prunes a group down to the children the user may see', () => {
    const admin = visibleNavItems(NAV_ITEMS, (p) => p === 'treatments:view').find((i) => i.id === 'admin');
    expect(admin?.children?.map((c) => c.id)).toEqual(['treatments']);
  });

  it('offers one entry for users and roles, with no separate roles screen', () => {
    const admin = visibleNavItems(NAV_ITEMS, (p) => p === 'rbac-admin:view').find((i) => i.id === 'admin');
    expect(admin?.children?.map((c) => c.route)).toEqual(['/admin/users']);
    const all = NAV_ITEMS.flatMap((item) => [item, ...(item.children ?? [])]);
    expect(all.some((item) => item.route === '/admin/roles')).toBe(false);
  });

  it('gives every item an icon', () => {
    const all = NAV_ITEMS.flatMap((item) => [item, ...(item.children ?? [])]);
    expect(all.every((item) => item.icon.length > 0)).toBe(true);
  });
});

describe('isUnderRoute', () => {
  it('matches the root only exactly and other routes by segment', () => {
    expect(isUnderRoute('/', '/')).toBe(true);
    expect(isUnderRoute('/pacientes', '/')).toBe(false);
    expect(isUnderRoute('/admin/users?page=2', '/admin/users')).toBe(true);
    expect(isUnderRoute('/admin/usersx', '/admin/users')).toBe(false);
  });
});

describe('SidenavComponent', () => {
  beforeEach(() => localStorage.clear());

  it('shows only the items the user is permitted to see', () => {
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    const labels = navLabels(fixture.nativeElement);
    expect(labels).toEqual(['shell.nav.today', 'shell.nav.patients']);
  });

  it('adds the calendar and the admin section with just the permitted subitems', () => {
    configure(['appointments:view', 'treatments:view']);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(navLabels(el)).toEqual([
      'shell.nav.today',
      'shell.nav.patients',
      'shell.nav.calendar',
      'shell.nav.admin',
      'shell.nav.treatmentCatalog',
    ]);
    const group = el.querySelector<HTMLButtonElement>('nav button[aria-controls="nav-group-admin"]');
    expect(group?.getAttribute('aria-expanded')).toBe('false');
    group?.click();
    fixture.detectChanges();
    expect(group?.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('#nav-group-admin')?.hasAttribute('hidden')).toBe(false);
  });

  it('labels the navigation landmark', () => {
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('nav').getAttribute('aria-label')).toBe('shell.menu');
  });

  it('collapses to icons on toggle, labels the links, and remembers the choice', () => {
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const toggle = el.querySelector<HTMLButtonElement>('.head .toggle');
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');

    toggle?.click();
    fixture.detectChanges();

    expect(el.classList.contains('collapsed')).toBe(true);
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(toggle?.getAttribute('aria-label')).toBe('shell.expandMenu');
    expect(el.querySelector('nav a.row')?.getAttribute('aria-label')).toBe('shell.nav.today');
    expect(localStorage.getItem(SIDENAV_COLLAPSED_KEY)).toBe('true');

    toggle?.click();
    fixture.detectChanges();
    expect(el.classList.contains('collapsed')).toBe(false);
    expect(localStorage.getItem(SIDENAV_COLLAPSED_KEY)).toBe('false');
  });

  it('opens a collapsed admin section as a floating menu', () => {
    localStorage.setItem(SIDENAV_COLLAPSED_KEY, 'true');
    configure(['rbac-admin:view']);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.classList.contains('collapsed')).toBe(true);
    const trigger = el.querySelector<HTMLButtonElement>('nav button[aria-haspopup="menu"]');
    expect(trigger?.getAttribute('aria-label')).toBe('shell.nav.admin');
    trigger?.click();
    fixture.detectChanges();
    const items = Array.from(document.querySelectorAll('.mat-mdc-menu-panel a[mat-menu-item]'));
    expect(items.map((a) => a.getAttribute('href'))).toEqual(['/admin/users']);
  });

  it('never collapses as a drawer', () => {
    localStorage.setItem(SIDENAV_COLLAPSED_KEY, 'true');
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.componentRef.setInput('variant', 'drawer');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.classList.contains('collapsed')).toBe(false);
    expect(el.querySelector('.toggle')).toBeNull();
    expect(el.querySelector('.head button')?.getAttribute('aria-label')).toBe('shell.closeMenu');
  });

  it('shows who is signed in and the clinic, and takes the identity to the profile', () => {
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.brand .clinic')?.textContent?.trim()).toBe('Clínica Lotus');
    const profile = el.querySelector('.account a.profile');
    expect(profile?.getAttribute('href')).toBe('/perfil');
    expect(profile?.querySelector('.name')?.textContent?.trim()).toBe('Ana Ruiz');
    expect(profile?.querySelector('.role')?.textContent?.trim()).toBe('Médica');
  });

  it('names every icon-only control, expanded or collapsed', () => {
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const names = () => Array.from(el.querySelectorAll('.tool')).map((b) => b.getAttribute('aria-label'));
    const expected = ['shell.collapseMenu', 'shell.language', 'shell.toggleTheme', 'shell.logout'];
    expect(names()).toEqual(expected);
    expect(el.querySelector('.prefs')?.getAttribute('aria-label')).toBe('shell.preferences');

    el.querySelector<HTMLButtonElement>('.toggle')?.click();
    fixture.detectChanges();
    expect(names()).toEqual(['shell.expandMenu', ...expected.slice(1)]);
    expect(el.querySelector('.account a.profile')?.getAttribute('aria-label')).toBe('shell.profile');
    expect(el.querySelector('a.brand')?.getAttribute('aria-label')).toBe('shell.title');
  });

  it('asks to sign out from the foot', () => {
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    const out = vi.fn();
    fixture.componentInstance.logout.subscribe(out);
    fixture.nativeElement.querySelector('.account .logout')?.click();
    expect(out).toHaveBeenCalledTimes(1);
  });

  it('marks the current page with aria-current', async () => {
    configure([]);
    await TestBed.inject(Router).navigateByUrl('/pacientes');
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const current = Array.from(fixture.nativeElement.querySelectorAll('nav [aria-current="page"]')) as HTMLElement[];
    expect(current.map((a) => a.getAttribute('href'))).toEqual(['/pacientes']);
  });

  // M1: a tap on the page already shown must close the drawer too.
  it('asks to close the drawer when any link is tapped, the current page included', async () => {
    configure([]);
    await TestBed.inject(Router).navigateByUrl('/pacientes');
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.componentRef.setInput('variant', 'drawer');
    fixture.detectChanges();
    const closed = vi.fn();
    fixture.componentInstance.closeDrawer.subscribe(closed);
    const el: HTMLElement = fixture.nativeElement;

    el.querySelector<HTMLAnchorElement>('nav a.row[href="/pacientes"]')?.click();
    expect(closed).toHaveBeenCalledTimes(1);
    el.querySelector<HTMLAnchorElement>('a.brand')?.click();
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('does not ask to close anything as a rail', () => {
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    const closed = vi.fn();
    fixture.componentInstance.closeDrawer.subscribe(closed);
    fixture.nativeElement.querySelector('nav a.row')?.click();
    expect(closed).not.toHaveBeenCalled();
  });

  // B1
  it('takes the logo to the patients list', () => {
    configure([]);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a.brand').getAttribute('href')).toBe('/pacientes');
  });

  // M2: the rose dot must not vanish when the section holding the current page is folded.
  it('marks a folded admin section that holds the current page', async () => {
    configure(['rbac-admin:view']);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/admin/users');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const group = el.querySelector<HTMLButtonElement>('nav button[aria-controls="nav-group-admin"]');
    const child = el.querySelector('#nav-group-admin a.row[href="/admin/users"]');
    if (!group || !child) throw new Error('admin group or its child row was not rendered');

    // Unfolded: the dot is on the child, not repeated on the group.
    expect(group.getAttribute('aria-expanded')).toBe('true');
    expect(child.classList.contains('active')).toBe(true);
    expect(group.classList.contains('group-marked')).toBe(false);

    group.click();
    fixture.detectChanges();
    expect(group.getAttribute('aria-expanded')).toBe('false');
    expect(group.classList.contains('group-active')).toBe(true);
    expect(group.classList.contains('group-marked')).toBe(true);

    group.click();
    fixture.detectChanges();
    expect(group.classList.contains('group-marked')).toBe(false);
  });

  it('does not mark a folded admin section away from its pages', async () => {
    configure(['rbac-admin:view']);
    const fixture = TestBed.createComponent(SidenavComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/pacientes');
    fixture.detectChanges();
    const group = fixture.nativeElement.querySelector('nav button[aria-controls="nav-group-admin"]');
    expect(group.getAttribute('aria-expanded')).toBe('false');
    expect(group.classList.contains('group-marked')).toBe(false);
  });
});

describe('SidenavStateService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps working when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    TestBed.configureTestingModule({});
    const state = TestBed.inject(SidenavStateService);
    expect(state.collapsed()).toBe(false);
    expect(() => state.toggle()).not.toThrow();
    expect(state.collapsed()).toBe(true);
  });
});

describe('AppComponent shell', () => {
  beforeEach(() => localStorage.clear());

  it('shows no sidebar without a signed-in user', () => {
    configure(null);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-sidenav')).toBeNull();
    expect(el.querySelector('.menu-trigger')).toBeNull();
    expect(el.querySelector('main.page-content router-outlet')).not.toBeNull();
  });

  it('shows the sidebar once a user is signed in', () => {
    configure([]);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidenav')).not.toBeNull();
  });

  // M1: the router skips a navigation to the current URL; the drawer must close anyway.
  it('closes the handset drawer when the current page is chosen again', async () => {
    configure([], [{ provide: BreakpointObserver, useValue: { observe: () => of({ matches: true, breakpoints: {} }) } }]);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/pacientes');
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('.menu-trigger') as HTMLButtonElement;

    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    await router.navigateByUrl('/pacientes');
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
