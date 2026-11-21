// Incoming handovers (plan §16.3): what is planned to move to you when someone leaves. Accept, or decline
// with a reason (it goes back to the admin). Only your own items, only in announced cases.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, DynamicTable, EmptyState, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text, Textfield,
} from '@forge/react';
import { PRODUCT_NAME } from '../../shared/brand';
import type { IncomingCase } from '../../forge/service';
import { call } from '../console/api';

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Incoming() {
  const [cases, setCases] = useState<IncomingCase[]>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [declining, setDeclining] = useState<{ caseId: string; rowKey: string; reason: string }>();
  const load = useCallback(async () => {
    try { setCases((await call<{ cases: IncomingCase[] }>('incoming.view')).cases); } catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const respond = async (caseId: string, rowKey: string, state: 'accepted' | 'declined', reason?: string) => {
    setBusy(rowKey); setError(undefined);
    try { await call('incoming.respond', { caseId, rowKey, state, ...(reason ? { reason } : {}) }); setDeclining(undefined); } catch (e) { setError(errText(e)); }
    await load();
    setBusy(undefined);
  };

  if (!cases && !error) return <Spinner label="Loading your handovers" />;
  return (
    <Stack space="space.300">
      <Text>{`When someone leaves, ${PRODUCT_NAME} plans who takes over what they owned. These items are planned for you. Accept them, or decline with a reason and the admin will pick someone else.`}</Text>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {cases?.length === 0 && <EmptyState header="Nothing is coming your way" description="When an admin plans a handover to you, it shows up here." />}
      {(cases ?? []).map((c) => (
        <Stack key={c.caseId} space="space.100">
          <Heading as="h3">{`From ${c.leaverName}${c.lastDay ? ` (last day ${c.lastDay})` : ''}`}</Heading>
          <DynamicTable
            head={{ cells: [{ key: 'o', content: 'What' }, { key: 'k', content: 'You will' }, { key: 'w', content: 'Why you' }, { key: 'a', content: '' }] }}
            rows={c.items.map((it) => ({
              key: it.rowKey,
              cells: [
                { key: 'o', content: <Link href={it.url} openNewTab>{it.title}</Link> },
                { key: 'k', content: it.kind === 'TRANSFER' ? 'own it' : 'get a walkthrough' },
                { key: 'w', content: <Text>{it.why.length > 0 ? it.why.join('; ') : 'chosen by the admin'}</Text> },
                {
                  key: 'a',
                  content: it.answer
                    ? <Inline space="space.050" alignBlock="center"><Lozenge appearance={it.answer.state === 'accepted' ? 'success' : 'removed'}>{it.answer.state}</Lozenge>{it.answer.state === 'declined' && <Button appearance="subtle" isDisabled={!!busy} onClick={() => respond(c.caseId, it.rowKey, 'accepted')}>Accept instead</Button>}</Inline>
                    : declining?.rowKey === it.rowKey && declining.caseId === c.caseId
                      ? (
                        <Inline space="space.050">
                          <Textfield placeholder="Why? (the admin sees this)" onChange={(e) => { const t = e.target.value; setDeclining((d) => (d ? { ...d, reason: t } : d)); }} />
                          <Button isDisabled={!!busy || !declining.reason.trim()} onClick={() => respond(c.caseId, it.rowKey, 'declined', declining.reason)}>Decline</Button>
                          <Button appearance="subtle" onClick={() => setDeclining(undefined)}>Cancel</Button>
                        </Inline>
                      )
                      : (
                        <ButtonGroup>
                          <Button appearance="primary" isDisabled={!!busy} onClick={() => respond(c.caseId, it.rowKey, 'accepted')}>Accept</Button>
                          <Button isDisabled={!!busy} onClick={() => setDeclining({ caseId: c.caseId, rowKey: it.rowKey, reason: '' })}>Decline…</Button>
                        </ButtonGroup>
                      ),
                },
              ],
            }))}
          />
        </Stack>
      ))}
      <Box />
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><Incoming /></React.StrictMode>);
