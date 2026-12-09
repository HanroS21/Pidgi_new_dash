import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ThemeToggle } from '../core/theme-toggle';
import { AuthService, NOTICE_KEY } from './auth.service';

const valueOf = (e: Event) => (e.target as HTMLInputElement).value;

@Component({
  selector: 'app-login',
  imports: [ThemeToggle],
  template: `
    <section class="hero">
      <div class="hero-inner">
        <img src="favicon.svg" alt="" width="72" height="72" />
        <h1>Pidgi <span>dashboard</span></h1>
        <p>Every message, every tenant, one clear view of how your traffic is performing.</p>
        <ul>
          <li>Partner and tenant totals</li>
          <li>SMS and WhatsApp delivery</li>
          <li>Package usage at a glance</li>
        </ul>
      </div>
    </section>

    <section class="panel">
      <app-theme-toggle class="theme" />
      <form (submit)="submit($event)" novalidate>
        <h2>Welcome back</h2>
        <p class="lead">Sign in to view the dashboard.</p>

        @if (notice()) {
          <div class="notice" role="status">{{ notice() }}</div>
        }
        @if (error()) {
          <div class="error" role="alert">{{ error() }}</div>
        }

        <label for="user">Username</label>
        <input id="user" name="username" autocomplete="username" autofocus
               [value]="username()" (input)="username.set(valueOf($event))" />

        <label for="pass">Password</label>
        <div class="pw">
          <input id="pass" name="password" autocomplete="current-password"
                 [type]="show() ? 'text' : 'password'"
                 [value]="password()" (input)="password.set(valueOf($event))" />
          <button type="button" class="eye" (click)="show.set(!show())" [attr.aria-pressed]="show()">
            {{ show() ? 'Hide' : 'Show' }}
          </button>
        </div>

        <button class="go" type="submit" [disabled]="busy()">
          {{ busy() ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </section>
  `,
  styles: `
    :host { display: grid; grid-template-columns: 1.1fr 1fr; min-height: 100vh; }

    .hero {
      display: grid; place-items: center; padding: 3rem; color: var(--white);
      background:
        radial-gradient(700px 380px at 100% 0, rgba(37, 99, 235, .6), transparent 70%),
        radial-gradient(500px 300px at 0 100%, rgba(122, 165, 255, .25), transparent 70%),
        linear-gradient(135deg, #061433 0%, var(--navy) 55%, var(--navy-2) 100%);
    }
    .hero-inner { max-width: 26rem; }
    .hero img { border-radius: 18px; box-shadow: 0 10px 30px rgba(0, 0, 0, .4); margin-bottom: 1.5rem; }
    .hero h1 { margin: 0 0 .75rem; font-size: 2.6rem; letter-spacing: -.02em; line-height: 1.05; }
    .hero h1 span { color: var(--blue-light); font-weight: 500; }
    .hero p { margin: 0 0 1.75rem; font-size: 1.1rem; line-height: 1.5; color: #cfdcfb; }
    .hero ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .65rem; }
    .hero li { display: flex; align-items: center; gap: .65rem; color: #e4ecff; font-weight: 500; }
    .hero li::before { content: ''; width: .55rem; height: .55rem; border-radius: 50%; background: var(--blue); box-shadow: 0 0 0 4px rgba(37, 99, 235, .3); }

    .panel { position: relative; display: grid; place-items: center; padding: 2rem; background: var(--surface); color: var(--heading); }
    .theme { position: absolute; top: 1.25rem; right: 1.25rem; }
    form { width: 100%; max-width: 22rem; display: grid; gap: .4rem; }
    h2 { margin: 0; font-size: 1.8rem; color: var(--heading); letter-spacing: -.01em; }
    .lead { margin: 0 0 1.25rem; color: var(--muted); }
    label { margin-top: .6rem; font-size: .75rem; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--heading); }

    input {
      width: 100%; padding: .75rem .9rem; font: inherit; color: var(--ink);
      background: var(--soft); border: 1.5px solid transparent; border-radius: 10px;
      transition: border-color .15s, background .15s, box-shadow .15s;
    }
    input:hover { border-color: var(--line); }
    input:focus { outline: none; background: var(--surface); border-color: var(--blue); box-shadow: 0 0 0 4px rgba(37, 99, 235, .15); }

    .pw { position: relative; }
    .pw input { padding-right: 4.5rem; }
    .eye {
      position: absolute; right: .4rem; top: 50%; transform: translateY(-50%);
      border: 0; background: transparent; color: var(--link); font: inherit; font-size: .8rem; font-weight: 700;
      padding: .35rem .6rem; border-radius: 6px; cursor: pointer;
    }
    .eye:hover { background: var(--surface); }

    .go {
      margin-top: 1.25rem; padding: .85rem 1rem; font: inherit; font-weight: 700; color: var(--white); cursor: pointer;
      border: 0; border-radius: 10px; background: linear-gradient(135deg, var(--blue), #1747b8);
      box-shadow: 0 8px 20px -8px rgba(37, 99, 235, .8); transition: transform .1s, box-shadow .15s, opacity .15s;
    }
    .go:hover:not(:disabled) { box-shadow: 0 10px 24px -8px rgba(37, 99, 235, 1); transform: translateY(-1px); }
    .go:disabled { opacity: .65; cursor: progress; }
    .go:focus-visible, .eye:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }

    .notice { margin-bottom: .5rem; padding: .7rem .9rem; border-radius: 10px; font-size: .9rem; font-weight: 600; color: var(--heading); background: var(--soft); border-left: 4px solid var(--blue); }
    .error { margin-bottom: .5rem; padding: .7rem .9rem; border-radius: 10px; font-size: .9rem; font-weight: 600; color: var(--white); background: var(--black); border-left: 4px solid var(--blue); }

    @media (max-width: 860px) {
      :host { grid-template-columns: 1fr; }
      .hero { padding: 2rem 1.5rem; }
      .hero h1 { font-size: 2rem; }
      .hero ul { display: none; }
      .hero p { margin-bottom: 0; }
    }
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly username = signal('');
  protected readonly password = signal('');
  protected readonly show = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly valueOf = valueOf;
  /** Why the person landed here, e.g. their session ran out. Shown once. */
  protected readonly notice = signal(this.takeNotice());

  private takeNotice(): string {
    try {
      const n = sessionStorage.getItem(NOTICE_KEY);
      sessionStorage.removeItem(NOTICE_KEY);
      return n === 'expired' ? 'Your session expired. Sign in again to continue.' : '';
    } catch {
      return '';
    }
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    if (!this.username().trim() || !this.password()) {
      this.error.set('Enter your username and password.');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    this.auth.login(this.username().trim(), this.password()).subscribe({
      next: () => this.router.navigateByUrl('/'),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.password.set('');
        this.error.set(
          e.status === 401 || e.status === 429
            ? (e.error?.error ?? 'Could not sign in.')
            : 'Cannot reach the server. Is the API running?',
        );
      },
    });
  }
}
