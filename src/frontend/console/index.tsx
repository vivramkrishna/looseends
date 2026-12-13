// Console: Cases · Settings · Audit · About. The case view lives in case-view.tsx.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, CodeBlock, DatePicker, DynamicTable, EmptyState, Heading, Inline, Label, Lozenge, SectionMessage,
  Select, Spinner, Stack, Strong, Tab, TabList, TabPanel, Tabs, Text, Textfield, Toggle, User, UserPicker,
} from '@forge/react';
import { router } from '@forge/bridge';
import { PRODUCT_NAME } from '../../shared/brand';
import type { CaseRow } from '../../forge/store/repo';
import type { AuditEntry, ChainCheck } from '../../shared/audit';
import { auditDetails } from '../../shared/audit-text';
import type { SweepState } from '../../forge/sweep';
import { api, type InitData, type LiveCheck } from './api';
import { guideComplete } from '../../forge/guide';
import type { ContinuityState, PersonImpact } from '../../forge/continuity';
import { CaseViewPage } from './case-view';
import benchJson from '../../../bench/results/latest.json';

const bench = benchJson as unknown as {
  date: string;
  splits: Array<{ split: string; orgs: number; cases: number; items: number; engineMsP50: number; verdict: { safe: KN }; strategies: Record<string, Record<string, KN>> }>;
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const VERDICT: Record<string, 'success' | 'removed' | 'moved'> = { READY: 'success', NOT_READY: 'removed', CANNOT_DETERMINE: 'moved' };

function NewCase({ onCreated }: { onCreated: (c: CaseRow) => void }) {
  const [leaverId, setLeaver] = useState<string>();
  const [managerId, setManager] = useState<string>();
  const [lastDay, setLastDay] = useState<string>();
  const [ticketKey, setTicket] = useState('');
  const [moving, setMoving] = useState(false);
  const [scope, setScope] = useState({ projects: '', spaces: '' });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pick = (f: (id?: string) => void) => (u: { id?: string; accountId?: string } | undefined) => f(u?.id ?? u?.accountId);
  return (
    <Stack space="space.100">
      <Heading size="small">New case</Heading>
      <UserPicker label="Who is leaving?" name="leaver" isRequired onChange={pick(setLeaver)} />
      <Label labelFor="lastDay">Last day (optional)</Label>
      <DatePicker id="lastDay" placeholder="Pick a date" onChange={(d: string) => setLastDay(d || undefined)} />
      <UserPicker label="Manager (optional, a fallback successor)" name="manager" onChange={pick(setManager)} />
      <Inline space="space.100" alignBlock="center">
        <Toggle id="moving" isChecked={moving} onChange={() => setMoving(!moving)} />
        <Label labelFor="moving">They are moving teams and keep their account (hand over only what is in some projects and spaces)</Label>
      </Inline>
      {moving && (
        <Stack space="space.050">
          <Label labelFor="scopeProjects">Projects they are leaving (keys, comma-separated)</Label>
          <Textfield id="scopeProjects" placeholder="OPS, PAY" onChange={(e) => { const t = e.target.value; setScope((s) => ({ ...s, projects: t })); }} />
          <Label labelFor="scopeSpaces">Spaces they are leaving (keys, comma-separated)</Label>
          <Textfield id="scopeSpaces" placeholder="OPSDOCS" onChange={(e) => { const t = e.target.value; setScope((s) => ({ ...s, spaces: t })); }} />
        </Stack>
      )}
      <Label labelFor="ticket">Offboarding ticket key (optional, e.g. HR-12)</Label>
      <Textfield id="ticket" placeholder="HR-12" onChange={(e) => { const t = e.target.value; setTicket(t.trim().toUpperCase()); }} />
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Button appearance="primary" isDisabled={!leaverId || busy} onClick={async () => {
        setBusy(true); setError(undefined);
        try {
          const keys = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean);
          const r = await api.createCase({
            leaverId: leaverId!, ...(lastDay ? { lastDay } : {}), ...(managerId ? { managerId } : {}), ...(ticketKey ? { ticketKey } : {}),
            ...(moving ? { mode: 'role-change' as const, scope: { projects: keys(scope.projects), spaces: keys(scope.spaces) } } : {}),
          });
          onCreated(r.case);
        } catch (e) { setError(errText(e)); }
        setBusy(false);
      }}>Create case</Button>
    </Stack>
  );
}

