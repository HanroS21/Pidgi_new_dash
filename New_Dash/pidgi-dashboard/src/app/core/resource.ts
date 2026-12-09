import { Resource } from '@angular/core';

/**
 * Reads a resource's value without ever throwing.
 *
 * Angular's `resource.value()` THROWS while the resource is in an error state, so a failed API
 * call would break every computed that reads it. `hasValue()` is false while loading, idle or
 * failed, so this returns the fallback in those cases and the real value otherwise.
 */
export function valueOr<T, F>(res: Resource<T>, fallback: F): Exclude<T, undefined> | F {
  return res.hasValue() ? (res.value() as Exclude<T, undefined>) : fallback;
}
