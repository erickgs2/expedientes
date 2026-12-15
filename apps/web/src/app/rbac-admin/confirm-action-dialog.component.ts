import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { Observable } from 'rxjs';

export interface ConfirmActionData {
  title: string;
  message: string;
  confirmLabel: string;
}

/** DESIGN.md: a destructive action confirms in a dialog, in warn, with Cancel focused. */
@Component({
  selector: 'app-confirm-action-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, TranslocoModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content><p>{{ data.message }}</p></mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false" cdkFocusInitial>{{ 'common.cancel' | transloco }}</button>
      <button mat-flat-button color="warn" type="button" [mat-dialog-close]="true">{{ data.confirmLabel }}</button>
    </mat-dialog-actions>
  `,
  styles: [`p { margin: 0; overflow-wrap: anywhere; }`],
})
export class ConfirmActionDialogComponent {
  protected readonly data = inject<ConfirmActionData>(MAT_DIALOG_DATA);
}

export function confirmAction(dialog: MatDialog, data: ConfirmActionData): Observable<boolean | undefined> {
  return dialog
    .open<ConfirmActionDialogComponent, ConfirmActionData, boolean>(ConfirmActionDialogComponent, {
      data,
      width: '440px',
      maxWidth: '94vw',
    })
    .afterClosed();
}

/** The one deactivation confirmation, shared by the person menu and the edit form. */
export function confirmDeactivation(
  dialog: MatDialog,
  transloco: TranslocoService,
  name: string
): Observable<boolean | undefined> {
  const t = (key: string) => transloco.translate(`rbacAdmin.page.confirmDeactivate.${key}`, { name });
  return confirmAction(dialog, { title: t('title'), message: t('message'), confirmLabel: t('action') });
}
