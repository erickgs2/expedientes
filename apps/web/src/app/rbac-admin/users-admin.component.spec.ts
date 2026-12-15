import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { OverlayContainer } from '@angular/cdk/overlay';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject, of } from 'rxjs';
import type { PendingInvitation } from '@expedientes/shared-types';
import { AuthService } from '../auth/auth.service';
import { appRoutes } from '../app.routes';
import { ConfirmActionDialogComponent, UsersAdminComponent } from './users-admin.component';
import { AdminUser, UsersService } from './users/users.service';
import { AdminRoleDetail, RolesService } from './roles/roles.service';
import { RoleFormDialogComponent } from './roles/role-form-dialog.component';
import { InviteUserDialogComponent } from './users/invite-user-dialog.component';
import { UserFormDialogComponent } from './users/user-form-dialog.component';

const ROLES: AdminRoleDetail[] = [
  { id: 'r-med', name: 'Médica', permissions: ['patients:view', 'patients:edit', 'appointments:view'] },
  { id: 'r-rec', name: 'Recepción', permissions: ['appointments:view'] },
  { id: 'r-empty', name: 'Auditoría', permissions: [] },
];

const USERS: AdminUser[] = [
  { id: 'u1', email: 'ana@lotus.mx', fullName: 'Ana Ruiz', language: 'es', active: true, roleId: 'r-med', roleName: 'Médica' },
  { id: 'u2', email: 'beto@lotus.mx', fullName: 'Beto Soto', language: 'es', active: false, roleId: 'r-rec', roleName: 'Recepción' },
  { id: 'u3', email: 'carla@lotus.mx', fullName: 'Carla Peña', language: 'es', active: true, roleId: 'r-rec', roleName: 'Recepción' },
];

const INVITATIONS: PendingInvitation[] = [
  {
    id: 'i1',
    email: 'nuevo@lotus.mx',
    roleId: 'r-med',
    roleName: 'Médica',
    invitedByName: 'Ana Ruiz',
    createdAt: '2026-12-01T00:00:00.000Z',
    expiresAt: '2026-12-08T00:00:00.000Z',
  },
];

const ALL = ['rbac-admin:view', 'rbac-admin:create', 'rbac-admin:edit'];

interface SetupOptions {
  /** The signed-in user's id. */
  me?: string;
  /** What the confirmation dialog answers. */
  confirm?: boolean;
  /** What the edit/create dialogs answer (true = saved). */
  saved?: boolean;
}

function setup(permissions: string[], { me = 'u-admin', confirm = true, saved = false }: SetupOptions = {}) {
  const usersService = {
    listUsers: vi.fn(async () => USERS),
    listInvitations: vi.fn(async () => INVITATIONS),
    updateUser: vi.fn(async () => undefined),
    revokeInvitation: vi.fn(async () => undefined),
  };
  const rolesService = {
    listRoles: vi.fn(async () => ROLES),
    listPermissions: vi.fn(async () => [{ id: 'p1', module: 'patients', action: 'view' }]),
  };
  const dialog = {
    open: vi.fn((component: unknown) => ({
      afterClosed: () => of(component === ConfirmActionDialogComponent ? confirm : saved),
    })),
    openDialogs: [],
  };
  const undo = new Subject<void>();
  const snackBar = { open: vi.fn(() => ({ onAction: () => undo })) };
  TestBed.configureTestingModule({
    imports: [
      UsersAdminComponent,
      TranslocoTestingModule.forRoot({
        langs: { es: {} },
        translocoConfig: { availableLangs: ['es'], defaultLang: 'es' },
      }),
    ],
    providers: [
      provideNoopAnimations(),
      { provide: UsersService, useValue: usersService },
      { provide: RolesService, useValue: rolesService },
      {
        provide: AuthService,
        useValue: {
          currentUser: signal({ id: me }),
          hasPermission: (m: string, a: string) => permissions.includes(`${m}:${a}`),
        },
      },
    ],
  });
  TestBed.overrideProvider(MatDialog, { useValue: dialog });
  TestBed.overrideProvider(MatSnackBar, { useValue: snackBar });
  return { usersService, rolesService, dialog, snackBar, undo };
}

