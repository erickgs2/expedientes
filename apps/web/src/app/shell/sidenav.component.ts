import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../auth/auth.service';
import { PlanCompareDialogComponent } from '../plan/plan-compare-dialog.component';
import { BrandMarkComponent } from './brand-mark.component';
import { NAV_ITEMS, type NavItem, type NavLink, isUnderRoute, visibleNavItems } from './nav-items';
import { SidenavStateService } from './sidenav-state.service';
import { ThemeService } from './theme.service';

/**
 * The clinic's side navigation, in four bands: the brand (with the clinic's name and the collapse
 * control), the declarative `NAV_ITEMS` filtered by permission (Administration set apart as its own
 * section), the preferences (language, theme) and, at the foot, who is signed in with the way out.
 * As a `rail` (desktop) it can collapse to icons; as a `drawer` (phones and tablets, inside a
 * mat-sidenav) it is always expanded.
 */
@Component({
  selector: 'app-sidenav',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    TranslocoModule,
    BrandMarkComponent,
  ],
  host: {
    '[class.collapsed]': 'collapsed()',
    '[class.drawer]': "variant() === 'drawer'",
  },
  template: `
    <ng-template #row let-icon="icon" let-key="key">
      <mat-icon aria-hidden="true">{{ icon }}</mat-icon>
      <span class="label">{{ key | transloco }}</span>
    </ng-template>

    <ng-template #link let-item>
      <a
        class="row"
        [routerLink]="item.route"
        routerLinkActive="active"
        ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ exact: !!item.exact }"
        [attr.aria-label]="collapsed() ? (item.labelKey | transloco) : null"
        [matTooltip]="item.labelKey | transloco"
        matTooltipPosition="right"
        [matTooltipDisabled]="!collapsed()"
        (click)="navigated()"
      >
        <ng-container *ngTemplateOutlet="row; context: { icon: item.icon, key: item.labelKey }" />
      </a>
    </ng-template>

    <div class="head">
      <a
        routerLink="/pacientes"
        class="brand"
        (click)="navigated()"
        [attr.aria-label]="collapsed() ? ('shell.title' | transloco) : null"
      >
        <app-brand-mark />
        <span class="brand-text label">
          <span class="wordmark">{{ 'shell.title' | transloco }}</span>
          @if (clinicName(); as clinic) {
            <span class="clinic">{{ clinic }}</span>
          }
        </span>
      </a>
      @if (variant() === 'drawer') {
        <button type="button" class="tool" (click)="closeDrawer.emit()" [attr.aria-label]="'shell.closeMenu' | transloco">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      } @else {
        <button
          type="button"
          class="tool toggle"
          (click)="state.toggle()"
          [attr.aria-expanded]="!collapsed()"
          [attr.aria-label]="(collapsed() ? 'shell.expandMenu' : 'shell.collapseMenu') | transloco"
          [matTooltip]="(collapsed() ? 'shell.expandMenu' : 'shell.collapseMenu') | transloco"
          matTooltipPosition="right"
        >
          <mat-icon aria-hidden="true">{{ collapsed() ? 'menu' : 'menu_open' }}</mat-icon>
        </button>
      }
    </div>

    <nav [attr.aria-label]="'shell.menu' | transloco">
      <ul>
        @for (item of items(); track item.id) {
          <li [class.section]="!!item.children">
            @if (item.children; as children) {
              @if (collapsed()) {
                <button
                  type="button"
                  class="row"
                  [class.group-active]="groupActive(item)"
                  [class.group-marked]="groupActive(item)"
                  [matMenuTriggerFor]="groupMenu"
                  [matMenuTriggerData]="{ $implicit: children }"
                  [attr.aria-label]="item.labelKey | transloco"
                  [matTooltip]="item.labelKey | transloco"
                  matTooltipPosition="right"
                >
                  <ng-container *ngTemplateOutlet="row; context: { icon: item.icon, key: item.labelKey }" />
                </button>
              } @else {
                <button
                  type="button"
                  class="row group"
                  [class.group-active]="groupActive(item)"
                  [class.group-marked]="groupActive(item) && !openGroups()[item.id]"
                  [attr.aria-expanded]="!!openGroups()[item.id]"
                  [attr.aria-controls]="'nav-group-' + item.id"
                  (click)="toggleGroup(item.id)"
                >
                  <ng-container *ngTemplateOutlet="row; context: { icon: item.icon, key: item.labelKey }" />
                  <mat-icon class="chevron" aria-hidden="true">expand_more</mat-icon>
                </button>
                <ul class="sub" [id]="'nav-group-' + item.id" [hidden]="!openGroups()[item.id]">
                  @for (child of children; track child.id) {
                    <li><ng-container *ngTemplateOutlet="link; context: { $implicit: child }" /></li>
                  }
                </ul>
              }
            } @else {
              <ng-container *ngTemplateOutlet="link; context: { $implicit: item }" />
            }
          </li>
        }
      </ul>
    </nav>

    <div class="foot">
      @if (showPremium()) {
        <button
          type="button"
          class="row premium"
          (click)="openPlanCompare()"
          [attr.aria-label]="collapsed() ? ('shell.nav.premium' | transloco) : null"
          [matTooltip]="'shell.nav.premium' | transloco"
          matTooltipPosition="right"
          [matTooltipDisabled]="!collapsed()"
        >
          <ng-container *ngTemplateOutlet="row; context: { icon: 'workspace_premium', key: 'shell.nav.premium' }" />
        </button>
      }

      <div class="prefs" role="group" [attr.aria-label]="'shell.preferences' | transloco">
        <button
          type="button"
          class="tool lang"
          [matMenuTriggerFor]="langMenu"
          [attr.aria-label]="'shell.language' | transloco"
          [matTooltip]="'shell.language' | transloco"
          matTooltipPosition="right"
        >
          <mat-icon aria-hidden="true">translate</mat-icon>
          <span class="meta" aria-hidden="true">{{ lang().toUpperCase() }}</span>
        </button>
        <button
          type="button"
          class="tool"
          (click)="theme.toggle()"
          [attr.aria-label]="'shell.toggleTheme' | transloco"
          [matTooltip]="'shell.toggleTheme' | transloco"
          matTooltipPosition="right"
        >
          <mat-icon aria-hidden="true">{{ theme.mode() === 'light' ? 'dark_mode' : 'light_mode' }}</mat-icon>
        </button>
      </div>

      <div class="account">
        <a
          class="row profile"
          [routerLink]="profileItem.route"
          routerLinkActive="active"
          ariaCurrentWhenActive="page"
          [attr.aria-label]="collapsed() ? (profileItem.labelKey | transloco) : null"
          [matTooltip]="profileItem.labelKey | transloco"
          matTooltipPosition="right"
          (click)="navigated()"
        >
          <mat-icon class="avatar" aria-hidden="true">{{ profileItem.icon }}</mat-icon>
          <span class="who label">
            <span class="name">{{ user()?.fullName || (profileItem.labelKey | transloco) }}</span>
            @if (user()?.roleName; as role) {
              <span class="role">{{ role }}</span>
            }
          </span>
        </a>
        <button
          type="button"
          class="tool logout"
          (click)="logout.emit()"
          [attr.aria-label]="'shell.logout' | transloco"
          [matTooltip]="'shell.logout' | transloco"
          matTooltipPosition="right"
        >
          <mat-icon aria-hidden="true">logout</mat-icon>
        </button>
      </div>
    </div>

    <mat-menu #groupMenu="matMenu" xPosition="after">
      <ng-template matMenuContent let-children>
        @for (child of children; track child.id) {
          <a mat-menu-item [routerLink]="child.route" routerLinkActive="active" ariaCurrentWhenActive="page">
            <mat-icon>{{ child.icon }}</mat-icon>{{ child.labelKey | transloco }}
          </a>
        }
      </ng-template>
    </mat-menu>
    <mat-menu #langMenu="matMenu" xPosition="after">
      <button mat-menu-item type="button" (click)="setLang('es')" [attr.aria-current]="lang() === 'es' ? 'true' : null">Español</button>
      <button mat-menu-item type="button" (click)="setLang('en')" [attr.aria-current]="lang() === 'en' ? 'true' : null">English</button>
    </mat-menu>
  `,
  styleUrl: './sidenav.component.scss',
})
export class SidenavComponent {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly state = inject(SidenavStateService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  /** `rail`: the fixed desktop column, collapsible. `drawer`: the overlay on narrow screens. */
  readonly variant = input<'rail' | 'drawer'>('rail');
  readonly logout = output<void>();
  readonly closeDrawer = output<void>();

  protected readonly collapsed = computed(() => this.variant() === 'rail' && this.state.collapsed());

  protected readonly items = computed(() =>
    visibleNavItems(NAV_ITEMS, (permission) => {
      const [module, action] = permission.split(':');
      return this.auth.hasPermission(module, action);
    })
  );

  /** Who is signed in, shown at the foot; the clinic's name sits under the wordmark. */
  protected readonly user = computed(() => this.auth.currentUser());
  protected readonly clinicName = computed(() => this.user()?.clinic?.name ?? null);

  protected readonly profileItem: NavLink = { id: 'profile', labelKey: 'shell.profile', icon: 'account_circle', route: '/perfil' };

  protected readonly lang = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  /** Which groups are unfolded. The user's choice is kept; arriving inside a group unfolds it. */
  protected readonly openGroups = linkedSignal<string, Record<string, boolean>>({
    source: this.url,
    computation: (url, previous) => {
      const open = { ...(previous?.value ?? {}) };
      for (const item of NAV_ITEMS) {
        if (item.children?.some((child) => isUnderRoute(url, child.route))) open[item.id] = true;
      }
      return open;
    },
  });

  protected groupActive(item: NavItem): boolean {
    const url = this.url();
    return !!item.children?.some((child) => isUnderRoute(url, child.route));
  }

  /**
   * A tap on a link in the drawer closes it, even when it points at the page already shown (the
   * router then skips the navigation, so the shell would not hear of it otherwise).
   */
  protected navigated(): void {
    if (this.variant() === 'drawer') this.closeDrawer.emit();
  }

  protected toggleGroup(id: string): void {
    this.openGroups.update((open) => ({ ...open, [id]: !open[id] }));
  }

  /** The way to Premium: for whoever manages the plan, while the clinic is on Free. */
  protected showPremium(): boolean {
    return this.auth.plan()?.tier === 'FREE' && this.auth.hasPermission('clinic-settings', 'view');
  }

  protected openPlanCompare(): void {
    this.dialog.open(PlanCompareDialogComponent, { width: '600px', maxWidth: 'calc(100vw - 32px)', autoFocus: false });
  }

  protected setLang(lang: 'es' | 'en'): void {
    this.transloco.setActiveLang(lang);
  }
}
