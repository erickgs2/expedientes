import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LegalService } from '../../legal/legal.service';
import { AppFooterComponent } from './app-footer.component';

describe('AppFooterComponent', () => {
  const doc = { version: '1', body: '', effectiveFrom: '2026-01-01' };
  const page = vi.fn().mockResolvedValue({ document: doc, versions: [] });
  const open = vi.fn();

  function render(): HTMLElement {
    TestBed.configureTestingModule({
      imports: [AppFooterComponent, TranslocoTestingModule.forRoot({ langs: { es: {} } })],
      providers: [{ provide: LegalService, useValue: { page } }],
    }).overrideProvider(MatDialog, { useValue: { open } });
    const fixture = TestBed.createComponent(AppFooterComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('links the Gandras mark to its site in a new tab', () => {
    const link = render().querySelector<HTMLAnchorElement>('a.maker');
    expect(link?.getAttribute('href')).toBe('https://www.gandras.com.mx');
    expect(link?.target).toBe('_blank');
    expect(link?.rel).toContain('noopener');
    expect(link?.querySelector('svg')?.getAttribute('aria-label')).toBe('Gandras');
  });

  it('opens a legal document in a dialog without leaving the page', async () => {
    const link = render().querySelector<HTMLAnchorElement>('a[href="/terminos"]');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link?.dispatchEvent(click);
    await Promise.resolve();
    await Promise.resolve();
    expect(click.defaultPrevented).toBe(true);
    expect(page).toHaveBeenCalledWith('terms');
    expect(open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ data: doc }));
  });
});