async function render() {
  const fixture = TestBed.createComponent(UsersAdminComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const names = (el: HTMLElement) =>
  Array.from(el.querySelectorAll('.people li.person:not(.invitation) .name')).map((n) => n.textContent?.trim());

/** Opens the ⋮ menu of the person at `index` and returns its items (rendered in the overlay). */
async function openMenu(fixture: Awaited<ReturnType<typeof render>>['fixture'], index: number) {
  const el = fixture.nativeElement as HTMLElement;
  el.querySelectorAll<HTMLButtonElement>('.user-menu')[index].click();
  fixture.detectChanges();
  await fixture.whenStable();
  const overlay = TestBed.inject(OverlayContainer).getContainerElement();
  return Array.from(overlay.querySelectorAll<HTMLButtonElement>('[mat-menu-item]'));
}

const byText = (items: HTMLButtonElement[], text: string) => items.find((b) => b.textContent?.includes(text));

describe('UsersAdminComponent', () => {
  it('shows people, pending invitations and roles on one screen', async () => {
    setup(['rbac-admin:view']);
    const { el } = await render();
    // Active people first, then the inactive.
    expect(names(el)).toEqual(['Ana Ruiz', 'Carla Peña', 'Beto Soto']);
    expect(el.querySelector('.person.inactive .name')?.textContent?.trim()).toBe('Beto Soto');
    expect(el.querySelector('.invitation .name')?.textContent?.trim()).toBe('nuevo@lotus.mx');
    const roleNames = Array.from(el.querySelectorAll('.roles .role-pick .name')).map((n) => n.textContent?.trim());
    expect(roleNames).toEqual(['Médica', 'Recepción', 'Auditoría']);
  });

  it('shows how many people hold each role', async () => {
    setup(['rbac-admin:view']);
    const { el } = await render();
    const metas = Array.from(el.querySelectorAll('.roles .role-pick .sub')).map((m) => m.textContent?.replace(/\s+/g, ' ').trim());
    expect(metas[0]).toContain('rbacAdmin.page.count.members.one');
    expect(metas[1]).toContain('rbacAdmin.page.count.members.other');
    expect(metas[2]).toContain('rbacAdmin.page.count.members.none');
  });

  it('narrows people and invitations to the chosen role, and clears the filter', async () => {
    setup(['rbac-admin:view']);
    const { fixture, el } = await render();
    const pick = el.querySelectorAll<HTMLButtonElement>('.roles .role-pick')[1];
    pick.click();
    fixture.detectChanges();
    expect(pick.getAttribute('aria-pressed')).toBe('true');
    expect(names(el)).toEqual(['Carla Peña', 'Beto Soto']);
    expect(el.querySelector('.invitation')).toBeNull();

    el.querySelector<HTMLButtonElement>('.filter-chip')?.click();
    fixture.detectChanges();
    expect(names(el)).toEqual(['Ana Ruiz', 'Carla Peña', 'Beto Soto']);
    expect(el.querySelector('.filter-chip')).toBeNull();
  });

  it('says so when nobody holds the chosen role', async () => {
    setup(['rbac-admin:view']);
    const { fixture, el } = await render();
    el.querySelectorAll<HTMLButtonElement>('.roles .role-pick')[2].click();
    fixture.detectChanges();
    expect(names(el)).toEqual([]);
    expect(el.querySelector('.empty')?.textContent).toContain('rbacAdmin.page.emptyRole');
  });

  it('hides every change for someone who may only look', async () => {
    setup(['rbac-admin:view']);
    const { el } = await render();
    expect(el.querySelector('.page-actions')).toBeNull();
    expect(el.querySelector('.role-edit')).toBeNull();
    expect(el.querySelector('.person .act button')).toBeNull();
  });

  describe('focus', () => {
    it('takes the focus to the list when a role is chosen below it (single column)', async () => {
      setup(['rbac-admin:view']);
      const { fixture, el } = await render();
      const heading = el.querySelector<HTMLElement>('#people-title') as HTMLElement;
      heading.getBoundingClientRect = () => ({ top: -400 }) as DOMRect;
      heading.scrollIntoView = vi.fn();
      const pick = el.querySelectorAll<HTMLButtonElement>('.roles .role-pick')[1];
      pick.focus();
      pick.click();
      fixture.detectChanges();
      expect(heading.scrollIntoView).toHaveBeenCalled();
      expect(document.activeElement).toBe(heading);
    });

    it('leaves the focus on the role when the list is already in view (side by side)', async () => {
      setup(['rbac-admin:view']);
      const { fixture, el } = await render();
      const heading = el.querySelector<HTMLElement>('#people-title') as HTMLElement;
      heading.getBoundingClientRect = () => ({ top: 80 }) as DOMRect;
      const pick = el.querySelectorAll<HTMLButtonElement>('.roles .role-pick')[1];
      pick.focus();
      pick.click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(pick);
    });

    it('moves the focus to the heading when the filter chip removes itself', async () => {
      setup(['rbac-admin:view']);
      const { fixture, el } = await render();
      el.querySelectorAll<HTMLButtonElement>('.roles .role-pick')[1].click();
      fixture.detectChanges();
      const chip = el.querySelector<HTMLButtonElement>('.filter-chip') as HTMLButtonElement;
      chip.focus();
      chip.click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(el.querySelector('#people-title'));
    });
  });

  describe('roles and invitations', () => {
    it('opens the role dialog to create and to edit a role', async () => {
      const { dialog } = setup(ALL);
      const { el } = await render();
      byText(Array.from(el.querySelectorAll<HTMLButtonElement>('.page-actions button')), 'rbacAdmin.roles.new')?.click();
      expect(dialog.open).toHaveBeenCalledWith(RoleFormDialogComponent, {
        data: { role: null, permissions: [{ id: 'p1', module: 'patients', action: 'view' }] },
      });
      el.querySelector<HTMLButtonElement>('.role-edit')?.click();
      expect(dialog.open).toHaveBeenLastCalledWith(RoleFormDialogComponent, expect.objectContaining({
        data: expect.objectContaining({ role: ROLES[0] }),
      }));
    });

    it('invites with the chosen role already selected', async () => {
      const { dialog } = setup(['rbac-admin:view', 'rbac-admin:create']);
      const { fixture, el } = await render();
      el.querySelectorAll<HTMLButtonElement>('.roles .role-pick')[1].click();
      fixture.detectChanges();
      byText(Array.from(el.querySelectorAll<HTMLButtonElement>('.page-actions button')), 'rbacAdmin.invitations.invite')?.click();
      expect(dialog.open).toHaveBeenCalledWith(InviteUserDialogComponent, {
        data: { roles: ROLES, roleId: 'r-rec' },
        maxWidth: 440,
      });
    });

    it('revokes a pending invitation only after confirming', async () => {
      const { usersService, dialog } = setup(['rbac-admin:view', 'rbac-admin:create']);
      const { el } = await render();
      el.querySelector<HTMLButtonElement>('.invitation .revoke')?.click();
      expect(dialog.open).toHaveBeenCalledWith(ConfirmActionDialogComponent, expect.objectContaining({
        data: expect.objectContaining({ confirmLabel: 'rbacAdmin.page.confirmRevoke.action' }),
      }));
      await vi.waitFor(() => expect(usersService.revokeInvitation).toHaveBeenCalledWith('i1'));
    });

    it('keeps the invitation when the confirmation is cancelled', async () => {
      const { usersService } = setup(['rbac-admin:view', 'rbac-admin:create'], { confirm: false });
      const { fixture, el } = await render();
      el.querySelector<HTMLButtonElement>('.invitation .revoke')?.click();
      await fixture.whenStable();
      expect(usersService.revokeInvitation).not.toHaveBeenCalled();
    });
  });

  describe('person menu', () => {
    it('offers edit and deactivate, and edits with the current data and roles', async () => {
      const { dialog } = setup(ALL);
      const { fixture } = await render();
      const items = await openMenu(fixture, 1); // Carla, active
      expect(items.map((i) => i.textContent?.trim())).toEqual([
        expect.stringContaining('common.edit'),
        expect.stringContaining('rbacAdmin.page.deactivate'),
      ]);
      byText(items, 'common.edit')?.click();
      expect(dialog.open).toHaveBeenCalledWith(UserFormDialogComponent, { data: { user: USERS[2], roles: ROLES } });
    });

    it('offers reactivation for an inactive person', async () => {
      const { usersService } = setup(ALL);
      const { fixture } = await render();
      const items = await openMenu(fixture, 2); // Beto, inactive
      byText(items, 'rbacAdmin.page.reactivate')?.click();
      await vi.waitFor(() => expect(usersService.updateUser).toHaveBeenCalledWith('u2', { active: true }));
    });

    it('deactivates after confirming, and Undo reactivates', async () => {
      const { usersService, dialog, snackBar, undo } = setup(ALL);
      const { fixture } = await render();
      const items = await openMenu(fixture, 1);
      byText(items, 'rbacAdmin.page.deactivate')?.click();
      expect(dialog.open).toHaveBeenCalledWith(ConfirmActionDialogComponent, expect.objectContaining({
        data: expect.objectContaining({ title: 'rbacAdmin.page.confirmDeactivate.title' }),
      }));
      await vi.waitFor(() => expect(snackBar.open).toHaveBeenCalled());
      expect(usersService.updateUser).toHaveBeenCalledWith('u3', { active: false });
      expect(snackBar.open).toHaveBeenCalledWith('rbacAdmin.page.deactivated', 'rbacAdmin.page.undo', { duration: 6000 });

      undo.next();
      await vi.waitFor(() => expect(usersService.updateUser).toHaveBeenLastCalledWith('u3', { active: true }));
    });

    it('does nothing when the deactivation is cancelled', async () => {
      const { usersService } = setup(ALL, { confirm: false });
      const { fixture } = await render();
      byText(await openMenu(fixture, 1), 'rbacAdmin.page.deactivate')?.click();
      await fixture.whenStable();
      expect(usersService.updateUser).not.toHaveBeenCalled();
    });

    it('never lets the signed-in admin deactivate themselves', async () => {
      const { usersService, dialog } = setup(ALL, { me: 'u1' });
      const { fixture, el } = await render();
      expect(el.querySelectorAll('.user-menu')[0].getAttribute('aria-description')).toBe('rbacAdmin.page.selfDeactivate');
      const items = await openMenu(fixture, 0); // Ana, the signed-in user
      const deactivate = byText(items, 'rbacAdmin.page.deactivate') as HTMLButtonElement;
      expect(deactivate.disabled).toBe(true);
      expect(deactivate.getAttribute('aria-label')).toBe('rbacAdmin.page.selfDeactivateLabel');
      deactivate.click();

      // Even called directly, the component refuses.
      const component = fixture.componentInstance as unknown as { setActive(u: AdminUser, a: boolean): Promise<void> };
      await component.setActive(USERS[0], false);
      expect(usersService.updateUser).not.toHaveBeenCalled();
      expect(dialog.open).not.toHaveBeenCalled();
    });
  });

  describe('loading', () => {
    it('loads each section on its own: failed invitations leave people and roles usable', async () => {
      const { usersService } = setup(ALL);
      usersService.listInvitations.mockRejectedValueOnce(new Error('offline'));
      const { fixture, el } = await render();
      expect(names(el)).toEqual(['Ana Ruiz', 'Carla Peña', 'Beto Soto']);
      expect(el.querySelectorAll('.roles .role-pick')).toHaveLength(3);
      expect(el.querySelector<HTMLButtonElement>('.role-edit')?.disabled).toBe(false);
      const error = el.querySelector('.people .load-error');
      expect(error?.textContent).toContain('rbacAdmin.page.invitationsError');

      error?.querySelector('button')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.querySelector('.load-error')).toBeNull();
      expect(el.querySelector('.invitation .name')?.textContent?.trim()).toBe('nuevo@lotus.mx');
    });

    it('shows a roles error with its own retry, and blocks role and invite actions meanwhile', async () => {
      const { rolesService } = setup(ALL);
      rolesService.listRoles.mockRejectedValueOnce(new Error('offline'));
      const { fixture, el } = await render();
      expect(names(el)).toEqual(['Ana Ruiz', 'Carla Peña', 'Beto Soto']);
      expect(el.querySelector('.roles .load-error')?.textContent).toContain('rbacAdmin.page.rolesError');
      expect(Array.from(el.querySelectorAll<HTMLButtonElement>('.page-actions button')).every((b) => b.disabled)).toBe(true);

      el.querySelector<HTMLButtonElement>('.roles .load-error button')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.querySelectorAll('.roles .role-pick')).toHaveLength(3);
    });

    it('does not keep stale people after a failed reload, and blocks editing until a retry works', async () => {
      const { usersService, dialog } = setup(ALL, { saved: true });
      const { fixture, el } = await render();
      usersService.listUsers.mockRejectedValueOnce(new Error('offline'));
      byText(await openMenu(fixture, 0), 'common.edit')?.click(); // saves, then the reload fails
      await fixture.whenStable();
      fixture.detectChanges();

      expect(names(el)).toEqual([]);
      expect(el.querySelector('.people .load-error')?.textContent).toContain('rbacAdmin.page.peopleError');
      const component = fixture.componentInstance as unknown as { openEdit(u: AdminUser): void };
      dialog.open.mockClear();
      component.openEdit(USERS[0]);
      expect(dialog.open).not.toHaveBeenCalled();

      el.querySelector<HTMLButtonElement>('.people .load-error button')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(names(el)).toEqual(['Ana Ruiz', 'Carla Peña', 'Beto Soto']);
    });

    it('shows the loading state, not the old rows, while a retry is on its way', async () => {
      const { usersService } = setup(ALL, { saved: true });
      const { fixture, el } = await render();
      usersService.listUsers.mockRejectedValueOnce(new Error('offline'));
      byText(await openMenu(fixture, 0), 'common.edit')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.querySelector('.people .load-error')).not.toBeNull();

      let resolve!: (users: AdminUser[]) => void;
      usersService.listUsers.mockImplementationOnce(() => new Promise<AdminUser[]>((r) => (resolve = r)));
      el.querySelector<HTMLButtonElement>('.people .load-error button')?.click();
      fixture.detectChanges();

      // In between: skeletons, no stale names, no error, no counts, and editing stays shut.
      expect(el.querySelector('.people .load-error')).toBeNull();
      expect(el.querySelectorAll('.people .skeleton').length).toBeGreaterThan(0);
      expect(names(el)).toEqual([]);
      expect(el.querySelector('.people')?.getAttribute('aria-busy')).toBe('true');
      expect(el.querySelector('.summary')?.textContent).not.toContain('rbacAdmin.page.count.people');
      expect(el.querySelector('.roles .role-pick .sub')?.textContent).not.toContain('rbacAdmin.page.count.members');

      resolve(USERS);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.querySelector('.people .skeleton')).toBeNull();
      expect(names(el)).toEqual(['Ana Ruiz', 'Carla Peña', 'Beto Soto']);
    });

    it('loads permissions on their own: if they fail, roles still list and filter, only role editing waits', async () => {
      const { rolesService, dialog } = setup(ALL);
      rolesService.listPermissions.mockRejectedValueOnce(new Error('offline'));
      const { fixture, el } = await render();

      expect(el.querySelectorAll('.roles .role-pick')).toHaveLength(3);
      expect(el.querySelector('.roles .load-error')?.textContent).toContain('rbacAdmin.page.permissionsError');
      expect(el.querySelector('.roles .load-error')?.textContent).not.toContain('rbacAdmin.page.rolesError');
      const actions = Array.from(el.querySelectorAll<HTMLButtonElement>('.page-actions button'));
      expect(byText(actions, 'rbacAdmin.roles.new')?.disabled).toBe(true);
      expect(byText(actions, 'rbacAdmin.invitations.invite')?.disabled).toBe(false);
      expect(el.querySelector<HTMLButtonElement>('.role-edit')?.disabled).toBe(true);

      // Filtering by role still works.
      el.querySelectorAll<HTMLButtonElement>('.roles .role-pick')[1].click();
      fixture.detectChanges();
      expect(names(el)).toEqual(['Carla Peña', 'Beto Soto']);

      // And people can still be edited with the roles to choose from.
      byText(await openMenu(fixture, 0), 'common.edit')?.click();
      expect(dialog.open).toHaveBeenCalledWith(UserFormDialogComponent, expect.anything());

      el.querySelector<HTMLButtonElement>('.roles .load-error button')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.querySelector('.roles .load-error')).toBeNull();
      expect(el.querySelector<HTMLButtonElement>('.role-edit')?.disabled).toBe(false);
    });
  });
});

