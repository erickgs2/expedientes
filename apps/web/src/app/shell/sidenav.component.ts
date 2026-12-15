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
 * The clinic's side navigation: brand, the declarative `NAV_ITEMS` filtered by permission, and the
 * account controls at its foot. As a `rail` (desktop) it can collapse to icons; as a `drawer`
 * (phones and tablets, inside a mat-sidenav) it is always expanded.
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
    <ng-template #row let-icon="icon" let-key="key" let-meta="meta">
      <mat-icon aria-hidden="true">{{ icon }}</mat-icon>
      <span class="label">{{ key | transloco }}</span>
      @if (meta) {
        <span class="meta">{{ meta }}</span>
      }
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
        <span class="label">{{ 'shell.title' | transloco }}</span>
      </a>
      @if (variant() === 'drawer') {
        <button mat-icon-button type="button" (click)="closeDrawer.emit()" [attr.aria-label]="'shell.closeMenu' | transloco">
          <mat-icon>close</mat-icon>
        </button>
      }
    </div>

    <nav [attr.aria-label]="'shell.menu' | transloco">
      <ul>
        @for (item of items(); track item.id) {
          <li>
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
                  class="row"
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
        <button type="button" class="row" (click)="openPlanCompare()" [attr.aria-label]="collapsed() ? ('shell.nav.premium' | transloco) : null" [matTooltip]="'shell.nav.premium' | transloco" matTooltipPosition="right" [matTooltipDisabled]="!collapsed()">
          <ng-container *ngTemplateOutlet="row; context: { icon: 'workspace_premium', key: 'shell.nav.premium' }" />
        </button>
      }
      <ng-container *ngTemplateOutlet="link; context: { $implicit: profileItem }" />
      <button type="button" class="row" [matMenuTriggerFor]="langMenu" [attr.aria-label]="'shell.language' | transloco" [matTooltip]="'shell.language' | transloco" matTooltipPosition="right" [matTooltipDisabled]="!collapsed()">
        <ng-container *ngTemplateOutlet="row; context: { icon: 'translate', key: 'shell.language', meta: lang().toUpperCase() }" />
      </button>
      <button type="button" class="row" (click)="theme.toggle()" [attr.aria-label]="collapsed() ? ('shell.toggleTheme' | transloco) : null" [matTooltip]="'shell.toggleTheme' | transloco" matTooltipPosition="right" [matTooltipDisabled]="!collapsed()">
        <ng-container *ngTemplateOutlet="row; context: { icon: theme.mode() === 'light' ? 'dark_mode' : 'light_mode', key: 'shell.toggleTheme' }" />
      </button>
      <button type="button" class="row" (click)="logout.emit()" [attr.aria-label]="collapsed() ? ('shell.logout' | transloco) : null" [matTooltip]="'shell.logout' | transloco" matTooltipPosition="right" [matTooltipDisabled]="!collapsed()">
        <ng-container *ngTemplateOutlet="row; context: { icon: 'logout', key: 'shell.logout' }" />
      </button>
      @if (variant() === 'rail') {
        <button
          type="button"
          class="row toggle"
          (click)="state.toggle()"
          [attr.aria-expanded]="!collapsed()"
          [attr.aria-label]="(collapsed() ? 'shell.expandMenu' : 'shell.collapseMenu') | transloco"
          [matTooltip]="'shell.expandMenu' | transloco"
          matTooltipPosition="right"
          [matTooltipDisabled]="!collapsed()"
        >
          <ng-container *ngTemplateOutlet="row; context: { icon: collapsed() ? 'menu' : 'menu_open', key: 'shell.collapseMenu' }" />
        </button>
      }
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
      <button mat-menu-item type="button" (click)="setLang('es')">Español</button>
      <button mat-menu-item type="button" (click)="setLang('en')">English</button>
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
