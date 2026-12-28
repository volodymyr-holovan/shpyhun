/** Something dear that not every start needs (a dictionary of the browser, a long pattern): made at its first use. */
export function once<T>(make: () => T): () => T {
  let made: { v: T } | null = null;
  return () => (made ??= { v: make() }).v;
}
