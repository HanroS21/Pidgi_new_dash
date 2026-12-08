import { Component, inject } from '@angular/core';
import { ThemeService } from './theme.service';

@Component({
  selector: 'app-theme-toggle',
  template: `
    <button type="button" (click)="theme.toggle()" [attr.aria-pressed]="theme.theme() === 'dark'"
            [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
            [title]="theme.theme() === 'dark' ? 'Light mode' : 'Dark mode'">
      @if (theme.theme() === 'dark') {
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      } @else {
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      }
    </button>
  `,
  styles: `
    button {
      display: grid; place-items: center; width: 2.4rem; height: 2.4rem; padding: 0; cursor: pointer;
      color: inherit; background: transparent; border: 1px solid currentColor; border-radius: 10px; opacity: .85;
      transition: opacity .15s, background .15s;
    }
    button:hover { opacity: 1; background: rgba(127, 127, 127, .18); }
    button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  `,
})
export class ThemeToggle {
  protected readonly theme = inject(ThemeService);
}
