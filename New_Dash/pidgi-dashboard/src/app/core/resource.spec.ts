import { Injector, runInInjectionContext } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { valueOr } from './resource';

const make = <T>(stream: () => Observable<T>) =>
  runInInjectionContext(TestBed.inject(Injector), () => rxResource({ stream }));

describe('valueOr', () => {
  it('returns the value once loaded', async () => {
    const res = make(() => of([1, 2, 3]));
    await new Promise((r) => setTimeout(r));
    expect(valueOr(res, [])).toEqual([1, 2, 3]);
  });

  it('returns the fallback while loading', () => {
    expect(valueOr(make(() => NEVER), ['fallback'])).toEqual(['fallback']);
  });

  it('returns the fallback instead of THROWING when the resource has failed', async () => {
    const res = make(() => throwError(() => new Error('boom')));
    await new Promise((r) => setTimeout(r));
    expect(res.error()).toBeTruthy();
    // This is exactly what a bare res.value() does in an error state:
    expect(() => res.value()).toThrow();
    expect(valueOr(res, [])).toEqual([]);
  });
});
