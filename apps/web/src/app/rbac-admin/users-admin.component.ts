import {
  Component,
  ElementRef,
  OnInit,
  WritableSignal,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { confirmAction, confirmDeactivation } from './confirm-action-dialog.component';
import type { PendingInvitation } from '@expedientes/shared-types';
import { AuthService } from '../auth/auth.service';
import { HasPermissionDirective } from '../auth/has-permission.directive';
import { AdminUser, UsersService } from './users/users.service';
import { UserFormDialogComponent } from './users/user-form-dialog.component';
import { InviteUserDialogComponent } from './users/invite-user-dialog.component';
import { AdminPermission, AdminRoleDetail, RolesService } from './roles/roles.service';
import { RoleFormDialogComponent } from './roles/role-form-dialog.component';

/** A role as the side panel shows it: who holds it and which modules it opens. */
interface RoleSummary {
  role: AdminRoleDetail;
  members: number;
  modules: string[];
}

type LoadStatus = 'loading' | 'ready' | 'error';

/**
 * One independently loaded part of the screen. A failed load keeps no stale data on display: the
 * section shows its own error and retry, and the actions that would edit with that data stay shut
 * until it loads again. Overlapping loads resolve in order; only the latest one counts.
 */
class Section<T> {
  readonly data: WritableSignal<T>;
  readonly status = signal<LoadStatus>('loading');
  /** True once the section has loaded at least once (skeletons only before that). */
  readonly seen = signal(false);
  readonly ready = computed(() => this.status() === 'ready');
  private run = 0;

  constructor(private readonly initial: T, private readonly fetch: () => Promise<T>) {
    this.data = signal(initial);
  }

  async load(): Promise<boolean> {
    const run = ++this.run;
    // Retrying after a failure shows the loading state, never the data from before the failure.
    // (A reload after a save keeps the current rows on screen until the new ones arrive.)
    if (this.status() === 'error') {
      this.seen.set(false);
      this.data.set(this.initial);
    }
    this.status.set('loading');
    try {
      const data = await this.fetch();
      if (run !== this.run) return false;
      this.data.set(data);
      this.seen.set(true);
      this.status.set('ready');
      return true;
    } catch {
      if (run === this.run) this.status.set('error');
      return false;
    }
  }
}

export { ConfirmActionDialogComponent } from './confirm-action-dialog.component';
export type { ConfirmActionData } from './confirm-action-dialog.component';

/**
 * Users and roles on one screen. People (and the invitations still on their way) lead on the left;
 * the clinic's roles sit beside them, each with how many people hold it and what it opens. Choosing
 * a role narrows the people to those who hold it, so "who can do what" is answered in one place.
 */
@Component({
  selector: 'app-users-admin',
  standalone: true,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDialogModule,
    MatTooltipModule,
    TranslocoModule,
    HasPermissionDirective,
  ],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'rbacAdmin.users.title' | transloco }}</h1>
        <p class="summary">
          @if (people.ready()) {
            <span>{{ countKey('rbacAdmin.page.count.people', users().length) | transloco: { count: users().length } }}</span>
            @if (inactiveCount() > 0) {
              <span>{{ countKey('rbacAdmin.page.count.inactive', inactiveCount()) | transloco: { count: inactiveCount() } }}</span>
            }
          }
          @if (invites.ready() && invitations().length > 0) {
            <span>{{ countKey('rbacAdmin.page.count.invitations', invitations().length) | transloco: { count: invitations().length } }}</span>
          }
          @if (roleList.ready()) {
            <span>{{ countKey('rbacAdmin.page.count.roles', roles().length) | transloco: { count: roles().length } }}</span>
          }
        </p>
      </div>
      <div class="page-actions" *appHasPermission="'rbac-admin:create'">
        <button mat-stroked-button type="button" (click)="openCreateRole()" [disabled]="!canEditRoles()">
          <mat-icon>add</mat-icon> {{ 'rbacAdmin.roles.new' | transloco }}
        </button>
        <button mat-flat-button type="button" (click)="openInvite()" [disabled]="!roleList.ready()">
          <mat-icon>person_add</mat-icon> {{ 'rbacAdmin.invitations.invite' | transloco }}
        </button>
      </div>
    </header>

    <div class="layout">
      <section class="plate people" aria-labelledby="people-title"
               [attr.aria-busy]="people.status() === 'loading' || invites.status() === 'loading'">
        <div class="head">
          <h2 id="people-title" #peopleTitle tabindex="-1">{{ 'rbacAdmin.page.peopleTitle' | transloco }}</h2>
          @if (selectedRole(); as role) {
            <button type="button" class="filter-chip" (click)="clearFilter()"
                    [attr.aria-label]="'rbacAdmin.page.clearFilter' | transloco: { role: role.name }">
              <span>{{ 'rbacAdmin.page.filterBy' | transloco: { role: role.name } }}</span>
              <mat-icon aria-hidden="true">close</mat-icon>
            </button>
          }
          <span class="cdk-visually-hidden" aria-live="polite">
            @if (selectedRole() && people.ready()) {
              {{ countKey('rbacAdmin.page.count.people', visibleUsers().length) | transloco: { count: visibleUsers().length } }}
            }
          </span>
        </div>

        @if (people.status() === 'error') {
          <div class="load-error" role="alert">
            <p>{{ 'rbacAdmin.page.peopleError' | transloco }}</p>
            <button mat-stroked-button type="button" (click)="people.load()">{{ 'rbacAdmin.page.retry' | transloco }}</button>
          </div>
        } @else if (!people.seen()) {
          <ul class="rows" aria-hidden="true">
            @for (i of [1, 2, 3, 4]; track i) {
              <li class="person"><span class="skeleton avatar"></span><span class="skeleton" style="width: 40%; height: 14px"></span></li>
            }
          </ul>
        } @else if (visibleUsers().length > 0) {
          <div class="person col-head" aria-hidden="true">
            <span class="who">{{ 'rbacAdmin.users.name' | transloco }}</span>
            <span class="role-tag">{{ 'rbacAdmin.users.role' | transloco }}</span>
            <span class="state">{{ 'rbacAdmin.page.state' | transloco }}</span>
          </div>
          <ul class="rows">
            @for (u of visibleUsers(); track u.id) {
              <li class="person" [class.inactive]="!u.active">
                <span class="avatar" aria-hidden="true">{{ initials(u.fullName) }}</span>
                <span class="who">
                  <span class="name">{{ u.fullName }}</span>
                  <span class="sub">{{ u.email }}</span>
                </span>
                <span class="tags">
                  <span class="role-tag">{{ u.roleName }}</span>
                  <span class="state">{{ (u.active ? 'rbacAdmin.page.active' : 'rbacAdmin.page.inactive') | transloco }}</span>
                </span>
                <span class="act">
                  <button *appHasPermission="'rbac-admin:edit'" mat-icon-button type="button" class="user-menu"
                          [matMenuTriggerFor]="userMenu" [matMenuTriggerData]="{ user: u }"
                          [attr.aria-label]="'rbacAdmin.page.actionsFor' | transloco: { name: u.fullName }"
                          [attr.aria-description]="isSelf(u) ? ('rbacAdmin.page.selfDeactivate' | transloco) : null">
                    <mat-icon>more_vert</mat-icon>
                  </button>
                </span>
              </li>
            }
          </ul>
        } @else if (selectedRole(); as role) {
          <div class="empty">
            <p>{{ 'rbacAdmin.page.emptyRole' | transloco: { role: role.name } }}</p>
            <button *appHasPermission="'rbac-admin:create'" mat-stroked-button type="button" (click)="openInvite()"
                    [disabled]="!roleList.ready()">
              <mat-icon>person_add</mat-icon> {{ 'rbacAdmin.page.inviteWithRole' | transloco }}
            </button>
          </div>
        }

        @if (invites.status() === 'error') {
          <div class="load-error" role="alert">
            <p>{{ 'rbacAdmin.page.invitationsError' | transloco }}</p>
            <button mat-stroked-button type="button" (click)="invites.load()">{{ 'rbacAdmin.page.retry' | transloco }}</button>
          </div>
        } @else if (visibleInvitations().length > 0) {
          <h3 class="subhead">
            {{ 'rbacAdmin.invitations.pending' | transloco }}
            <span class="tabular">{{ visibleInvitations().length }}</span>
          </h3>
          <ul class="rows">
            @for (inv of visibleInvitations(); track inv.id) {
              <li class="person invitation">
                <span class="avatar pending" aria-hidden="true"><mat-icon>mail</mat-icon></span>
                <span class="who">
                  <span class="name">{{ inv.email }}</span>
                  <span class="sub">
                    {{ 'rbacAdmin.page.invitedBy' | transloco: { name: inv.invitedByName } }} ·
                    <span class="tabular">{{ 'rbacAdmin.invitations.expires' | transloco: { date: date(inv.expiresAt) } }}</span>
                  </span>
                </span>
                <span class="tags">
                  <span class="role-tag">{{ inv.roleName }}</span>
                  <span class="state">{{ 'rbacAdmin.page.pending' | transloco }}</span>
                </span>
                <span class="act">
                  <button *appHasPermission="'rbac-admin:create'" mat-button type="button" class="revoke"
                          (click)="revoke(inv)" [disabled]="!invites.ready()"
                          [attr.aria-label]="'rbacAdmin.page.revokeFor' | transloco: { email: inv.email }">
                    {{ 'rbacAdmin.invitations.revoke' | transloco }}
                  </button>
                </span>
              </li>
            }
          </ul>
        }
      </section>

      <aside class="plate roles" aria-labelledby="roles-title" [attr.aria-busy]="roleList.status() === 'loading'">
        <div class="head">
          <h2 id="roles-title">{{ 'rbacAdmin.roles.title' | transloco }}</h2>
        </div>
        @if (roleList.status() === 'error') {
          <div class="load-error" role="alert">
            <p>{{ 'rbacAdmin.page.rolesError' | transloco }}</p>
            <button mat-stroked-button type="button" (click)="roleList.load()">{{ 'rbacAdmin.page.retry' | transloco }}</button>
          </div>
        } @else if (!roleList.seen()) {
          <ul class="rows" aria-hidden="true">
            @for (i of [1, 2, 3]; track i) {
              <li class="role-row"><span class="skeleton" style="width: 60%; height: 14px; margin: 20px 16px"></span></li>
            }
          </ul>
        } @else if (roleSummaries().length === 0) {
          <p class="hint">{{ 'rbacAdmin.page.emptyRoles' | transloco }}</p>
        } @else {
          <p class="hint">{{ 'rbacAdmin.page.filterHint' | transloco }}</p>
          <ul class="rows">
            @for (s of roleSummaries(); track s.role.id) {
              <li class="role-row" [class.selected]="selectedRoleId() === s.role.id">
                <button type="button" class="role-pick" [attr.aria-pressed]="selectedRoleId() === s.role.id"
                        (click)="selectRole(s.role.id)">
                  <span class="name">{{ s.role.name }}</span>
                  <span class="sub">
                    @if (people.ready()) {
                      <span>{{ membersLabel(s.members) | transloco: { count: s.members } }}</span>
                    }
                    <span>{{ countKey('rbacAdmin.page.count.permissions', s.role.permissions.length) | transloco: { count: s.role.permissions.length } }}</span>
                  </span>
                  @if (s.modules.length > 0) {
                    <span class="modules">{{ modulesText(s.modules) }}</span>
                  }
                  <span class="mark" aria-hidden="true"></span>
                </button>
                <button *appHasPermission="'rbac-admin:edit'" mat-icon-button type="button" class="role-edit"
                        (click)="openEditRole(s.role)" [disabled]="!canEditRoles()"
                        [attr.aria-label]="'rbacAdmin.page.editRole' | transloco: { role: s.role.name }">
                  <mat-icon>edit</mat-icon>
                </button>
              </li>
            }
          </ul>
        }
        <!-- The permission catalogue is only needed to create or edit a role; without it the roles
             still list and filter, and only those two actions wait. -->
        @if (perms.status() === 'error') {
          <div class="load-error" role="alert">
            <p>{{ 'rbacAdmin.page.permissionsError' | transloco }}</p>
            <button mat-stroked-button type="button" (click)="perms.load()">{{ 'rbacAdmin.page.retry' | transloco }}</button>
          </div>
        }
      </aside>
    </div>

    <mat-menu #userMenu="matMenu" xPosition="before">
      <ng-template matMenuContent let-user="user">
        <button mat-menu-item type="button" (click)="openEdit(user)" [disabled]="!canEditPeople()">
          <mat-icon>edit</mat-icon>
          <span>{{ 'common.edit' | transloco }}</span>
        </button>
        @if (isSelf(user)) {
          <!-- A disabled button fires no pointer events, so the tooltip lives on a wrapper; the reason
               is also in the item's label and, for screen readers, in the trigger's description. -->
          <div class="self-locked" [matTooltip]="'rbacAdmin.page.selfDeactivate' | transloco" matTooltipPosition="left">
            <button mat-menu-item type="button" disabled
                    [attr.aria-label]="'rbacAdmin.page.selfDeactivateLabel' | transloco">
              <mat-icon>person_off</mat-icon>
              <span>{{ 'rbacAdmin.page.deactivate' | transloco }}</span>
            </button>
          </div>
        } @else if (user.active) {
          <button mat-menu-item type="button" (click)="confirmDeactivate(user)" [disabled]="!people.ready()">
            <mat-icon>person_off</mat-icon>
            <span>{{ 'rbacAdmin.page.deactivate' | transloco }}</span>
          </button>
        } @else {
          <button mat-menu-item type="button" (click)="setActive(user, true)" [disabled]="!people.ready()">
            <mat-icon>person_check</mat-icon>
            <span>{{ 'rbacAdmin.page.reactivate' | transloco }}</span>
          </button>
        }
      </ng-template>
    </mat-menu>
  `,
  styles: [
    `
      /* Long names without spaces (roles, emails) wrap anywhere instead of pushing into the actions;
         "anywhere" also shrinks min-content, so flex and grid items need no min-width: 0. */
      :host { display: block; container-type: inline-size; --muted: var(--mat-sys-on-surface-variant); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
      .page-head { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: 12px 16px; margin-bottom: 20px; }
      h1 { margin: 0; font-size: 1.875rem; line-height: 1.25; letter-spacing: -0.015em; }
      /* Scrolled to on mobile: clear the shell's 56px sticky bar. Focused by script after a click,
         where :focus-visible may not match, so the focus ring is drawn on :focus. */
      h2 { margin: 0; font-size: 1.25rem; font-weight: 600; line-height: 1.3; scroll-margin-top: calc(72px + env(safe-area-inset-top, 0px)); }
      h2:focus { outline: 2px solid var(--mat-sys-primary); outline-offset: 2px; }
      p { margin: 0; }
      .summary, .sub, .tags { display: flex; flex-wrap: wrap; gap: 0 6px; color: var(--muted); font-size: 13px; }
      .summary { margin-top: 4px; font-size: 14px; }
      .summary span + span::before, .role-pick .sub span + span::before, .tags .state::before { content: '·'; margin-right: 6px; }
      .page-actions { display: flex; flex-wrap: wrap; gap: 8px; }

      /* People lead; roles sit beside them once there is room for both, below them otherwise. */
      .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
      @container (min-width: 820px) {
        .layout { grid-template-columns: minmax(0, 1fr) 296px; gap: 24px; }
        .roles { position: sticky; top: 16px; }
      }
      .plate { border: 1px solid var(--plate-line); border-radius: var(--plate-radius); background: var(--mat-sys-surface); overflow: hidden; }
      .head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; min-height: 56px; padding: 8px 16px; box-sizing: border-box; }
      .filter-chip {
        position: relative; display: inline-flex; align-items: center; gap: 4px; max-width: 100%; min-height: 32px;
        padding: 0 6px 0 12px; border: 1px solid var(--plate-line-strong); border-radius: 999px;
        background: var(--mat-sys-surface-container-low); color: inherit; font: inherit; font-size: 13px; font-weight: 500; text-align: left; cursor: pointer;
      }
      .filter-chip::after { content: ''; position: absolute; inset: -6px 0; } /* 44px touch target */
      .filter-chip:hover { border-color: var(--muted); }
      mat-icon.mat-icon { flex: none; }
      .filter-chip mat-icon, .avatar mat-icon { font-size: 18px; width: 18px; height: 18px; }

      .rows { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--plate-line-strong); }
      .rows > li + li { border-top: 1px solid var(--plate-line); }
      .person {
        display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; grid-template-areas: 'av who act' 'av tags act';
        column-gap: 12px; align-items: center; min-height: 64px; padding: 10px 8px 10px 16px; box-sizing: border-box;
      }
      li.person:hover, .role-row:hover, .role-row.selected, .subhead { background: var(--mat-sys-surface-container-low); }
      .avatar {
        grid-area: av; align-self: start; display: grid; place-items: center; width: 36px; height: 36px; box-sizing: border-box;
        border-radius: 50%; background: var(--mat-sys-surface-container); color: var(--muted); font-size: 13px; font-weight: 600;
      }
      .avatar.pending { background: none; border: 1px dashed var(--plate-line-strong); }
      .inactive .avatar { background: none; border: 1px solid var(--plate-line); }
      .who { grid-area: who; display: flex; flex-direction: column; }
      .name { font-weight: 600; }
      .tags { grid-area: tags; margin-top: 2px; }
      .role-tag { color: var(--mat-sys-on-surface); }
      .inactive .name, .inactive .role-tag { color: var(--muted); }
      .act { grid-area: act; display: flex; justify-content: flex-end; }
      .col-head { display: none; }

      /* Wide enough for columns: role and state line up under their own header. */
      @container (min-width: 600px) {
        .person { grid-template-columns: 36px minmax(0, 1fr) minmax(96px, 168px) 88px 96px; grid-template-areas: 'av who role state act'; min-height: 60px; }
        .person.col-head { display: grid; min-height: 32px; padding-block: 0; font-size: 12px; font-weight: 600; color: var(--muted); }
        .col-head .role-tag { color: inherit; }
        .tags { display: contents; }
        .role-tag { grid-area: role; }
        .state { grid-area: state; }
        .tags .state::before { content: none; }
      }

      .subhead { display: flex; align-items: center; gap: 8px; margin: 0; min-height: 40px; padding: 0 16px; border-top: 1px solid var(--plate-line-strong); font-size: 13px; color: var(--muted); }
      .subhead + .rows { border-top-color: var(--plate-line); }
      .empty, .load-error { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin: 12px 16px 16px; padding: 20px 16px; border: 1px dashed var(--plate-line-strong); border-radius: var(--plate-radius); }
      .empty { flex-direction: column; align-items: flex-start; color: var(--muted); }

      .hint { margin: -4px 16px 12px; font-size: 13px; color: var(--muted); }
      .role-row { display: flex; align-items: center; padding-right: 4px; }
      .role-pick {
        flex: 1; position: relative; display: flex; flex-direction: column; gap: 1px; min-height: 64px; padding: 10px 28px 10px 16px;
        border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer;
      }
      .role-pick:focus-visible { outline-offset: -2px; }
      .modules { font-size: 12px; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      /* The rose registration dot marks the chosen role, as it marks the current page. */
      .mark { position: absolute; right: 10px; top: calc(50% - 3px); width: 6px; height: 6px; border-radius: 50%; background: var(--plate-mark); opacity: 0; }
      .selected .mark { opacity: 1; }
    `,
  ],
})
export class UsersAdminComponent implements OnInit {
  private readonly usersService = inject(UsersService);
  private readonly rolesService = inject(RolesService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly peopleTitle = viewChild<ElementRef<HTMLElement>>('peopleTitle');

  /** Each part loads (and fails, and retries) on its own: a broken invitations call leaves roles usable. */
  protected readonly people = new Section<AdminUser[]>([], () => this.usersService.listUsers());
  protected readonly invites = new Section<PendingInvitation[]>([], () => this.usersService.listInvitations());
  protected readonly roleList = new Section<AdminRoleDetail[]>([], () => this.rolesService.listRoles());
  protected readonly perms = new Section<AdminPermission[]>([], () => this.rolesService.listPermissions());

  protected readonly users = computed(() => this.people.data());
  protected readonly invitations = computed(() => this.invites.data());
  protected readonly roles = computed(() => this.roleList.data());
  protected readonly selectedRoleId = signal<string | null>(null);

  /** Editing a person needs both their current data and the current roles to choose from. */
  protected readonly canEditPeople = computed(() => this.people.ready() && this.roleList.ready());
  /** Creating or editing a role needs the roles and the permissions to pick from. */
  protected readonly canEditRoles = computed(() => this.roleList.ready() && this.perms.ready());

  protected readonly selectedRole = computed(
    () => this.roles().find((r) => r.id === this.selectedRoleId()) ?? null
  );
  protected readonly inactiveCount = computed(() => this.users().filter((u) => !u.active).length);

  /** Active people first, each group in the API's alphabetical order; narrowed to the chosen role. */
  protected readonly visibleUsers = computed(() => {
    const roleId = this.selectedRoleId();
    const list = roleId ? this.users().filter((u) => u.roleId === roleId) : this.users();
    return [...list.filter((u) => u.active), ...list.filter((u) => !u.active)];
  });

  protected readonly visibleInvitations = computed(() => {
    const roleId = this.selectedRoleId();
    return roleId ? this.invitations().filter((i) => i.roleId === roleId) : this.invitations();
  });

  protected readonly roleSummaries = computed<RoleSummary[]>(() =>
    this.roles().map((role) => ({
      role,
      members: this.users().filter((u) => u.roleId === role.id).length,
      modules: [...new Set(role.permissions.map((key) => key.split(':')[0]))],
    }))
  );

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  protected async refresh(): Promise<void> {
    await Promise.all([this.people.load(), this.invites.load(), this.roleList.load(), this.perms.load()]);
    // A role that no longer exists cannot stay selected.
    if (this.roleList.ready() && !this.roles().some((r) => r.id === this.selectedRoleId())) {
      this.selectedRoleId.set(null);
    }
  }

  protected isSelf(user: AdminUser): boolean {
    return user.id === this.auth.currentUser()?.id;
  }

  /** Choosing the selected role again shows everyone. */
  protected selectRole(roleId: string | null): void {
    this.selectedRoleId.set(roleId === this.selectedRoleId() ? null : roleId);
    // Below the side-by-side width the roles sit under the list. The list just changed above the
    // viewport, so bring it into view and take the keyboard focus with it, rather than leave the
    // focus on a role button that is now off screen.
    // The heading's scroll-margin-top keeps it clear of the shell's sticky mobile bar, so the same
    // margin decides whether it is hidden under that bar.
    const heading = this.peopleTitle()?.nativeElement;
    const clearance = heading ? parseFloat(getComputedStyle(heading).scrollMarginTop) || 0 : 0;
    if (heading && heading.getBoundingClientRect().top < clearance) {
      heading.scrollIntoView({ block: 'start' });
      heading.focus({ preventScroll: true });
    }
  }

  /** The chip removes itself; the focus goes to the heading it sat beside instead of being lost. */
  protected clearFilter(): void {
    this.selectedRoleId.set(null);
    this.peopleTitle()?.nativeElement.focus();
  }

  protected openInvite(): void {
    if (!this.roleList.ready()) return;
    const ref = this.dialog.open(InviteUserDialogComponent, {
      data: { roles: this.roles(), roleId: this.selectedRoleId() ?? undefined },
      maxWidth: 440,
    });
    ref.afterClosed().subscribe((sent) => {
      if (sent) this.refresh();
    });
  }

  protected openEdit(user: AdminUser): void {
    if (!this.canEditPeople()) return;
    // Edit the freshest copy, never the one captured when the menu was opened.
    const current = this.users().find((u) => u.id === user.id);
    if (!current) return;
    const ref = this.dialog.open(UserFormDialogComponent, { data: { user: current, roles: this.roles() } });
    ref.afterClosed().subscribe((saved) => {
      if (saved) this.refresh();
    });
  }

  protected openCreateRole(): void {
    this.openRoleDialog(null);
  }

  protected openEditRole(role: AdminRoleDetail): void {
    this.openRoleDialog(this.roles().find((r) => r.id === role.id) ?? null);
  }

  private openRoleDialog(role: AdminRoleDetail | null): void {
    if (!this.canEditRoles()) return;
    const ref = this.dialog.open(RoleFormDialogComponent, {
      data: { role, permissions: this.perms.data() },
    });
    ref.afterClosed().subscribe((saved) => {
      if (saved) this.refresh();
    });
  }

  protected confirmDeactivate(user: AdminUser): void {
    if (this.isSelf(user)) return;
    confirmDeactivation(this.dialog, this.transloco, user.fullName).subscribe((ok) => {
      if (ok) void this.setActive(user, false);
    });
  }

  /**
   * Deactivating keeps the person's records and can be undone from the snack bar. The API refuses the
   * owner and plan limits; its error interceptor explains why. Nobody can lock themselves out here.
   */
  protected async setActive(user: AdminUser, active: boolean): Promise<void> {
    if (!active && this.isSelf(user)) return;
    try {
      await this.usersService.updateUser(user.id, { active });
    } catch {
      return;
    }
    await this.refresh();
    if (!active) {
      const snack = this.snackBar.open(
        this.transloco.translate('rbacAdmin.page.deactivated', { name: user.fullName }),
        this.transloco.translate('rbacAdmin.page.undo'),
        { duration: 6000 }
      );
      snack.onAction().subscribe(() => this.setActive(user, true));
    }
  }

  protected revoke(invitation: PendingInvitation): void {
    const t = (key: string) =>
      this.transloco.translate(`rbacAdmin.page.confirmRevoke.${key}`, { email: invitation.email });
    confirmAction(this.dialog, { title: t('title'), message: t('message'), confirmLabel: t('action') }).subscribe(async (ok) => {
      if (!ok) return;
      try {
        await this.usersService.revokeInvitation(invitation.id);
      } catch {
        return;
      }
      await this.invites.load();
    });
  }

  /** `<base>.one` for a single item, `<base>.other` otherwise. */
  protected countKey(base: string, count: number): string {
    return `${base}.${count === 1 ? 'one' : 'other'}`;
  }

  protected membersLabel(count: number): string {
    return count === 0 ? 'rbacAdmin.page.count.members.none' : this.countKey('rbacAdmin.page.count.members', count);
  }

  /** Module names in the interface language; an untranslated module shows its identifier. */
  protected modulesText(modules: string[]): string {
    return modules
      .map((m) => {
        const key = `rbacAdmin.permissionModules.${m}`;
        const label = this.transloco.translate(key);
        return label === key ? m : label;
      })
      .join(', ');
  }

  protected initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? '?').slice(0, 2);
    return letters.toUpperCase();
  }

  protected date(iso: string): string {
    return new Date(iso).toLocaleDateString(this.transloco.getActiveLang() === 'en' ? 'en-US' : 'es-MX', {
      day: 'numeric',
      month: 'short',
    });
  }
}