describe('UserFormDialogComponent', () => {
  function setupDialog(user: AdminUser, { me = 'u-admin', confirm = true } = {}) {
    const usersService = { updateUser: vi.fn(async () => undefined) };
    const dialogRef = { close: vi.fn() };
    const dialog = { open: vi.fn(() => ({ afterClosed: () => of(confirm) })) };
    TestBed.configureTestingModule({
      imports: [
        UserFormDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: { es: {} },
          translocoConfig: { availableLangs: ['es'], defaultLang: 'es' },
        }),
      ],
      providers: [
        provideNoopAnimations(),
        { provide: UsersService, useValue: usersService },
        { provide: MAT_DIALOG_DATA, useValue: { user, roles: ROLES } },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: AuthService, useValue: { currentUser: signal({ id: me }) } },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: dialog });
    const fixture = TestBed.createComponent(UserFormDialogComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const save = () => byText(Array.from(el.querySelectorAll<HTMLButtonElement>('button')), 'common.save') as HTMLButtonElement;
    return { fixture, el, usersService, dialogRef, dialog, save };
  }

  /** The text of every element the control's aria-describedby points to. */
  const description = (control: Element | null) =>
    (control?.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent?.trim())
      .join(' ');

  it('locks the role and the access of the signed-in user, and says why', async () => {
    const { fixture, el, usersService, dialog, save } = setupDialog(USERS[0], { me: 'u1' });
    const checkbox = el.querySelector<HTMLInputElement>('mat-checkbox input') as HTMLInputElement;
    const select = el.querySelector('mat-select[formcontrolname="roleId"]');
    expect(checkbox.disabled).toBe(true);
    expect(select?.getAttribute('aria-disabled')).toBe('true');
    expect(description(checkbox)).toContain('rbacAdmin.users.form.selfLockedActive');
    expect(description(select)).toContain('rbacAdmin.users.form.selfLockedRole');

    // Saving the rest of the form never sends a role or an access change.
    save().click();
    await fixture.whenStable();
    expect(dialog.open).not.toHaveBeenCalled();
    expect(usersService.updateUser).toHaveBeenCalledWith('u1', expect.objectContaining({ fullName: 'Ana Ruiz' }));
    const sent = (usersService.updateUser.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    expect(sent['active']).toBeUndefined();
    expect(sent['roleId']).toBeUndefined();
  });

  it('leaves role and access editable for someone else, with no lock message', () => {
    const { el } = setupDialog(USERS[2]);
    expect(el.querySelector<HTMLInputElement>('mat-checkbox input')?.disabled).toBe(false);
    expect(el.querySelector('mat-select[formcontrolname="roleId"]')?.getAttribute('aria-disabled')).toBe('false');
    expect(el.textContent).not.toContain('selfLocked');
  });

  it('asks the same confirmation as the menu before deactivating', async () => {
    const { fixture, el, usersService, dialog, dialogRef, save } = setupDialog(USERS[2]);
    el.querySelector<HTMLInputElement>('mat-checkbox input')?.click();
    fixture.detectChanges();
    save().click();
    await vi.waitFor(() => expect(usersService.updateUser).toHaveBeenCalled());
    expect(dialog.open).toHaveBeenCalledWith(ConfirmActionDialogComponent, expect.objectContaining({
      data: {
        title: 'rbacAdmin.page.confirmDeactivate.title',
        message: 'rbacAdmin.page.confirmDeactivate.message',
        confirmLabel: 'rbacAdmin.page.confirmDeactivate.action',
      },
    }));
    expect(usersService.updateUser).toHaveBeenCalledWith('u3', expect.objectContaining({ active: false }));
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('keeps the person active and the form open when the confirmation is cancelled', async () => {
    const { fixture, el, usersService, dialog, dialogRef, save } = setupDialog(USERS[2], { confirm: false });
    el.querySelector<HTMLInputElement>('mat-checkbox input')?.click();
    fixture.detectChanges();
    save().click();
    await fixture.whenStable();
    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(usersService.updateUser).not.toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('saves without asking when access is not being turned off', async () => {
    const { fixture, usersService, dialog, save } = setupDialog(USERS[2]);
    save().click();
    await fixture.whenStable();
    expect(dialog.open).not.toHaveBeenCalled();
    expect(usersService.updateUser).toHaveBeenCalledWith('u3', expect.objectContaining({ active: true }));
  });
});

describe('admin/roles', () => {
  function routerWith(user: { id: string } | null, permissions: string[]) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(user),
            restoreSession: vi.fn(async () => undefined),
            hasPermission: (m: string, a: string) => permissions.includes(`${m}:${a}`),
          },
        },
      ],
    });
    return TestBed.inject(Router);
  }

  it('keeps the old link as a redirect to the unified users screen', () => {
    expect(appRoutes.find((r) => r.path === 'admin/roles')).toEqual(
      expect.objectContaining({ redirectTo: 'admin/users', pathMatch: 'full' })
    );
  });

  it('lands on /admin/users through the real guards for someone allowed', async () => {
    const router = routerWith({ id: 'u1' }, ['rbac-admin:view']);
    await router.navigateByUrl('/admin/roles');
    expect(router.url).toBe('/admin/users');
  });

  it('applies the same permission as /admin/users: without it, back to patients', async () => {
    const router = routerWith({ id: 'u1' }, ['patients:view']);
    await router.navigateByUrl('/admin/roles');
    expect(router.url).toBe('/pacientes');
  });

  it('sends a signed-out visitor to the login', async () => {
    const router = routerWith(null, []);
    await router.navigateByUrl('/admin/roles');
    expect(router.url).toBe('/login');
  });
});
