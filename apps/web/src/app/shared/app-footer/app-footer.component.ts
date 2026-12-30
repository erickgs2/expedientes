import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoModule } from '@jsverse/transloco';
import { LegalDocumentDialogComponent } from '../../legal/legal-document-dialog.component';
import { LegalService } from '../../legal/legal.service';
import { GandrasLogoComponent } from './gandras-logo.component';

/**
 * Legal links and the developer's mark, at the foot of every screen. A legal document opens in a
 * dialog, so a half-filled form is never left behind; the href stays for "open in a new tab".
 */
@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [TranslocoModule, GandrasLogoComponent],
  template: `
    <footer>
      <nav [attr.aria-label]="'shell.footer.legalNav' | transloco">
        <a href="/privacidad" (click)="openLegal($event, 'privacy')">{{ 'legal.privacyNotice' | transloco }}</a>
        <a href="/terminos" (click)="openLegal($event, 'terms')">{{ 'legal.terms' | transloco }}</a>
      </nav>
      <p>
        <span>{{ 'shell.footer.developedBy' | transloco }}</span>
        <a class="maker" href="https://www.gandras.com.mx" target="_blank" rel="noopener noreferrer">
          <app-gandras-logo />
        </a>
      </p>
    </footer>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 4px 24px;
        padding: 4px max(24px, env(safe-area-inset-right)) calc(4px + env(safe-area-inset-bottom))
          max(24px, env(safe-area-inset-left));
        border-top: 1px solid var(--plate-line);
        color: var(--mat-sys-on-surface-variant);
        font-size: 12px;
      }
      nav {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 20px;
      }
      p {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
      }
      a {
        display: inline-flex;
        align-items: center;
        min-height: 28px;
        color: inherit;
      }
      .maker {
        text-decoration: none;
      }
      @media (max-width: 599.98px) {
        footer {
          flex-direction: column;
          justify-content: center;
          gap: 2px;
          text-align: center;
        }
        nav {
          justify-content: center;
        }
        p {
          flex-direction: column;
          gap: 2px;
        }
      }
      @media print {
        :host {
          display: none;
        }
      }
    `,
  ],
})
export class AppFooterComponent {
  private readonly legal = inject(LegalService);
  private readonly dialog = inject(MatDialog);

  protected async openLegal(event: MouseEvent, kind: 'privacy' | 'terms'): Promise<void> {
    // Modified clicks keep their browser meaning (new tab or window).
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    try {
      const { document: doc } = await this.legal.page(kind);
      this.dialog.open(LegalDocumentDialogComponent, {
        data: doc,
        maxWidth: 720,
        width: '92vw',
        maxHeight: '86vh',
      });
    } catch {
      window.open(kind === 'privacy' ? '/privacidad' : '/terminos', '_blank', 'noopener');
    }
  }
}
