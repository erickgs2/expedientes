import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { BreakpointObserver } from '@angular/cdk/layout';
import { MatDialog } from '@angular/material/dialog';
import { NavigationEnd, NavigationSkipped, Router, RouterLink, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { AuthService } from './auth/auth.service';
import {
  PendingLegalDialogComponent,
  type PendingLegalResult,
} from './legal/pending-legal-dialog.component';
import { ThemeService } from './shell/theme.service';
import { PatientBannerComponent } from './patient-drive/patient-banner.component';
import { AppFooterComponent } from './shared/app-footer/app-footer.component';
import { BrandMarkComponent } from './shell/brand-mark.component';
import { SidenavComponent } from './shell/sidenav.component';

/** Below this width the navigation is an overlay drawer; at and above it, a fixed rail. */
export const HANDSET_QUERY = '(max-width: 959.98px)';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatSidenavModule,
    TranslocoModule,
    PatientBannerComponent,
    BrandMarkComponent,
    SidenavComponent,
    AppFooterComponent,
  ],
  template: `
    @if (!onPlatform()) {
      <!-- One router-outlet for every state, so signing in or out never re-creates the page. -->
      <mat-sidenav-container class="shell">
        <mat-sidenav
          class="drawer"
          mode="over"
          [opened]="signedIn() && handset() && drawerOpen()"
          (openedChange)="drawerOpen.set($event)"
        >
          @if (signedIn() && handset()) {
            <app-sidenav variant="drawer" (logout)="logout()" (closeDrawer)="drawerOpen.set(false)" />
          }
        </mat-sidenav>
        <mat-sidenav-content class="shell-content">
          @if (signedIn() && !handset()) {
            <app-sidenav variant="rail" (logout)="logout()" />
          }
          <div class="main-col">
            @if (!signedIn() || handset()) {
              <header class="topbar">
                @if (signedIn()) {
                  <button
                    mat-icon-button
                    type="button"
                    class="menu-trigger"
                    (click)="drawerOpen.set(true)"
                    [attr.aria-expanded]="drawerOpen()"
                    [attr.aria-label]="'shell.openMenu' | transloco"
                  >
                    <mat-icon>menu</mat-icon>
                  </button>
                }
                <a routerLink="/pacientes" class="brand">
                  <app-brand-mark />
                  <span>{{ 'shell.title' | transloco }}</span>
                </a>
                @if (!signedIn()) {
                  <span class="spacer"></span>
                  <button mat-icon-button type="button" [matMenuTriggerFor]="langMenu" [attr.aria-label]="'shell.language' | transloco">
                    <mat-icon>translate</mat-icon>
                  </button>
                  <mat-menu #langMenu="matMenu">
                    <button mat-menu-item type="button" (click)="setLang('es')">Español</button>
                    <button mat-menu-item type="button" (click)="setLang('en')">English</button>
                  </mat-menu>
                  <button mat-icon-button type="button" (click)="theme.toggle()" [attr.aria-label]="'shell.toggleTheme' | transloco">
                    <mat-icon>{{ theme.mode() === 'light' ? 'dark_mode' : 'light_mode' }}</mat-icon>
                  </button>
                }
              </header>
            }
            <app-patient-banner></app-patient-banner>
            <main class="page-content">
              <router-outlet></router-outlet>
            </main>
            <app-footer />
          </div>
        </mat-sidenav-content>
      </mat-sidenav-container>
    } @else {
      <!-- The platform portal has its own frame (platform-shell) and no clinic chrome. -->
      <router-outlet></router-outlet>
    }
  `,
  styles: [
    `
      /* The page keeps scrolling the window (sticky bars and window.scrollTo rely on it), so the
         container and its content give up Material's own scroll box. */
      .shell {
        min-height: 100dvh;
        overflow: visible;
        background: transparent;
        color: inherit;
      }
      .shell-content {
        display: flex;
        align-items: flex-start;
        height: auto;
        overflow: visible;
      }
      .drawer {
        position: fixed;
        width: 280px;
        max-width: 85vw;
        background: var(--mat-sys-surface-container-low);
        border-right: 1px solid var(--plate-line);
        border-radius: 0;
      }
      .main-col {
        flex: 1 1 auto;
        min-width: 0;
        /* A column at least one screen tall, so the footer rests at the bottom of short pages. */
        display: flex;
        flex-direction: column;
        min-height: 100dvh;
        box-sizing: border-box;
      }
      .topbar {
        position: sticky;
        top: 0;
        z-index: 100;
        display: flex;
        align-items: center;
        gap: 4px;
        box-sizing: border-box;
        height: calc(56px + env(safe-area-inset-top));
        padding: env(safe-area-inset-top) max(8px, env(safe-area-inset-right)) 0 max(8px, env(safe-area-inset-left));
        background: var(--mat-sys-surface);
        color: var(--mat-sys-on-surface);
        border-bottom: 1px solid var(--plate-line);
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0 8px;
        color: inherit;
        text-decoration: none;
        font-weight: 700;
        font-size: 1.125rem;
        letter-spacing: -0.02em;
        white-space: nowrap;
      }
      .spacer {
        flex: 1 1 auto;
      }
      .page-content {
        flex: 1 0 auto;
        box-sizing: border-box;
        width: 100%;
        max-width: 1168px; /* 1120px of content plus its padding */
        margin: 0 auto;
        padding: 24px;
        padding-left: calc(24px + env(safe-area-inset-left));
        padding-right: calc(24px + env(safe-area-inset-right));
        padding-bottom: calc(24px + env(safe-area-inset-bottom));
      }
      /* Beside the rail the left inset is already taken by the rail. */
      app-sidenav + .main-col .page-content {
        padding-left: 24px;
      }
      /* Beside the rail (signed in, >=960px) there is no topbar to absorb the top inset, so the column
         takes it itself. Signed out, the topbar is still shown at every width and already does. */
      app-sidenav + .main-col {
        padding-top: env(safe-area-inset-top);
      }
      @media (max-width: 599px) {
        .page-content {
          padding: 16px;
          padding-left: calc(16px + env(safe-area-inset-left));
          padding-right: calc(16px + env(safe-area-inset-right));
          padding-bottom: calc(16px + env(safe-area-inset-bottom));
        }
      }
    `,
  ],
})
export class AppComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private legalDialogOpen = false;

  protected readonly drawerOpen = signal(false);

  protected readonly handset = toSignal(
    inject(BreakpointObserver)
      .observe(HANDSET_QUERY)
      .pipe(map((state) => state.matches)),
    { initialValue: false }
  );

  protected signedIn(): boolean {
    return this.auth.currentUser() !== null;
  }

  /** The platform portal (/plataforma) is a separate product for the operator, without clinic chrome. */
  protected readonly onPlatform = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects.startsWith('/plataforma'))
    ),
    { initialValue: location.pathname.startsWith('/plataforma') }
  );

  constructor() {
    // The drawer is for getting somewhere: once there, it gets out of the way.
    this.router.events
      // NavigationSkipped: tapping the page already shown is also "getting there".
      .pipe(filter((event) => event instanceof NavigationEnd || event instanceof NavigationSkipped))
      .subscribe(() => this.drawerOpen.set(false));

    // A new privacy notice or terms version that requires acceptance blocks the app until the user
    // accepts it or signs out.
    effect(() => {
      const pending = this.auth.currentUser()?.pendingLegal ?? [];
      if (pending.length === 0 || this.legalDialogOpen) return;
      this.legalDialogOpen = true;
      this.dialog
        .open<PendingLegalDialogComponent, unknown, PendingLegalResult>(PendingLegalDialogComponent, {
          data: pending,
          disableClose: true,
          maxWidth: 520,
        })
        .afterClosed()
        .subscribe(async (result) => {
          this.legalDialogOpen = false;
          if (result === 'accepted') this.auth.setPendingLegal([]);
          else await this.logout();
        });
    });
  }

  protected setLang(lang: 'es' | 'en'): void {
    this.transloco.setActiveLang(lang);
  }

  protected async logout(): Promise<void> {
    this.drawerOpen.set(false);
    await this.auth.logout();
    await this.router.navigate(['/login']);
  }
}