function Demo({ init, reload, open }: { init: InitData; reload: () => Promise<void>; open: (id: string) => void }) {
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [check, setCheck] = useState<LiveCheck>();
  const loaded = !!init.seed;
  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label); setError(undefined);
    try { await f(); } catch (e) { setError(errText(e)); }
    await reload();
    setBusy(undefined);
  };
  return (
    <Stack space="space.100">
      <Heading size="small">Demo data</Heading>
      <Text>Creates a demo project (LEOPS) with components, filters, a board, a dashboard and 8 work items, and a demo space (LEDEMO) with a runbook, a locked page, a hidden page and a checklist with a task, all owned by you. You become the demo leaver: nothing of anyone else's is touched.</Text>
      <ButtonGroup>
        <Button appearance="primary" isDisabled={!!busy || init.seedComplete} onClick={() => run('Loading demo data', async () => {
          const id = await loadDemo(setLog);
          if (id) open(id);
        })}>{loaded && !init.seedComplete ? 'Continue loading demo data' : 'Load demo data'}</Button>
        <Button appearance="warning" isDisabled={!!busy || !loaded} onClick={() => run('Removing demo data', async () => {
          for (let i = 0; i < 30; i++) {
            const r = await api.seedRemove();
            setLog(r.log.slice(-12));
            if (r.done) return;
          }
        })}>Remove demo data</Button>
        <Button isDisabled={!!busy || !init.seedCaseId} onClick={() => run('Checking', async () => setCheck(await api.seedCheck()))}>Live check</Button>
        {init.seedCaseId && <Button appearance="subtle" onClick={() => open(init.seedCaseId!)}>Open demo case</Button>}
      </ButtonGroup>
      {busy && <Inline space="space.100"><Spinner size="small" label={busy} /><Text>{busy}…</Text></Inline>}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {log.length > 0 && <Box>{log.map((l, i) => <Text key={i}>{l}</Text>)}</Box>}
      {check && (
        <Stack space="space.050">
          <Text>{`Found ${check.foundCount} of ${check.expectedCount} expected demo objects${check.movedCount ? `; ${check.movedCount} more were already moved by this case (verified)` : ''}.`}</Text>
          <DynamicTable
            head={{ cells: [{ key: 's', content: 'Surface' }, { key: 't', content: 'Expected object' }, { key: 'f', content: 'Found' }] }}
            rows={check.rows.map((r) => ({ key: `${r.surface}:${r.id}`, cells: [
              { key: 's', content: r.surface }, { key: 't', content: r.title },
              { key: 'f', content: <Lozenge appearance={r.found ? 'success' : r.moved ? 'inprogress' : 'removed'}>{r.found ? 'found' : r.moved ? 'moved by this case' : 'missed'}</Lozenge> },
            ] }))}
          />
          {check.extra.length > 0 && <Text>{`Also found (not seeded): ${check.extra.map((x) => `${x.surface} ${x.title}`).join('; ')}`}</Text>}
        </Stack>
      )}
    </Stack>
  );
}

/** Loads the demo step by step (each call stays inside the function time limit). Returns the demo case id. */
async function loadDemo(onLog: (lines: string[]) => void): Promise<string | undefined> {
  for (let i = 0; i < 30; i++) {
    const r = await api.seedStep();
    onLog(r.seed.log.slice(-12));
    if (r.seed.done) return r.caseId;
  }
  return undefined;
}

const STEP_LOZENGE = { done: 'success', next: 'inprogress', todo: 'default' } as const;

