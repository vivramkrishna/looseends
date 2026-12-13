import { describe, expect, it } from 'vitest';
import { auditDetails } from '../../src/shared/audit-text';

describe('auditDetails (Audit tab text)', () => {
  it('lists keys with spaces so long payloads wrap instead of widening the table', () => {
    const text = auditDetails({ verdict: 'READY', was: 'NOT_READY', coverage: ['C1:partial', 'C2:complete'] });
    expect(text).toBe('verdict: READY · was: NOT_READY · coverage: C1:partial, C2:complete');
  });

  it('caps the text and shows non-objects as they are', () => {
    expect(auditDetails({ s: 'x'.repeat(500) })).toHaveLength(300);
    expect(auditDetails({})).toBe('');
    expect(auditDetails('note')).toBe('note');
    expect(auditDetails({ n: { a: 1, b: [2, 3] } })).toBe('n: {"a": 1, "b": [2, 3]}');
  });
});
