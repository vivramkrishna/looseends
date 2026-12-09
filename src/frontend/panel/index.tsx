// Offboarding ticket panel (plan §16.2): status for everyone who can see the ticket; actions for admins.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Button, ButtonGroup, DatePicker, Inline, Label, Lozenge, SectionMessage, Spinner, Stack, Text, UserPicker } from '@forge/react';
import { router } from '@forge/bridge';
import { PRODUCT_NAME } from '../../shared/brand';
import { panelSummary } from '../../engine/explain';
import type { CaseRow } from '../../forge/store/repo';
import type { GateOverride } from '../../forge/service';
import { call } from '../console/api';

interface Found {
  case: CaseRow;
  verdict?: { value: string; reasons: Array<{ text: string }> };
  headline?: { total: number; critical: number; unknownSurfaces: number; blocking?: number };
  counts: { toFix: number; done: number; manual: number };
  override?: GateOverride;
}
interface View { admin: boolean; configured: boolean; issueKey: string; verdict?: string | null; consolePath?: string; found?: Found; suggestedLeaverId?: string }

const LOZENGE: Record<string, 'success' | 'removed' | 'moved'> = { READY: 'success', NOT_READY: 'removed', CANNOT_DETERMINE: 'moved' };
const label = (v?: string | null) => (v ? v.replace('_', ' ') : 'not scanned');
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Panel() {
  const [v, setV] = useState<View>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [leaverId, setLeaver] = useState<string>();
  const [lastDay, setLastDay] = useState<string>();
  const [note, setNote] = useState<string>();
  const load = useCallback(async () => {
    try { setV(await call<View>('panel.view')); } catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const act = async (f: () => Promise<unknown>) => {
    setBusy(true); setError(undefined);
    try { await f(); } catch (e) { setError(errText(e)); }
    await load();
    setBusy(false);
  };

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!v) return <Spinner label="Loading" />;
  if (!v.configured) return <Text>{`Not an offboarding ticket (${PRODUCT_NAME} is set up for other projects or work types).`}</Text>;
  if (!v.admin) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Text>Offboarding check:</Text>
        <Lozenge appearance={LOZENGE[v.verdict ?? ''] ?? 'default'}>{label(v.verdict)}</Lozenge>
      </Inline>
    );
  }
  const open = () => v.consolePath && router.navigate(v.consolePath);
  if (!v.found) {
    const who = leaverId ?? v.suggestedLeaverId;
    return (
      <Stack space="space.100">
        <Text>No offboarding case for this ticket yet.</Text>
        <UserPicker label="Who is leaving?" name="leaver" {...(v.suggestedLeaverId ? { defaultValue: v.suggestedLeaverId } : {})} onChange={(u: { id?: string; accountId?: string } | undefined) => setLeaver(u?.id ?? u?.accountId)} />
        <Label labelFor="lastDay">Last day (optional)</Label>
        <DatePicker id="lastDay" placeholder="Pick a date" onChange={(d: string) => setLastDay(d || undefined)} />
        <ButtonGroup>
          <Button appearance="primary" isDisabled={busy || !who} onClick={() => act(() => call('panel.start', { leaverId: who, ...(lastDay ? { lastDay } : {}) }))}>Start case</Button>
          {v.consolePath && <Button onClick={open}>Open {PRODUCT_NAME}</Button>}
        </ButtonGroup>
      </Stack>
    );
  }
  const f = v.found;
  const verdict = f.verdict?.value ?? f.case.verdict;
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Text>{f.case.leaverName}</Text>
        <Lozenge appearance={LOZENGE[verdict ?? ''] ?? 'default'} isBold>{label(verdict)}</Lozenge>
        {f.override && <Lozenge appearance="moved">gate overridden</Lozenge>}
      </Inline>
      {f.headline
        ? <Text>{panelSummary({ total: f.headline.total, blocking: f.headline.blocking ?? f.headline.total }, f.counts)}</Text>
        : <Text>Case created, scan not run yet: open it to scan.</Text>}
      {f.verdict?.reasons[0] && <Text>{f.verdict.reasons[0].text}</Text>}
      {note && <SectionMessage appearance="success"><Text>{note}</Text></SectionMessage>}
      <ButtonGroup>
        {v.consolePath && <Button appearance="primary" onClick={open}>Open in {PRODUCT_NAME}</Button>}
        <Button isDisabled={busy || !f.headline} onClick={() => act(async () => { await call('panel.comment', { caseId: f.case.id }); setNote('Summary posted as a comment.'); })}>Post summary as comment</Button>
      </ButtonGroup>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><Panel /></React.StrictMode>);