/** "Try it in 3 minutes" (the judge guide, same steps as docs/JUDGES.md) plus first-run setup, until hidden. */
function FirstRun({ init, cases, reloadInit, openCase }: { init: InitData; cases: CaseRow[]; reloadInit: () => Promise<void>; openCase: (id: string) => void }) {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const s = init.settings;
  if (s.firstRunHidden) return null;
  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label); setError(undefined);
    try { await f(); } catch (e) { setError(errText(e)); }
    await reloadInit();
    setBusy(undefined);
  };
  const g = init.guide;
  const action = (key: string, state: string) => {
    if (key === 'demo' && state !== 'done') {
      return <Button appearance="primary" isDisabled={!!busy} onClick={() => run('Loading demo data', async () => { const id = await loadDemo((l) => setBusy(`Loading demo data: ${l[l.length - 1] ?? ''}`)); if (id) openCase(id); })}>Load demo data</Button>;
    }
    if (key === 'case' && init.seedCaseId) return <Button appearance={state === 'next' ? 'primary' : 'default'} onClick={() => openCase(init.seedCaseId!)}>Open demo case</Button>;
    if (key === 'gate' && g?.ticketKey) {
      return (
        <Inline space="space.100">
          <Button appearance={state === 'next' ? 'primary' : 'default'} onClick={() => { void router.open(`/browse/${g.ticketKey}`); }}>{`Open ${g.ticketKey}`}</Button>
          {!g.gateOn && <Button isDisabled={!!busy} onClick={() => run('Adding the gate to the demo workflow', async () => { await api.addGate(); })}>Add the gate for me</Button>}
        </Inline>
      );
    }
    if (key === 'check' && init.seedCaseId) return <Button appearance={state === 'next' ? 'primary' : 'default'} isDisabled={!!busy} onClick={() => run('Running the live check', async () => { await api.seedCheck(); })}>Run live check</Button>;
    return null;
  };
  const setup: Array<[boolean, string]> = [
    [cases.some((c) => !c.isDemo), 'Start a case for someone who is leaving (New case, below)'],
    [init.sweepRan === true, 'Orphan sweep tab: Run sweep now, to see what people who already left still own'],
    [!!s.offboardingProjects?.length, 'Settings: name your offboarding project (the ticket panel, the gate and auto-start use it)'],
    [init.graphTest?.ok === true, 'Optional, Settings: test the Teamwork Graph (better successor suggestions)'],
  ];
  const allDone = guideComplete(g?.steps ?? []);
  return (
    <SectionMessage appearance={allDone ? 'success' : 'information'} title={`Try ${PRODUCT_NAME} in 3 minutes`}>
      <Stack space="space.150">
        <Text>{`${PRODUCT_NAME} shows what breaks, locks or goes dark when someone leaves, moves it to the right people, and blocks the offboarding ticket until it is safe.`}</Text>
        {(g?.steps ?? []).map((st, i) => (
          <Stack key={st.key} space="space.075">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={STEP_LOZENGE[st.state]} isBold={st.state === 'next'}>{st.state === 'done' ? 'done' : st.optional ? 'optional' : `step ${i + 1}`}</Lozenge>
              <Text><Strong>{st.title}</Strong></Text>
            </Inline>
            <Text>{st.detail}</Text>
            {st.key === 'rovo' && g && <CodeBlock language="text" text={g.prompt} />}
            {action(st.key, st.state) && <Inline>{action(st.key, st.state)}</Inline>}
          </Stack>
        ))}
        {busy && <Inline space="space.100"><Spinner size="small" label={busy} /><Text>{`${busy}…`}</Text></Inline>}
        {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
        <Heading size="xsmall">Set up for your team</Heading>
        {setup.map(([done, text], i) => (
          <Inline key={String(i)} space="space.100" alignBlock="center">
            <Lozenge appearance={done ? 'success' : 'default'}>{done ? 'done' : 'to do'}</Lozenge>
            <Text>{text}</Text>
          </Inline>
        ))}
        <Inline><Button appearance="subtle" onClick={async () => { await api.saveSettings({ firstRunHidden: true }); await reloadInit(); }}>Hide this</Button></Inline>
      </Stack>
    </SectionMessage>
  );
}

