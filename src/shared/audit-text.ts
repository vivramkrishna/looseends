// Audit text for the browser (no node imports: the console bundle loads this).
/**
 * Readable one-line text for an audit payload in the Audit tab: `key: value · key: value`, with spaces after commas
 * and colons so a long payload wraps instead of stretching the table off the page. Capped at 300 characters.
 */
export function auditDetails(payload: unknown): string {
  const loose = (v: unknown) => JSON.stringify(v)?.replace(/,(?=["\[{\d])/g, ', ').replace(/":(?=["\[{\d])/g, '": ') ?? String(v);
  const show = (v: unknown) => (typeof v === 'string' ? v : Array.isArray(v) && v.every((x) => typeof x === 'string') ? v.join(', ') : loose(v));
  const text = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? Object.entries(payload).map(([k, v]) => `${k}: ${show(v)}`).join(' · ')
    : show(payload);
  return text.slice(0, 300);
}
