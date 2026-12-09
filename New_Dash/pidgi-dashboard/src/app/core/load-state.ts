import { Component, ResourceRef, computed, inject, input } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { DashboardStore } from './dashboard.store';

export type ErrorKind = 'offline' | 'expired' | 'invalid' | 'server';

export interface ErrorInfo {
  kind: ErrorKind;
  title: string;
  detail: string;
}

/** Turns whatever a resource failed with into something a person can act on. */
export function describeError(err: unknown, what: string): ErrorInfo {
  // Angular wraps a thrown value in an Error and keeps the original as `cause`.
  const raw = (err as { cause?: unknown })?.cause ?? err;
  const status = (raw as { status?: number })?.status;
  const serverMessage = (raw as { error?: { error?: string } })?.error?.error;

  if (status === 401) {
    return { kind: 'expired', title: 'Your session has expired', detail: 'Sign in again to keep going.' };
  }
  if (status === 400) {
    return { kind: 'invalid', title: `The ${what} request was refused`, detail: serverMessage ?? 'That selection is not valid.' };
  }
  if (status === undefined || status === 0) {
    return {
      kind: 'offline',
      title: "Can't reach the server",
      detail: `The ${what} could not be loaded. Check that the API is running, then try again.`,
    };
  }
  return { kind: 'server', title: 'The server had a problem', detail: `The ${what} could not be loaded (error ${status}). Try again.` };
}

/**
 * Shows a loading placeholder or an error with a way forward. Renders nothing once the
 * resource has data, so a widget puts it next to its content and shows the content only
 * when `res.hasValue()`.
 */
@Component({
  selector: 'app-load-state',
  template: `
    @if (res().error()) {
      <div class="state error" role="alert">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.01" />
        </svg>
        <div>
          <b>{{ info().title }}</b>
          <p>{{ info().detail }}</p>
        </div>
        @if (info().kind === 'expired') {
          <button type="button" (click)="auth.signInAgain()">Sign in again</button>
        } @else {
          <button type="button" (click)="retry()">Try again</button>
        }
      </div>
    } @else if (!res().hasValue()) {
      <div class="state loading" role="status" aria-live="polite">
        <span class="sr">Loading {{ label() }}…</span>
        @if (variant() === 'cards') {
          <div class="cards" aria-hidden="true"><i class="sk tall"></i><i class="sk tall"></i></div>
        } @else {
          <div class="lines" aria-hidden="true"><i class="sk"></i><i class="sk w80"></i><i class="sk w60"></i></div>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .state { border-radius: 12px; }
    .error {
      display: flex; align-items: center; gap: .85rem; flex-wrap: wrap; padding: .9rem 1rem;
      color: var(--ink); background: var(--soft); border: 1px solid var(--line); border-left: 4px solid var(--ink);
    }
    .error svg { flex: none; color: var(--ink); }
    .error div { flex: 1 1 14rem; min-width: 0; }
    b { color: var(--heading); }
    p { margin: .1rem 0 0; font-size: .88rem; color: var(--muted); }
    button {
      font: inherit; font-size: .85rem; font-weight: 700; cursor: pointer; padding: .45rem .95rem; border-radius: 999px;
      color: var(--white); background: var(--blue); border: 0; transition: filter .15s;
    }
    button:hover { filter: brightness(1.1); }
    button:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }

    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .loading { padding: .25rem 0; }
    .lines { display: grid; gap: .7rem; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.25rem; }
    .sk { display: block; height: .9rem; border-radius: 8px; background: var(--soft); position: relative; overflow: hidden; }
    .sk.tall { height: 11rem; border-radius: 16px; }
    .sk.w80 { width: 80%; } .sk.w60 { width: 60%; }
    .sk::after {
      content: ''; position: absolute; inset: 0; transform: translateX(-100%);
      background: linear-gradient(90deg, transparent, rgba(127, 127, 127, .22), transparent);
      animation: shimmer 1.3s infinite;
    }
    @keyframes shimmer { to { transform: translateX(100%); } }
    @media (prefers-reduced-motion: reduce) { .sk::after { animation: none; } }
  `,
})
export class LoadState {
  protected readonly auth = inject(AuthService);
  private readonly store = inject(DashboardStore);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly res = input.required<ResourceRef<any>>();
  /** What failed or is loading, in words: "tenant breakdown". */
  readonly label = input('data');
  readonly variant = input<'lines' | 'cards'>('lines');

  /** Retries this one, and everything else that failed, so the page recovers in one click. */
  protected retry(): void {
    this.res().reload();
    this.store.retryFailed();
  }

  protected readonly info = computed(() => describeError(this.res().error(), this.label()));
}