function Cases({ init, reloadInit }: { init: InitData; reloadInit: () => Promise<void> }) {
  const [cases, setCases] = useState<CaseRow[]>();
  const [open, setOpen] = useState<string>();
  const [error, setError] = useState<string>();
  const reload = useCallback(async () => {
    try { setCases((await api.listCases()).cases); } catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  if (open) return <CaseViewPage caseId={open} onBack={() => { setOpen(undefined); void reload(); }} />;
  return (
    <Stack space="space.300">
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {cases && <FirstRun init={init} cases={cases} reloadInit={async () => { await reloadInit(); await reload(); }} openCase={setOpen} />}
      {!cases ? <Spinner label="Loading cases" /> : cases.length === 0 ? (
        <EmptyState header="No cases yet" description="Load the demo data to see a full case on objects you own, or start a case for someone who is leaving." />
      ) : (
        <DynamicTable
          head={{ cells: [{ key: 'p', content: 'Person' }, { key: 's', content: 'Step' }, { key: 'v', content: 'Verdict' }, { key: 'd', content: 'Last day' }, { key: 't', content: 'Ticket' }, { key: 'c', content: 'Created' }, { key: 'o', content: '' }] }}
          rows={cases.map((c) => ({
            key: c.id,
            cells: [
              { key: 'p', content: <Inline space="space.050" alignBlock="center"><User accountId={c.leaverId} />{c.isDemo && <Lozenge appearance="new">demo</Lozenge>}{c.mode === 'rescue' && <Lozenge appearance="moved">rescue</Lozenge>}{c.mode === 'role-change' && <Lozenge appearance="inprogress">role change</Lozenge>}</Inline> },
              { key: 's', content: c.step },
              { key: 'v', content: <Lozenge appearance={VERDICT[c.verdict ?? ''] ?? 'default'}>{c.verdict ? c.verdict.replace('_', ' ') : 'not scanned'}</Lozenge> },
              { key: 'd', content: c.lastDay ?? '' },
              { key: 't', content: c.ticketKey ?? '' },
              { key: 'c', content: c.createdAt.slice(0, 10) },
              { key: 'o', content: <Button onClick={() => setOpen(c.id)}>Open</Button> },
            ],
          }))}
        />
      )}
      <Inline space="space.400" shouldWrap>
        <Box xcss={{ width: '420px' }}><NewCase onCreated={(c) => setOpen(c.id)} /></Box>
        <Box xcss={{ width: '520px' }}><Demo init={init} reload={async () => { await reloadInit(); await reload(); }} open={setOpen} /></Box>
      </Inline>
    </Stack>
  );
}

/** Team continuity map (P2): what would break if any one of a project's people left tomorrow. */
function ContinuityTab() {
  const [st, setSt] = useState<ContinuityState>();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  useEffect(() => { api.continuityView().then((r) => setSt(r.state)).catch((e) => setError(errText(e))); }, []);
  const run = async () => {
    setBusy(true); setError(undefined); setNote(undefined);
    try {
      let s = (await api.continuityStart(key)).state;
      setSt(s);
      for (let i = 0; i < 40 && !s.done; i++) { const r = await api.continuityStep(); if (!r.state) break; s = r.state; setSt(s); }
    } catch (e) { setError(errText(e)); }
    setBusy(false);
  };
  const start = async (accountId: string, name: string) => {
    setError(undefined);
    try { await api.createCase({ leaverId: accountId }); setNote(`Case for ${name} created (confidential): open it in the Cases tab.`); } catch (e) { setError(errText(e)); }
  };
  const results = st ? st.people.map((x) => st.results[x.accountId]).filter((r): r is PersonImpact => !!r).sort((a, b) => b.blocking - a.blocking || b.total - a.total) : [];
  const exposed = results.filter((r) => r.blocking > 0).length;
  return (
    <Stack space="space.200">
      <Text>Pick a project. For its lead, role members and everyone with open work there, we check what would break, lock, go dark or misroute if they left tomorrow, across Jira and Confluence. Nothing is stored per person, no case is created and nothing is changed.</Text>
      <Inline space="space.100" alignBlock="end">
        <Box xcss={{ width: '200px' }}><Textfield placeholder="Project key, e.g. OPS" onChange={(e) => { const t = e.target.value; setKey(t); }} /></Box>
        <Button appearance="primary" isDisabled={busy || !key.trim()} onClick={run}>{busy ? 'Checking…' : 'Check the team'}</Button>
      </Inline>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {note && <SectionMessage appearance="success"><Text>{note}</Text></SectionMessage>}
      {st && (
        <Stack space="space.100">
          <Heading as="h3">{`${st.projectKey}: ${results.length} of ${st.people.length} people checked`}</Heading>
          {st.people.length === 0 && <Text>Nobody leads, holds a role in or has open work in this project.</Text>}
          {results.length > 0 && <Text>{`${exposed} of ${results.length} would leave something broken, locked, dark or misrouted if they left tomorrow.`}</Text>}
          <DynamicTable
            head={{ cells: [{ key: 'p', content: 'Person' }, { key: 'w', content: 'Why in this project' }, { key: 'b', content: 'Break, lock, dark, misroute' }, { key: 't', content: 'All flagged' }, { key: 'top', content: 'Worst items' }, { key: 'a', content: '' }] }}
            emptyView={<Text>No results yet.</Text>}
            rows={results.map((r) => ({
              key: r.accountId,
              cells: [
                { key: 'p', content: <Inline space="space.050" alignBlock="center"><User accountId={r.accountId} />{r.partial && <Lozenge appearance="moved">partial</Lozenge>}</Inline> },
                { key: 'w', content: st.people.find((x) => x.accountId === r.accountId)?.why.join(', ') ?? '' },
                { key: 'b', content: <Lozenge appearance={r.blocking > 0 ? 'removed' : 'success'} isBold={r.blocking > 0}>{String(r.blocking)}</Lozenge> },
                { key: 't', content: `${r.total}${r.critical ? ` (${r.critical} critical)` : ''}` },
                { key: 'top', content: <Text>{r.error ? `Could not check: ${r.error}` : r.top.map((x) => `${x.title} (${x.mode.toLowerCase()})`).join('; ')}</Text> },
                { key: 'a', content: r.blocking > 0 ? <Button onClick={() => start(r.accountId, r.name)}>Start case</Button> : '' },
              ],
            }))}
          />
          {results.some((r) => r.partial) && <Text>Partial: the check stopped at its time limit for that person; open a case for the full picture.</Text>}
        </Stack>
      )}
    </Stack>
  );
}

const SURFACE_LABEL: Record<string, string> = { J1: 'filters', J3: 'dashboards', J7: 'project leads', J8: 'component leads' };

/** Orphan sweep: what deactivated accounts still own or lead, and a rescue case per person. */
function SweepTab() {
  const [view, setView] = useState<{ last?: SweepState; running?: SweepState }>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const load = useCallback(async () => { try { setView(await api.sweepView()); } catch (e) { setError(errText(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async () => {
    setBusy('Sweeping'); setError(undefined); setNote(undefined);
    try {
      await api.sweepStart();
      for (let i = 0; i < 200; i++) {
        const r = await api.sweepStep();
        setView((v) => ({ ...v, ...(r.running ? { running: r.running } : {}) }));
        if (r.done) break;
      }
    } catch (e) { setError(errText(e)); }
    await load();
    setBusy(undefined);
  };
  const rescue = async (accountId: string, name: string) => {
    setBusy(`Creating a rescue case for ${name}`); setError(undefined);
    try { await api.createCase({ leaverId: accountId, mode: 'rescue' }); setNote(`Rescue case for ${name} created: open it in the Cases tab and scan.`); } catch (e) { setError(errText(e)); }
    setBusy(undefined);
  };
  const last = view?.last;
  const owners = Object.values(last?.owners ?? {}).sort((a, b) => b.objects.length - a.objects.length);
  const total = owners.reduce((n, o) => n + o.objects.length, 0);
  const running = view?.running && view.running.phase !== 'done' ? view.running : undefined;
  return (
    <Stack space="space.200">
      <Text>The sweep finds filters, dashboards, project leads and component leads that still belong to deactivated accounts. It runs every week on its own; you can run it now. Pages are checked per person in a rescue case.</Text>
      <ButtonGroup>
        <Button appearance="primary" isDisabled={!!busy} onClick={run}>Run sweep now</Button>
      </ButtonGroup>
      {busy && <Inline space="space.100"><Spinner size="small" label={busy} /><Text>{`${busy}…${running ? ` (now: ${SURFACE_LABEL[running.phase] ?? running.phase})` : ''}`}</Text></Inline>}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {note && <SectionMessage appearance="success"><Text>{note}</Text></SectionMessage>}
      {!last ? <EmptyState header="No sweep yet" description="Run the sweep to see what former colleagues still own." /> : (
        <Stack space="space.100">
          <Heading size="small">{`${total} object(s) owned by ${owners.length} deactivated account(s)`}</Heading>
          <Text>{`Last run ${last.finishedAt?.replace('T', ' ').slice(0, 16) ?? '?'} (${last.by === 'schedule' ? 'weekly' : 'by an admin'}). Checked: ${Object.entries(last.scanned).map(([k, n]) => `${n} ${SURFACE_LABEL[k] ?? k}`).join(', ')}.${last.notes.includes('capped') ? ' Stopped listing at 2,000 objects.' : ''}`}</Text>
          <DynamicTable
            head={{ cells: [{ key: 'p', content: 'Former owner' }, { key: 'c', content: 'Still owns' }, { key: 'o', content: 'Examples' }, { key: 'a', content: '' }] }}
            emptyView={<Text>Nothing is owned by a deactivated account.</Text>}
            rows={owners.map((o) => {
              const counts = new Map<string, number>();
              for (const x of o.objects) counts.set(x.surface, (counts.get(x.surface) ?? 0) + 1);
              return {
                key: o.accountId,
                cells: [
                  { key: 'p', content: <Inline space="space.050" alignBlock="center"><Text>{o.name}</Text><Lozenge appearance="removed">deactivated</Lozenge></Inline> },
                  { key: 'c', content: [...counts.entries()].map(([k, n]) => `${n} ${SURFACE_LABEL[k] ?? k}`).join(', ') },
                  { key: 'o', content: <Text>{o.objects.slice(0, 3).map((x) => x.title).join(' · ')}</Text> },
                  { key: 'a', content: <Button isDisabled={!!busy} onClick={() => rescue(o.accountId, o.name)}>Start rescue case</Button> },
                ],
              };
            })}
          />
        </Stack>
      )}
    </Stack>
  );
}

interface KN { k: number; n: number }
const rate = (x?: KN) => (x && x.n > 0 ? `${(x.k / x.n).toFixed(3)} (${x.k}/${x.n})` : 'n/a');

/** Benchmark: the offline results bundled at build time, plus the live check on demo data. */
function BenchmarkTab({ init }: { init: InitData }) {
  const [check, setCheck] = useState<LiveCheck>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const holdout = bench.splits.find((x) => x.split === 'holdout') ?? bench.splits[0]!;
  const strategies = Object.entries(holdout.strategies) as Array<[string, Record<string, KN>]>;
  return (
    <Stack space="space.200">
      <Text>{`Synthetic orgs with planted ground truth (generated by us, holdout frozen before the first run), ${bench.date}. Held-out split: ${holdout.orgs} orgs, ${holdout.cases} leavers, ${holdout.items} planted items; engine time per leaver ${holdout.engineMsP50.toFixed(1)} ms (p50). Full report: docs/BENCHMARK.md in the repository.`}</Text>
      <DynamicTable
        head={{ cells: [{ key: 's', content: 'Strategy' }, { key: 'b', content: 'Blocking objects found' }, { key: 'a', content: 'All objects found' }, { key: 'd', content: 'Decoys flagged' }, { key: 't', content: 'Successor in top 3' }] }}
        rows={strategies.map(([name, m]) => ({
          key: name,
          cells: [
            { key: 's', content: name.startsWith('Loose Ends') ? <Text><Strong>{name}</Strong></Text> : name },
            { key: 'b', content: rate(m.blockingObjects) },
            { key: 'a', content: rate(m.allObjects) },
            { key: 'd', content: rate(m.decoyFalseBlocking) },
            { key: 't', content: rate(m.top3) },
          ],
        }))}
      />
      <Text>{`Verdict safety: READY was never returned while something blocking was unresolved or unchecked: ${rate(holdout.verdict.safe)}.`}</Text>
      <Text>Limits: the generator and the engine come from the same team, so detection recall mostly shows the engine follows its own rules on realistic data; the baselines, decoys, successor ranking and verdict safety are the informative numbers.</Text>
      <Heading size="small">Live check on this site</Heading>
      <Text>Compares the demo case's last scan with what "Load demo data" planted on this site.</Text>
      <Button isDisabled={busy || !init.seedCaseId} onClick={async () => {
        setBusy(true); setError(undefined);
        try { setCheck(await api.seedCheck()); } catch (e) { setError(errText(e)); }
        setBusy(false);
      }}>Run live check</Button>
      {!init.seedCaseId && <Text>Load the demo data (Cases tab) first.</Text>}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {check && (
        <Stack space="space.050">
          <Text>{`Found ${check.foundCount} of ${check.expectedCount} expected demo objects${check.movedCount ? `; ${check.movedCount} more were already moved by this case (verified), so they no longer belong to the person` : ''}.`}</Text>
          {check.rows.filter((r) => !r.found && !r.moved).map((r) => <Text key={`${r.surface}:${r.id}`}>{`Missed: ${r.surface} ${r.title}`}</Text>)}
          {check.coverage.filter((c) => c.status !== 'complete').map((c) => <Text key={c.surface}>{`${c.surface}: ${c.notApplicable ? 'not on this site' : c.status}${c.reason ? ` (${c.reason})` : ''}`}</Text>)}
        </Stack>
      )}
    </Stack>
  );
}

type Draft = { taskProject?: string; offboardingProjects?: string; offboardingIssueTypes?: string; leaverField?: string; runbookSpaceKey?: string; retentionDays?: string };

function SettingsTab({ init, reloadInit }: { init: InitData; reloadInit: () => Promise<void> }) {
  const [error, setError] = useState<string>();
  const [draft, setDraft] = useState<Draft>({});
  const [testing, setTesting] = useState(false);
  const [saved, setSaved] = useState<string>();
  const [userFields, setUserFields] = useState<Array<{ id: string; name: string }>>();
  useEffect(() => { api.userFields().then((r) => setUserFields(r.fields)).catch(() => setUserFields([])); }, []);
  const save = async (patch: Parameters<typeof api.saveSettings>[0], what = 'Setting') => {
    setError(undefined); setSaved(undefined);
    try {
      await api.saveSettings(patch);
      await reloadInit();
      setDraft((d) => { const n = { ...d }; for (const k of Object.keys(patch)) delete n[k as keyof Draft]; return n; });
      setSaved(`Saved: ${what}.`);
    } catch (e) { setError(errText(e)); }
  };
  const s = init.settings;
  const list = (t?: string) => (t ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const field = (key: keyof Draft, label: string, current: string, placeholder: string, toPatch: (t: string) => Parameters<typeof api.saveSettings>[0]) => (
    <Stack space="space.050">
      <Label labelFor={key}>{label}</Label>
      <Inline space="space.050">
        <Textfield id={key} defaultValue={current} placeholder={placeholder} onChange={(e) => { const t = e.target.value; setDraft((d) => ({ ...d, [key]: t })); }} />
        <Button isDisabled={draft[key] === undefined} onClick={() => save(toPatch(draft[key] ?? ''), label.replace(/ \(.*$/, ''))}>Save</Button>
      </Inline>
    </Stack>
  );
  const fieldOptions = (userFields ?? []).map((f) => ({ label: `${f.name} (${f.id})`, value: f.id }));
  const g = init.graphTest;
  return (
    <Stack space="space.200">
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {saved && <SectionMessage appearance="success"><Text>{saved}</Text></SectionMessage>}
      <Heading as="h3">Offboarding tickets</Heading>
      {field('offboardingProjects', 'Offboarding projects (comma-separated keys; empty = all)', s.offboardingProjects?.join(', ') ?? '', 'all projects', (t) => ({ offboardingProjects: list(t).map((x) => x.toUpperCase()) }))}
      {field('offboardingIssueTypes', 'Offboarding work types (names or ids, comma-separated; empty = all)', s.offboardingIssueTypes?.join(', ') ?? '', 'all work types', (t) => ({ offboardingIssueTypes: list(t) }))}
      <Stack space="space.050">
        <Label labelFor="leaverField">User field naming the person leaving</Label>
        {userFields === undefined
          ? <Spinner size="small" />
          : fieldOptions.length > 0
            ? <Select inputId="leaverField" options={fieldOptions} isClearable placeholder="Pick a user field (e.g. Person leaving)"
                defaultValue={fieldOptions.find((o) => o.value === s.leaverField)}
                onChange={(o: { value: string } | null) => void save({ leaverField: o?.value ?? '' }, 'Leaver field')} />
            : <Text>No user-picker field on this site yet. Create one (Jira settings → Work items → Fields → User Picker (single user), e.g. "Person leaving"), add it to the offboarding screen, then come back.</Text>}
      </Stack>
      <Inline space="space.100" alignBlock="center">
        <Toggle id="autoStart" isChecked={s.autoStart === true} onChange={() => save({ autoStart: !s.autoStart })} />
        <Label labelFor="autoStart">Open a case when an offboarding ticket naming the person is created (needs the project and the field above)</Label>
      </Inline>
      <Heading as="h3">Cases</Heading>
      <UserPicker label="Default successor (gets a small bonus in suggestions)" name="defaultSuccessor"
        onChange={(u: { id?: string; accountId?: string } | undefined) => { const id = u?.id ?? u?.accountId; if (id) void save({ defaultSuccessor: id }); }} />
      {s.defaultSuccessor && <Inline space="space.050" alignBlock="center"><Text>Current default successor:</Text><User accountId={s.defaultSuccessor} /></Inline>}
      {field('runbookSpaceKey', 'Space for handover runbooks (key)', s.runbookSpaceKey ?? '', 'e.g. OPS', (t) => ({ runbookSpaceKey: t }))}
      {field('taskProject', 'Project for walkthrough tasks when a case has no ticket (key)', s.taskProject ?? '', 'e.g. OPS', (t) => ({ taskProject: t }))}
      {field('retentionDays', 'Purge cases after this many days (0 = keep)', String(s.retentionDays ?? 365), '365', (t) => ({ retentionDays: Number(t) }))}
      <Inline space="space.100" alignBlock="center">
        <Toggle id="checklist" isChecked={s.requireChecklist} onChange={() => save({ requireChecklist: !s.requireChecklist })} />
        <Label labelFor="checklist">The checklist must be ticked before a case can be READY</Label>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Toggle id="knowledge" isChecked={s.blockOnCriticalKnowledge} onChange={() => save({ blockOnCriticalKnowledge: !s.blockOnCriticalKnowledge })} />
        <Label labelFor="knowledge">Critical "only they know it" items block READY</Label>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Toggle id="acceptance" isChecked={s.requireAcceptance === true} onChange={() => save({ requireAcceptance: !s.requireAcceptance })} />
        <Label labelFor="acceptance">Execute waits until successors accept their items (Incoming handovers page)</Label>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Toggle id="sweep" isChecked={s.sweepEnabled !== false} onChange={() => save({ sweepEnabled: s.sweepEnabled === false })} />
        <Label labelFor="sweep">Run the orphan sweep every week</Label>
      </Inline>
      <Heading as="h3">Teamwork Graph</Heading>
      <Text>The graph adds co-authors and teammates to successor suggestions. It needs an org admin to approve the app's graph access; without it, suggestions use Jira and Confluence history only.</Text>
      {g && <SectionMessage appearance={g.ok ? 'success' : 'warning'}><Text>{`${g.ok ? 'Working' : 'Not available'} (checked ${g.at.replace('T', ' ').slice(0, 16)} UTC): ${g.detail}`}</Text></SectionMessage>}
      <Inline><Button isDisabled={testing} onClick={async () => { setTesting(true); setError(undefined); try { await api.graphTest(); await reloadInit(); } catch (e) { setError(errText(e)); } setTesting(false); }}>{testing ? 'Testing…' : 'Test the graph'}</Button></Inline>
      {!s.firstRunHidden ? null : <Inline><Button appearance="subtle" onClick={() => save({ firstRunHidden: false })}>Show the getting-started card again</Button></Inline>}
    </Stack>
  );
}

function AuditTab() {
  const [entries, setEntries] = useState<AuditEntry[]>();
  const [chain, setChain] = useState<ChainCheck>();
  const [error, setError] = useState<string>();
  const load = useCallback(() => { setEntries(undefined); api.audit().then((r) => setEntries(r.entries)).catch((e) => setError(errText(e))); }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <Stack space="space.200">
      <ButtonGroup>
        <Button onClick={load}>Refresh</Button>
        <Button onClick={async () => { try { setChain(await api.verifyAudit()); } catch (e) { setError(errText(e)); } }}>Verify chain</Button>
      </ButtonGroup>
      {chain && (chain.ok
        ? <SectionMessage appearance="success"><Text>{`Chain intact (${chain.count} entries).`}</Text></SectionMessage>
        : <SectionMessage appearance="error"><Text>{`Chain broken at entry ${chain.brokenAt}: ${chain.why}.`}</Text></SectionMessage>)}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {!entries && !error && <Spinner label="Loading the audit log" />}
      <DynamicTable
        head={{ cells: [{ key: 'n', content: '#' }, { key: 'a', content: 'When' }, { key: 'w', content: 'Who' }, { key: 't', content: 'What' }, { key: 'p', content: 'Details' }] }}
        emptyView={<Text>Nothing logged yet.</Text>}
        rowsPerPage={50}
        rows={[...(entries ?? [])].reverse().map((e) => ({
          key: String(e.seq),
          cells: [
            { key: 'n', content: String(e.seq) },
            { key: 'a', content: e.at.replace('T', ' ').slice(0, 19) },
            { key: 'w', content: <User accountId={e.actor} /> },
            { key: 't', content: e.type },
            { key: 'p', content: <Text>{auditDetails(e.payload)}</Text> },
          ],
        }))}
      />
    </Stack>
  );
}

function About() {
  return (
    <Stack space="space.100">
      <Text>{`${PRODUCT_NAME} finds what breaks, locks, goes dark or still routes to someone when they leave, moves it to the right person after your approval, and checks every change by reading it back.`}</Text>
      <Text>What we read, as you: filters, dashboards, boards, projects, components, project roles and open work items in Jira; page owners, restrictions, labels, authors, space administrators and tasks in Confluence; co-authors and teammates from the Teamwork Graph; plus account names. We never store email addresses or page bodies.</Text>
      <Text>What we change, only after you approve a plan and run a dry run: filter and dashboard owners, project and component leads, work item assignees and user fields, project role members, page owners and page restrictions (you stay in a restriction you change: Confluence requires it); we create walkthrough tasks. Space administrators are added by you from a link; we check it afterwards. Automation rules: we read the export you pick (in your browser) and give exact steps; we never change rules.</Text>
      <Text>What we can't see: anything your own permissions hide, board administrators (no API), API tokens and integrations. Those show as "not checked" or as checklist items, never as "nothing found".</Text>
      <Text>Data stays in this app's Forge storage on your site. The app calls no outside service and uses no AI.</Text>
    </Stack>
  );
}

function App() {
  const [init, setInit] = useState<InitData>();
  const [error, setError] = useState<string>();
  const reloadInit = useCallback(async () => {
    try { setInit(await api.init()); } catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { void reloadInit(); }, [reloadInit]);
  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!init) return <Spinner label="Loading" />;
  return (
    <Stack space="space.200">
      <Tabs id="console">
        <TabList>
          <Tab>Cases</Tab>
          <Tab>Orphan sweep</Tab>
          <Tab>Continuity</Tab>
          <Tab>Settings</Tab>
          <Tab>Audit</Tab>
          <Tab>Benchmark</Tab>
          <Tab>About</Tab>
        </TabList>
        <TabPanel><Box padding="space.200"><Cases init={init} reloadInit={reloadInit} /></Box></TabPanel>
        <TabPanel><Box padding="space.200"><SweepTab /></Box></TabPanel>
        <TabPanel><Box padding="space.200"><ContinuityTab /></Box></TabPanel>
        <TabPanel><Box padding="space.200"><SettingsTab init={init} reloadInit={reloadInit} /></Box></TabPanel>
        <TabPanel><Box padding="space.200"><AuditTab /></Box></TabPanel>
        <TabPanel><Box padding="space.200"><BenchmarkTab init={init} /></Box></TabPanel>
        <TabPanel><Box padding="space.200"><About /></Box></TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
