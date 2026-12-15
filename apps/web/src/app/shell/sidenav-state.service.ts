import { Injectable, signal } from '@angular/core';

export const SIDENAV_COLLAPSED_KEY = 'expedientes-sidenav-collapsed';

/** Whether the desktop rail is collapsed to icons. Remembered per browser when storage allows it. */
@Injectable({ providedIn: 'root' })
export class SidenavStateService {
  readonly collapsed = signal<boolean>(readStored() === 'true');

  toggle(): void {
    this.setCollapsed(!this.collapsed());
  }

  setCollapsed(collapsed: boolean): void {
    this.collapsed.set(collapsed);
    try {
      globalThis.localStorage?.setItem(SIDENAV_COLLAPSED_KEY, String(collapsed));
    } catch {
      // Private mode, a full quota or a WebView without storage: the choice lasts for this session.
    }
  }
}

function readStored(): string | null {
  try {
    return globalThis.localStorage?.getItem(SIDENAV_COLLAPSED_KEY) ?? null;
  } catch {
    return null;
  }
}
