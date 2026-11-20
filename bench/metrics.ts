export interface Rate { k: number; n: number }

export function wilson({ k, n }: Rate): [number, number] | undefined {
  if (n === 0) return undefined;
  const p = k / n;
  const z = 1.96;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

export function value(r: Rate): number | undefined {
  return r.n === 0 ? undefined : r.k / r.n;
}

export function fmt(r: Rate, withCi = true): string {
  if (r.n === 0) return 'n/a';
  const ci = wilson(r)!;
  return `${(r.k / r.n).toFixed(3)} (${r.k}/${r.n})${withCi ? ` [${ci[0].toFixed(3)}–${ci[1].toFixed(3)}]` : ''}`;
}

export function add(a: Rate, b: Rate): Rate {
  return { k: a.k + b.k, n: a.n + b.n };
}

export const zero = (): Rate => ({ k: 0, n: 0 });
