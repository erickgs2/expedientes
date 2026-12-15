import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The MedCloud mark: a lotus rising from a cloud, its rose dot the point a practitioner places on a face map. */
@Component({
  selector: 'app-brand-mark',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 34C14 36 6 31 6 22C14 22 21 27 24 34Z" />
      <path d="M24 34C34 36 42 31 42 22C34 22 27 27 24 34Z" />
      <path d="M24 34C15 30 10 22 13 14C21 17 25 25 24 34Z" />
      <path d="M24 34C33 30 38 22 35 14C27 17 23 25 24 34Z" />
      <path d="M6 39c0 4 4 6 8 5.5 3-.4 4-1.5 10-1.5s7 1.1 10 1.5c4 .5 8-1.5 8-5.5" />
      <path class="accent" d="M24 34C17 28 17 16 24 9.5C31 16 31 28 24 34Z" />
      <circle class="dot" cx="24" cy="6.6" r="2.3" />
    </svg>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        flex: none;
        width: 28px;
        height: 28px;
      }
      svg {
        width: 100%;
        height: 100%;
        fill: none;
        stroke: color-mix(in srgb, var(--mat-sys-secondary) 60%, var(--mat-sys-surface));
        stroke-width: 2.4;
        stroke-linejoin: round;
        stroke-linecap: round;
      }
      .accent {
        stroke: color-mix(in srgb, var(--plate-mark) 55%, var(--mat-sys-surface));
        stroke-width: 2.6;
      }
      .dot {
        fill: var(--plate-mark);
        stroke: none;
      }
    `,
  ],
})
export class BrandMarkComponent {}
