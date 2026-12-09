// Case view (plan §16.1): header, stepper, and one panel per step. Copy follows §16.5: plain words,
// real counts, never "fixed" unless verified.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Box, Button, ButtonGroup, CodeBlock, DonutChart, FilePicker, List, ListItem, DynamicTable, Heading, Inline, Link, Lozenge, ProgressBar, ProgressTracker,
  SectionMessage, Select, Spinner, Stack, Text, Textfield, User, UserPicker,
} from '@forge/react';
import { headlineSentence, rowSentence, verdictSentence } from '../../engine/explain';
import { manualSteps, transferUserHint } from '../../engine/automation/instructions';
import { parseAutomationExport } from '../../engine/automation/parse';
import sampleExport from '../../../static/samples/automation-sample.json';
import { SURFACE_NAMES } from '../../engine/util';
import type { ActionType, BreakMode, Coverage, Finding, OrgSnapshot, PlanItem, Row, RowDecision, SurfaceId, Tier } from '../../shared/types';
import { api, type CaseView, loop } from './api';

type Step = 'scan' | 'impact' | 'successors' | 'approve' | 'dryrun' | 'execute' | 'handover' | 'verdict';
const STEPS: Array<{ id: Step; label: string }> = [
  { id: 'scan', label: 'Scan' }, { id: 'impact', label: 'Impact' }, { id: 'successors', label: 'Successors' },
  { id: 'approve', label: 'Approve' }, { id: 'dryrun', label: 'Dry run' }, { id: 'execute', label: 'Execute' },
  { id: 'handover', label: 'Handover' }, { id: 'verdict', label: 'Verdict' },
];

type Appearance = 'default' | 'inprogress' | 'moved' | 'new' | 'removed' | 'success';
const MODE_LOZENGE: Record<BreakMode, Appearance> = { BREAKS: 'removed', LOCKS: 'removed', DARK: 'removed', MISROUTES: 'moved', ORPHANS: 'inprogress', KNOWLEDGE: 'new', STALE: 'default' };
const TIER_LOZENGE: Record<Tier, Appearance> = { critical: 'removed', high: 'moved', medium: 'inprogress', low: 'default' };
const COVERAGE_LOZENGE: Record<Coverage['status'], Appearance> = { complete: 'success', partial: 'moved', skipped: 'default', denied: 'removed', failed: 'removed' };
const STATE_LOZENGE: Record<PlanItem['state'], Appearance> = { PLANNED: 'default', APPROVED: 'inprogress', VERIFIED: 'success', SKIPPED: 'moved', FAILED: 'removed', UNDONE: 'default' };
const VERDICT_LOZENGE: Record<string, Appearance> = { READY: 'success', NOT_READY: 'removed', CANNOT_DETERMINE: 'moved' };

const ACTION_TEXT: Record<ActionType, string> = {
  FILTER_OWNER: 'Move filter owner', DASHBOARD_OWNER: 'Move dashboard owner', PROJECT_LEAD: 'Change project lead',
  COMPONENT_LEAD: 'Change component lead', ISSUE_ASSIGNEE: 'Reassign work item', USER_FIELD: 'Replace in user field',
  ROLE_ACTOR_ADD: 'Add to project role', PERMISSION_GRANT_ADD: 'Grant the same permission', PAGE_OWNER: 'Move page owner', PAGE_RESTRICTION_ADD: 'Add to page restriction',
  SPACE_ADMIN_ADD: 'Add space admin', KNOWLEDGE_TASK: 'Walkthrough task', MANUAL: 'Do by hand', KEEP: 'Keep as is', NOT_NEEDED: 'Not needed',
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function asSnapshot(v: CaseView): OrgSnapshot {
  const s = v.snapshot!;
  return { takenAt: s.takenAt, siteUrl: s.siteUrl, leaver: s.leaver, people: s.people, objects: [], activity: {}, coverage: s.coverage };
}

export function CaseViewPage({ caseId, onBack }: { caseId: string; onBack: () => void }) {
  const [v, setV] = useState<CaseView>();
  const [step, setStep] = useState<Step>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();

  const reload = useCallback(async () => {
    try {
      const next = await api.view(caseId);
      setV(next);
      setStep((s) => s ?? (next.case.step as Step));
    } catch (e) { setError(errText(e)); }
  }, [caseId]);
  useEffect(() => { void reload(); }, [reload]);

  /** Run an action with a busy label; errors land in the banner; always reload afterwards. */
  const act = async (label: string, f: () => Promise<unknown>, then?: Step) => {
    setBusy(label);
    setError(undefined);
    try { await f(); if (then) setStep(then); } catch (e) { setError(errText(e)); }
    await reload();
    setBusy(undefined);
  };

  if (!v) return error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : <Spinner label="Loading case" />;
  const c = v.case;
  const reached = STEPS.findIndex((s) => s.id === c.step);
  const current = step ?? (c.step as Step);
  const props: StepProps = { v, act, busy, setStep };

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Button appearance="subtle" onClick={onBack}>← All cases</Button>
      </Inline>
      <Inline space="space.200" alignBlock="center" shouldWrap>
        <User accountId={c.leaverId} />
        <Heading size="medium">{c.leaverName}</Heading>
        {v.snapshot && <Lozenge appearance={v.snapshot.leaver.active ? 'success' : 'removed'}>{v.snapshot.leaver.active ? 'active' : 'deactivated'}</Lozenge>}
        {c.lastDay && <Text>Last day {c.lastDay}</Text>}
        {c.ticketKey && <Text>Ticket {c.ticketKey}</Text>}
        {c.isDemo && <Lozenge appearance="new">demo</Lozenge>}
        {c.mode === 'rescue' && <Lozenge appearance="moved">rescue: already left</Lozenge>}
        {c.mode === 'role-change' && v.scope && <Lozenge appearance="inprogress">{`role change: leaving ${[...v.scope.projects, ...v.scope.spaces].join(', ')}`}</Lozenge>}
        {!v.announced && <Lozenge appearance="removed">confidential</Lozenge>}
        {!v.announced && <Button appearance="subtle" isDisabled={!!busy} onClick={() => act('Announcing', () => api.announce(c.id))}>Announce</Button>}
        <Lozenge appearance={VERDICT_LOZENGE[c.verdict ?? ''] ?? 'default'} isBold>{c.verdict ? c.verdict.replace('_', ' ') : 'not scanned'}</Lozenge>
      </Inline>
      {/* Display only: clickable stages froze the Jira page on the dev site (FAILURES F-006); buttons navigate. */}
      <ProgressTracker
        label="Case steps"
        items={STEPS.map((s, i) => ({
          id: s.id, label: s.label,
          percentageComplete: i < reached ? 100 : 0,
          status: s.id === current ? 'current' : i <= reached ? 'visited' : 'unvisited',
        }))}
      />
      <ButtonGroup label="Go to step">
        {STEPS.filter((_, i) => i <= reached).map((s) => (
          <Button key={s.id} appearance={s.id === current ? 'primary' : 'subtle'} onClick={() => setStep(s.id)}>{s.label}</Button>
        ))}
      </ButtonGroup>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {busy && <Inline space="space.100" alignBlock="center"><Spinner size="small" label={busy} /><Text>{busy}…</Text></Inline>}
      {current === 'scan' && <ScanStep {...props} />}
      {current === 'impact' && <ImpactStep {...props} />}
      {current === 'successors' && <SuccessorsStep {...props} />}
      {current === 'approve' && <ApproveStep {...props} />}
      {current === 'dryrun' && <DryRunStep {...props} />}
      {current === 'execute' && <ExecuteStep {...props} />}
      {current === 'handover' && <HandoverStep {...props} />}
      {current === 'verdict' && <VerdictStep {...props} />}
    </Stack>
  );
}

interface StepProps {
  v: CaseView;
  act: (label: string, f: () => Promise<unknown>, then?: Step) => Promise<void>;
  busy?: string;
  setStep: (s: Step) => void;
}

function CoverageTable({ v, act, busy }: StepProps) {
  const cov = v.snapshot?.coverage ?? [];
  const [notes, setNotes] = useState<Record<string, string>>({});
  return (
    <DynamicTable
      head={{ cells: [{ key: 's', content: 'What we checked' }, { key: 'st', content: 'Status' }, { key: 'n', content: 'Found / checked' }, { key: 'r', content: 'Why' }, { key: 'a', content: '' }] }}
      emptyView={<Text>Not scanned yet.</Text>}
      rows={cov.map((x) => {
        const att = v.attestations[x.surface];
        const gap = x.status !== 'complete' && !x.notApplicable;
        return {
          key: x.surface,
          cells: [
            { key: 's', content: `${x.surface} ${SURFACE_NAMES[x.surface]}` },
            { key: 'st', content: <Lozenge appearance={COVERAGE_LOZENGE[x.status]}>{x.notApplicable ? 'not on this site' : x.status}</Lozenge> },
            { key: 'n', content: `${x.found} / ${x.scanned} · ${x.source}` },
            { key: 'r', content: <Text>{x.reason ?? ''}{att ? ` · Checked by hand: "${att.note}"` : ''}</Text> },
            { key: 'a', content: !gap ? '' : att
              ? <Button appearance="subtle" isDisabled={!!busy} onClick={() => act('Removing attestation', () => api.attest(v.case.id, x.surface, null))}>Undo check</Button>
              : (
                <Inline space="space.050">
                  <Textfield placeholder="What did you check?" onChange={(e) => { const t = e.target.value; setNotes((n) => ({ ...n, [x.surface]: t })); }} />
                  <Button isDisabled={!!busy || !notes[x.surface]?.trim()} onClick={() => act('Recording your check', () => api.attest(v.case.id, x.surface, notes[x.surface] ?? ''))}>I checked this</Button>
                </Inline>
              ) },
          ],
        };
      })}
    />
  );
}

function ScanStep({ v, act, busy, setStep }: StepProps) {
  const [live, setLive] = useState<CaseView['progress']>();
  const progress = live ?? v.progress;
  const running = progress.some((p) => p.state === 'pending' || p.state === 'running');
  const doneCount = progress.filter((p) => p.state === 'done' || p.state === 'failed').length;
  const run = (fresh: boolean) => act(fresh ? 'Scanning' : 'Resuming scan', async () => {
    if (fresh) await api.scanStart(v.case.id);
    await loop(() => api.scanStep(v.case.id), (r) => r.done, (r) => setLive(r.progress));
  }, 'impact');
  return (
    <Stack space="space.150">
      <Text>We read what {v.case.leaverName} owns, leads or is assigned in Jira and Confluence, as you (your permissions apply). Nothing is changed.</Text>
      <ButtonGroup>
        <Button appearance="primary" isDisabled={!!busy} onClick={() => run(true)}>{progress.length ? 'Scan again' : 'Start scan'}</Button>
        {running && !busy && <Button isDisabled={!!busy} onClick={() => run(false)}>Resume</Button>}
        {!running && progress.length > 0 && <Button onClick={() => setStep('impact')}>See impact →</Button>}
      </ButtonGroup>
      {progress.length > 0 && <ProgressBar value={doneCount / progress.length} ariaLabel={`${doneCount} of ${progress.length} checks done`} />}
      <DynamicTable
        head={{ cells: [{ key: 'l', content: 'Check' }, { key: 's', content: 'State' }, { key: 'c', content: 'Result' }] }}
        emptyView={<Text>Press Start scan.</Text>}
        rows={progress.map((p) => ({
          key: p.kind,
          cells: [
            { key: 'l', content: p.label },
            { key: 's', content: p.state === 'running' ? <Spinner size="small" label="running" /> : <Lozenge appearance={p.state === 'done' ? 'success' : p.state === 'failed' ? 'removed' : 'default'}>{p.state}</Lozenge> },
            { key: 'c', content: p.coverage ? <Text>{`${p.coverage.status} · ${p.coverage.found} found of ${p.coverage.scanned}${p.coverage.reason ? ` · ${p.coverage.reason}` : ''}`}</Text> : '' },
          ],
        }))}
      />
    </Stack>
  );
}

function FindingsTable({ v, findings }: { v: CaseView; findings: Finding[] }) {
  const snap = asSnapshot(v);
  return (
    <DynamicTable
      head={{ cells: [{ key: 't', content: 'Object' }, { key: 's', content: 'Where' }, { key: 'm', content: 'What happens' }, { key: 'v', content: 'Severity' }, { key: 'r', content: 'Why' }, { key: 'src', content: 'Source' }] }}
      emptyView={<Text>Nothing found.</Text>}
      rowsPerPage={25}
      rows={[...findings].sort((a, b) => b.severity - a.severity).map((f) => ({
        key: `${f.surface}:${f.ref.id}:${f.mode}`,
        cells: [
          { key: 't', content: <Link href={f.url} openNewTab>{f.title}</Link> },
          { key: 's', content: `${f.surface} ${SURFACE_NAMES[f.surface]}` },
          { key: 'm', content: <Lozenge appearance={MODE_LOZENGE[f.mode]}>{f.mode}</Lozenge> },
          { key: 'v', content: <Inline space="space.050"><Text>{String(f.severity)}</Text><Lozenge appearance={TIER_LOZENGE[f.tier]}>{f.tier}</Lozenge></Inline> },
          { key: 'r', content: <Text>{rowSentence(f, snap, v.case.lastDay)}</Text> },
          { key: 'src', content: <Inline space="space.050">{f.sources.map((x) => <Lozenge key={x} appearance={x === 'GRAPH' ? 'new' : 'default'}>{x.toLowerCase()}</Lozenge>)}</Inline> },
        ],
      }))}
    />
  );
}

function ImpactStep(props: StepProps) {
  const { v, setStep } = props;
  const [mode, setMode] = useState<BreakMode>();
  const a = v.analysis;
  if (!a) return <SectionMessage appearance="information"><Text>Run the scan first.</Text></SectionMessage>;
  const tiers = (['critical', 'high', 'medium', 'low'] as Tier[]).map((t) => ({ tier: t, n: a.headline.byTier?.[t] ?? a.findings.filter((f) => f.tier === t).length })).filter((x) => x.n > 0);
  return (
    <Stack space="space.200">
      <Heading size="large">{headlineSentence(a, v.case.leaverName, false, v.scope ? [...v.scope.projects, ...v.scope.spaces] : undefined)}</Heading>
      <Inline space="space.100" shouldWrap>
        {(Object.entries(a.headline.byMode) as Array<[BreakMode, number]>).filter(([, n]) => n > 0).map(([m, n]) => (
          <Button key={m} appearance={mode === m ? 'primary' : 'default'} onClick={() => setMode(mode === m ? undefined : m)}>{`${m} ${n}`}</Button>
        ))}
      </Inline>
      {tiers.length > 0 && <DonutChart data={tiers.map((t) => [t.tier, t.n])} labelAccessor={0} valueAccessor={1} colorAccessor={0} title="Severity (each thing counted once)" />}
      <FindingsTable v={v} findings={mode ? a.findings.filter((f) => f.mode === mode) : a.findings} />
      {v.graph && (v.graph.ok
        ? <SectionMessage appearance="success"><Text>{`Teamwork Graph: used for co-authors and teams${v.graph.reason ? ` (${v.graph.reason})` : ''}. Items it contributed show a "graph" chip.`}</Text></SectionMessage>
        : <SectionMessage appearance="warning"><Text>{v.graph.reason ?? 'Graph unavailable: suggestions use Jira and Confluence history only.'}</Text></SectionMessage>)}
      <Heading size="small">{`Coverage (${a.headline.unknownSurfaces} not fully checked)`}</Heading>
      <CoverageTable {...props} />
      {v.activityNote && <SectionMessage appearance="warning"><Text>{v.activityNote}</Text></SectionMessage>}
      <Button appearance="primary" onClick={() => setStep('successors')}>Choose successors →</Button>
    </Stack>
  );
}

const nameOf = (v: CaseView, id?: string) => (id ? v.snapshot?.people[id]?.displayName ?? 'Unknown user' : 'nobody');

function DecisionEditor({ v, row, act, busy }: StepProps & { row: Row }) {
  const current = v.decisions[row.key];
  const best = row.suggestions.find((s) => s.eligible);
  const [kind, setKind] = useState<string>(current ? (current.kind === 'TRANSFER' ? 'PICK' : current.kind) : row.defaultDecision === 'PICK' ? 'PICK' : 'DEFAULT');
  const [to, setTo] = useState<string>();
  const [reason, setReason] = useState('');
  const save = (d: RowDecision | null) => act('Saving decision', () => api.setDecision(v.case.id, row.key, d));
  const options = [
    { label: best ? `Use suggestion: ${nameOf(v, best.accountId)}` : 'No suggestion', value: 'DEFAULT' },
    { label: 'Someone else…', value: 'PICK' },
    { label: 'Needs walkthrough', value: 'WALKTHROUGH' },
    { label: 'Keep as is', value: 'KEEP' },
    { label: 'Not needed', value: 'NOT_NEEDED' },
  ];
  return (
    <Stack space="space.050">
      <Select options={options} value={options.find((o) => o.value === kind)} onChange={(o: { value: string }) => setKind(o.value)} />
      {(kind === 'PICK' || kind === 'TRANSFER' || kind === 'WALKTHROUGH') && (
        <UserPicker label="Successor" name={`to-${row.key}`} onChange={(u: { id?: string; accountId?: string } | undefined) => setTo(u?.id ?? u?.accountId)} />
      )}
      {(kind === 'KEEP' || kind === 'NOT_NEEDED') && <Textfield placeholder="Why? (required)" onChange={(e) => { const t = e.target.value; setReason(t); }} />}
      <ButtonGroup>
        <Button isDisabled={!!busy} onClick={() => {
          if (kind === 'DEFAULT') return save(null);
          if (kind === 'KEEP' || kind === 'NOT_NEEDED') return save({ kind, reason, by: '' });
          if (kind === 'WALKTHROUGH') return save(to ? { kind, to, by: '' } : { kind, by: '' });
          return to ? save({ kind: 'TRANSFER', to, by: '' }) : Promise.resolve();
        }}>Save</Button>
        {current && <Text>{`Saved: ${current.kind.toLowerCase()}${'to' in current && current.to ? ` → ${nameOf(v, current.to)}` : ''}`}</Text>}
      </ButtonGroup>
    </Stack>
  );
}

function BulkBar({ v, act, busy, rows }: StepProps & { rows: Row[] }) {
  const [scope, setScope] = useState('*');
  const [kind, setKind] = useState<'TRANSFER' | 'KEEP' | 'NOT_NEEDED'>('TRANSFER');
  const [to, setTo] = useState<string>();
  const [reason, setReason] = useState('');
  const scopes = [...new Set(rows.map((r) => r.scope).filter((x): x is string => !!x))].sort();
  const target = rows.filter((r) => !v.decisions[r.key] && (scope === '*' || r.scope === scope));
  const scopeOptions = [{ label: 'All rows', value: '*' }, ...scopes.map((x) => ({ label: `Only ${x}`, value: x }))];
  const kindOptions = [{ label: 'Give to…', value: 'TRANSFER' }, { label: 'Keep as is', value: 'KEEP' }, { label: 'Not needed', value: 'NOT_NEEDED' }];
  const ready = kind === 'TRANSFER' ? !!to : !!reason.trim();
  return (
    <Inline space="space.100" alignBlock="end" shouldWrap>
      <Box xcss={{ width: '180px' }}><Select options={scopeOptions} value={scopeOptions.find((o) => o.value === scope)} onChange={(o: { value: string }) => setScope(o.value)} /></Box>
      <Box xcss={{ width: '160px' }}><Select options={kindOptions} value={kindOptions.find((o) => o.value === kind)} onChange={(o: { value: 'TRANSFER' | 'KEEP' | 'NOT_NEEDED' }) => setKind(o.value)} /></Box>
      {kind === 'TRANSFER'
        ? <Box xcss={{ width: '280px' }}><UserPicker label="Successor" name="bulk-to" onChange={(u: { id?: string; accountId?: string } | undefined) => setTo(u?.id ?? u?.accountId)} /></Box>
        : <Box xcss={{ width: '280px' }}><Textfield placeholder="Why? (required)" onChange={(e) => { const t = e.target.value; setReason(t); }} /></Box>}
      <Button isDisabled={!!busy || !ready || target.length === 0} onClick={() => act('Saving decisions', () => api.setDecisions(v.case.id, target.map((r) => r.key),
        kind === 'TRANSFER' ? { kind, to: to!, by: '' } : { kind, reason, by: '' }))}>
        {`Apply to ${target.length} row(s) without a decision`}
      </Button>
    </Inline>
  );
}

/** The successor's answer from the Incoming handovers page, while they are still the row's successor. */
function Answer({ v, rowKey }: { v: CaseView; rowKey: string }) {
  const a = v.acceptances?.[rowKey];
  const d = v.decisions[rowKey];
  if (!a || !d || !('to' in d) || d.to !== a.to) return null;
  return a.state === 'accepted'
    ? <Lozenge appearance="success">accepted</Lozenge>
    : <Inline space="space.050" alignBlock="center"><Lozenge appearance="removed" isBold>declined</Lozenge><Text>{a.reason ?? ''}</Text></Inline>;
}

function SuccessorsStep(props: StepProps) {
  const { v, act, busy } = props;
  const a = v.analysis;
  if (!a) return <SectionMessage appearance="information"><Text>Run the scan first.</Text></SectionMessage>;
  const rows = a.rows.filter((r) => r.suggestions.length > 0 || r.defaultDecision !== 'NONE' || r.actions.length > 0);
  const noEvidence = rows.length > 0 && rows.every((r) => r.suggestions.length === 0);
  return (
    <Stack space="space.200">
      <Text>Pick who takes over each item. Suggestions come only from facts we read; every reason is listed with its points.</Text>
      {noEvidence && <SectionMessage appearance="information"><Text>Nobody else appears in this person's work (comments, shared filters, project roles, co-authors, teams), so there is no evidence to suggest anyone. Pick a successor below.</Text></SectionMessage>}
      {v.case.isDemo && (
        <SectionMessage appearance="discovery" title="Demo on a one-person site?">
          <Text>Give every row to a simulated successor to see the plan and the dry run. Execute will skip those rows and change nothing; invite a colleague (any email you control) to move things for real.</Text>
          <Button isDisabled={!!busy} onClick={() => act('Simulating a successor', () => api.simulate(v.case.id))}>Use a simulated successor</Button>
        </SectionMessage>
      )}
      <BulkBar {...props} rows={rows} />
      <DynamicTable
        head={{ cells: [{ key: 't', content: 'Object' }, { key: 'sc', content: 'In' }, { key: 'a', content: 'Change' }, { key: 's', content: 'Suggested' }, { key: 'w', content: 'Why' }, { key: 'd', content: 'Decision' }] }}
        emptyView={<Text>Nothing to hand over.</Text>}
        rowsPerPage={20}
        rows={rows.map((r) => {
          const s = r.suggestions[0];
          return {
            key: r.key,
            cells: [
              { key: 't', content: <Link href={r.url} openNewTab>{r.title}</Link> },
              { key: 'sc', content: r.scope ?? '' },
              { key: 'a', content: r.actions.map((x) => ACTION_TEXT[x.action]).join(', ') || 'Report only' },
              { key: 's', content: s ? <Inline space="space.050" alignBlock="center"><User accountId={s.accountId} /><Lozenge appearance={s.confidence === 'HIGH' ? 'success' : s.confidence === 'MEDIUM' ? 'inprogress' : 'default'}>{`${s.confidence} · ${s.points}`}</Lozenge></Inline> : <Text>Pick someone</Text> },
              { key: 'w', content: <Text>{s ? s.reasons.map((x) => `${x.text} (${x.points ?? 0})`).join('; ') + (s.needs?.length ? ` · needs: ${s.needs.map((n) => `${n.detail} in ${n.target}`).join(', ')}` : '') : 'No evidence for anyone yet.'}</Text> },
              { key: 'd', content: <Stack space="space.050"><DecisionEditor {...props} row={r} /><Answer v={v} rowKey={r.key} /></Stack> },
            ],
          };
        })}
      />
      <Button appearance="primary" isDisabled={!!busy} onClick={() => act('Building the plan', () => api.buildPlan(v.case.id), 'approve')}>Build plan →</Button>
    </Stack>
  );
}

function PlanTable({ v, items, extra }: { v: CaseView; items: PlanItem[]; extra?: (i: PlanItem) => React.ReactNode }) {
  const title = (i: PlanItem) => i.title ?? v.analysis?.rows.find((r) => r.key === `${i.ref.surface}:${i.ref.id}`)?.title ?? `${i.ref.surface} ${i.ref.id}`;
  return (
    <DynamicTable
      head={{ cells: [{ key: 'o', content: '#' }, { key: 't', content: 'Object' }, { key: 'a', content: 'Change' }, { key: 'f', content: 'From → to' }, { key: 'w', content: 'Warnings' }, { key: 's', content: 'State' }, ...(extra ? [{ key: 'x', content: '' }] : [])] }}
      emptyView={<Text>No plan yet.</Text>}
      rowsPerPage={30}
      rows={items.map((i) => ({
        key: i.id,
        cells: [
          { key: 'o', content: String(i.order) },
          { key: 't', content: i.url ? <Link href={i.url} openNewTab>{title(i)}</Link> : title(i) },
          { key: 'a', content: `${ACTION_TEXT[i.action]}${i.detail ? ` (${i.detail})` : ''}` },
          { key: 'f', content: i.to ? `${nameOf(v, i.from)} → ${nameOf(v, i.to)}` : (i.reason ?? '') },
          { key: 'w', content: <Inline space="space.050" shouldWrap>{(i.warnings ?? []).map((w) => <Lozenge key={w} appearance="moved">{w}</Lozenge>)}</Inline> },
          { key: 's', content: <Stack space="space.0"><Lozenge appearance={STATE_LOZENGE[i.state]}>{i.state === 'VERIFIED' ? 'moved and checked' : i.state.toLowerCase()}</Lozenge>{i.error && <Text>{i.error}</Text>}</Stack> },
          ...(extra ? [{ key: 'x', content: extra(i) }] : []),
        ],
      }))}
    />
  );
}

function ApproveStep({ v, act, busy }: StepProps) {
  const writes = v.plan.filter((i) => !['MANUAL', 'KEEP', 'NOT_NEEDED'].includes(i.action));
  const counts = new Map<string, number>();
  for (const i of v.plan) counts.set(ACTION_TEXT[i.action], (counts.get(ACTION_TEXT[i.action]) ?? 0) + 1);
  return (
    <Stack space="space.200">
      <Text>{`${writes.length} change(s) in the plan: ${[...counts.entries()].map(([k, n]) => `${n} × ${k}`).join(', ') || 'none'}.`}</Text>
      {v.planBlocked.length > 0 && (
        <SectionMessage appearance="warning" title={`${v.planBlocked.length} row(s) need a decision`}>
          {v.planBlocked.map((b) => <Text key={b.rowKey}>{`${b.rowKey}: ${b.reason}`}</Text>)}
        </SectionMessage>
      )}
      <PlanTable v={v} items={v.plan} />
      <Button appearance="primary" isDisabled={!!busy || v.plan.length === 0} onClick={() => act('Approving', () => api.approve(v.case.id), 'dryrun')}>Approve plan</Button>
    </Stack>
  );
}

const PRECHECK_TEXT: Record<string, [string, Appearance]> = {
  ok: ['ready', 'success'], 'already-done': ['already done', 'default'], drifted: ['changed since the scan', 'moved'], error: ['problem', 'removed'],
};

function DryRunStep({ v, act, busy, setStep }: StepProps) {
  const fresh = !!v.flow.dryRunAt && !!v.flow.planAt && v.flow.dryRunAt >= v.flow.planAt;
  const leaverInactive = v.snapshot ? !v.snapshot.leaver.active : false;
  return (
    <Stack space="space.200">
      <Text>The dry run reads each object again and checks the change would work. It writes nothing.</Text>
      {leaverInactive && <SectionMessage appearance="warning"><Text>The person is deactivated: undo will not be possible for owner, lead and assignee changes.</Text></SectionMessage>}
      <ButtonGroup>
        <Button appearance="primary" isDisabled={!!busy || !v.flow.approvedAt} onClick={() => act('Dry run', () => loop(() => api.dryRun(v.case.id), (r) => r.done, () => undefined))}>Run dry run</Button>
        <Button isDisabled={!fresh} onClick={() => setStep('execute')}>Go to execute →</Button>
      </ButtonGroup>
      {!v.flow.approvedAt && <Text>Approve the plan first.</Text>}
      <PlanTable v={v} items={v.plan} extra={(i) => {
        const r = v.dryRun?.results[i.id];
        if (!r) return '';
        const [t, ap] = PRECHECK_TEXT[r.status] ?? [r.status, 'default'];
        return <Stack space="space.0"><Lozenge appearance={ap}>{t}</Lozenge>{r.now && <Text>{`now: ${nameOf(v, r.now)}`}</Text>}{r.message && <Text>{r.message}</Text>}</Stack>;
      }} />
    </Stack>
  );
}

function ExecuteStep({ v, act, busy, setStep }: StepProps) {
  const fresh = !!v.flow.dryRunAt && !!v.flow.planAt && !!v.flow.approvedAt && v.flow.dryRunAt >= v.flow.planAt && v.flow.dryRunAt >= v.flow.approvedAt;
  const writes = v.plan.filter((i) => !['MANUAL', 'KEEP', 'NOT_NEEDED', 'KNOWLEDGE_TASK'].includes(i.action));
  const settled = writes.filter((i) => i.state !== 'APPROVED' && i.state !== 'PLANNED').length;
  const verified = v.plan.filter((i) => i.state === 'VERIFIED').length;
  return (
    <Stack space="space.200">
      <Text>Each change is checked again right before it is written, then read back. Items someone changed since the scan are skipped, never overwritten.</Text>
      <ButtonGroup>
        <Button appearance="primary" isDisabled={!!busy || !fresh} onClick={() => act('Executing', () => loop(() => api.execute(v.case.id), (r) => r.done, () => undefined))}>Execute</Button>
        <Button isDisabled={!!busy || !v.plan.some((i) => i.state === 'FAILED')} onClick={() => act('Retrying failed items', async () => {
          await api.retry(v.case.id);
          await loop(() => api.execute(v.case.id), (r) => r.done, () => undefined);
        })}>Retry failed</Button>
        <Button appearance="warning" isDisabled={!!busy || verified === 0} onClick={() => act('Undoing all', () => api.undo(v.case.id))}>Undo all</Button>
        <Button onClick={() => setStep('handover')}>Handover →</Button>
      </ButtonGroup>
      {!fresh && <Text>Run a dry run after the last plan change first.</Text>}
      {writes.length > 0 && <ProgressBar value={settled / writes.length} ariaLabel={`${settled} of ${writes.length} changes done`} />}
      <PlanTable v={v} items={v.plan} extra={(i) => i.state === 'VERIFIED'
        ? <Button appearance="subtle" isDisabled={!!busy} onClick={() => act('Undoing', () => api.undo(v.case.id, i.id))}>Undo</Button>
        : ''} />
    </Stack>
  );
}

function VerdictStep({ v, act, busy }: StepProps) {
  const a = v.analysis;
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!a) return <SectionMessage appearance="information"><Text>Run the scan first.</Text></SectionMessage>;
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={VERDICT_LOZENGE[a.verdict.value] ?? 'default'} isBold>{a.verdict.value.replace('_', ' ')}</Lozenge>
        <Text>{verdictSentence(a)}</Text>
      </Inline>
      <Box>{a.verdict.reasons.map((r, i) => <Text key={i}>{`• ${r.text}`}</Text>)}</Box>
      <ButtonGroup>
        <Button appearance="primary" isDisabled={!!busy} onClick={() => act('Re-checking (verify scan)', async () => {
          await api.scanStart(v.case.id);
          await loop(() => api.scanStep(v.case.id), (r) => r.done, () => undefined);
        })}>Re-check now</Button>
        <Button isDisabled={!!busy} onClick={() => act('Updating verdict', () => api.refreshVerdict(v.case.id))}>Update verdict</Button>
      </ButtonGroup>
      {v.flow.verifyScanAt && <Text>{`Last verify scan: ${v.flow.verifyScanAt}`}</Text>}
      <Heading size="small">Checklist (things with no API)</Heading>
      <DynamicTable
        head={{ cells: [{ key: 't', content: 'Item' }, { key: 's', content: 'State' }, { key: 'a', content: '' }] }}
        rows={a.checklist.map((item) => {
          const t = v.checklist[item.key];
          return {
            key: item.key,
            cells: [
              { key: 't', content: item.url ? <Link href={item.url} openNewTab>{item.title}</Link> : item.title },
              { key: 's', content: t ? <Text>{`${t.state === 'done' ? 'done' : 'not applicable'} · ${nameOf(v, t.by)} · ${t.at.slice(0, 10)}${t.note ? ` · ${t.note}` : ''}`}</Text> : <Lozenge>open</Lozenge> },
              { key: 'a', content: t
                ? <Button appearance="subtle" isDisabled={!!busy} onClick={() => act('Updating checklist', () => api.tick(v.case.id, item.key, null))}>Reopen</Button>
                : (
                  <Inline space="space.050">
                    <Button isDisabled={!!busy} onClick={() => act('Updating checklist', () => api.tick(v.case.id, item.key, 'done', notes[item.key]))}>Done</Button>
                    <Textfield placeholder="Note (needed for N/A)" onChange={(e) => { const x = e.target.value; setNotes((n) => ({ ...n, [item.key]: x })); }} />
                    <Button isDisabled={!!busy || !notes[item.key]?.trim()} onClick={() => act('Updating checklist', () => api.tick(v.case.id, item.key, 'na', notes[item.key]))}>N/A</Button>
                  </Inline>
                ) },
            ],
          };
        })}
      />
      <Heading size="small">Coverage</Heading>
      <CoverageTable v={v} act={act} busy={busy} setStep={() => undefined} />
      <AutomationCard v={v} act={act} busy={busy} setStep={() => undefined} />
      {!v.automation && !v.attestations.J15 && (
        <Inline space="space.050">
          <Textfield placeholder="Or: how did you check automation rules?" onChange={(e) => { const x = e.target.value; setNotes((n) => ({ ...n, J15: x })); }} />
          <Button isDisabled={!!busy || !notes.J15?.trim()} onClick={() => act('Recording your check', () => api.attest(v.case.id, 'J15' as SurfaceId, notes.J15 ?? ''))}>I checked automation by hand</Button>
        </Inline>
      )}
      {v.attestations.J15 && <Text>{`Automation rules checked by hand: "${v.attestations.J15.note}"`}</Text>}
      {v.case.ticketKey && <GateCard v={v} act={act} busy={busy} setStep={() => undefined} />}
    </Stack>
  );
}

function HandoverStep({ v, act, busy, setStep }: StepProps) {
  const [space, setSpace] = useState<string>();
  const [csv, setCsv] = useState<{ caseCsv: string; auditCsv: string }>();
  const key = space ?? v.runbook?.spaceKey ?? v.runbookSpaceDefault ?? '';
  const noConfluence = !!v.snapshot?.coverage.find((c) => c.surface === 'C1')?.notApplicable;
  return (
    <Stack space="space.200">
      <Text>Publish a handover page in Confluence: what moved, what was kept, who to ask now, what only the person knew, and what could not be checked. Publishing again updates the same page.</Text>
      {!v.announced && <SectionMessage appearance="warning"><Text>This case is confidential: the runbook, ticket comments and walkthrough tasks wait until you press Announce (top of the case). Ownership moves are made quietly: no notification emails for reassigned work items.</Text></SectionMessage>}
      <Inline space="space.100" alignBlock="end">
        <Box xcss={{ width: '220px' }}>
          <Textfield placeholder={v.runbook?.spaceKey ?? v.runbookSpaceDefault ?? 'Space key, e.g. OPS'} onChange={(e) => { const t = e.target.value; setSpace(t.trim().toUpperCase()); }} />
        </Box>
        <Button appearance="primary" isDisabled={!!busy || !key || noConfluence} onClick={() => act('Publishing the runbook', () => api.publishRunbook(v.case.id, key))}>{v.runbook ? 'Update runbook' : 'Publish runbook'}</Button>
      </Inline>
      {noConfluence && <SectionMessage appearance="information"><Text>Confluence isn't on this site, so there is nowhere to publish the runbook. The CSV export below has the same plan.</Text></SectionMessage>}
      {v.runbook?.url && <Inline space="space.050"><Text>Runbook:</Text><Link href={v.runbook.url} openNewTab>{`open the page in ${v.runbook.spaceKey}`}</Link></Inline>}
      <Heading size="small">CSV export</Heading>
      <Button isDisabled={!!busy} onClick={() => act('Building CSV', async () => setCsv(await api.csv(v.case.id)))}>Show case.csv and audit.csv</Button>
      {csv && (
        <Stack space="space.100">
          <Text>case.csv (one row per plan item; copy with the button on the block)</Text>
          <CodeBlock language="text" text={csv.caseCsv} />
          <Text>audit.csv (the hash-chained log for this case)</Text>
          <CodeBlock language="text" text={csv.auditCsv} />
        </Stack>
      )}
      <Button onClick={() => setStep('verdict')}>Verdict →</Button>
    </Stack>
  );
}

/** Automation for Jira's own account: what the sample re-export puts where the leaver was. */
const AUTOMATION_APP = '557058:00000000-0000-4000-8000-000000000002';

function decodeFile(data: string): string {
  const b64 = data.includes(',') && data.startsWith('data:') ? data.slice(data.indexOf(',') + 1) : data;
  return new TextDecoder().decode(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)));
}

/**
 * Automation (plan §13.2): the export is parsed here in the browser; only rule ids, names, scope, state and
 * hit paths go to the server. Re-uploading after fixing compares with the last upload.
 */
function AutomationCard({ v, act, busy }: StepProps) {
  const leaver = v.case.leaverId;
  const upload = (text: string, source: 'EXPORT' | 'DEMO') => act('Reading the automation export', async () => {
    const scan = parseAutomationExport(text, leaver, { source, uploadedAt: new Date().toISOString() });
    if (scan.warnings.length > 0 && scan.ruleCount === 0) throw new Error(scan.warnings.join(' '));
    await api.setAutomation(v.case.id, scan);
  });
  const sample = (after: boolean) => JSON.stringify(sampleExport).replaceAll('{{LEAVER_ACCOUNT_ID}}', after ? AUTOMATION_APP : leaver);
  const scan = v.automation;
  const site = v.snapshot?.siteUrl ?? '';
  const name = v.case.leaverName;
  const findings = (v.analysis?.findings ?? []).filter((f) => f.surface === 'J15');
  const anyActorOrOwner = scan?.rules.some((r) => r.hits.some((h) => h.kind === 'actor' || h.kind === 'owner'));
  return (
    <Stack space="space.100">
      <Heading size="small">Automation rules (J15)</Heading>
      <Text>Apps can't read automation rules. Export them (Jira settings → System → Automation → ••• → Export flows) and pick the file here: it is read in your browser and only the rules that name the person are kept. We never change rules.</Text>
      <FilePicker label="Automation export (.json)" onChange={(files: Array<{ data: string; name: string }>) => { const f = files[0]; if (f) void upload(decodeFile(f.data), 'EXPORT'); }} />
      <ButtonGroup>
        <Button isDisabled={!!busy} onClick={() => upload(sample(false), 'DEMO')}>Use the sample export (demo)</Button>
        <Button isDisabled={!!busy || !scan} onClick={() => upload(sample(true), 'DEMO')}>Use the sample re-export after fixing (demo)</Button>
        <Button appearance="subtle" isDisabled={!!busy || !scan} onClick={() => act('Removing the upload', () => api.setAutomation(v.case.id, null))}>Remove upload</Button>
      </ButtonGroup>
      {scan && (
        <Text>{`${scan.source === 'DEMO' ? 'DEMO sample' : 'Export'} uploaded ${scan.uploadedAt.slice(0, 16).replace('T', ' ')}: ${scan.ruleCount} rule(s) read, ${scan.rules.length} name ${name}.${scan.warnings.length ? ` Note: ${scan.warnings.join(' ')}` : ''}`}</Text>
      )}
      {v.automationCompare && (
        <SectionMessage appearance={v.automationCompare.remaining.length === 0 ? 'success' : 'information'}>
          <Text>{`Since the previous upload: ${v.automationCompare.resolved.length} reference(s) fixed (verified by re-export), ${v.automationCompare.remaining.length} still there.`}</Text>
        </SectionMessage>
      )}
      {scan && scan.rules.length > 0 && (
        <Stack space="space.100">
          {anyActorOrOwner && <Text>{transferUserHint(site, name)}</Text>}
          {scan.rules.map((r) => {
            const decision = v.decisions[`J15:${r.ruleId}`];
            const successor = decision && 'to' in decision && decision.to ? v.snapshot?.people[decision.to]?.displayName : undefined;
            const kinds = [...new Set(r.hits.map((h) => h.kind))];
            const modes = findings.filter((f) => f.ref.id === r.ruleId).map((f) => f.mode);
            return (
              <Box key={r.ruleId}>
                <Inline space="space.100" alignBlock="center">
                  <Text>{`${r.name} (${r.state.toLowerCase()}, ${r.scope})`}</Text>
                  {modes.map((m) => <Lozenge key={m} appearance={MODE_LOZENGE[m]}>{m}</Lozenge>)}
                  {scan.source === 'DEMO' && <Lozenge appearance="new">demo</Lozenge>}
                </Inline>
                {kinds.map((k) => (
                  <List key={k} type="ordered">
                    {manualSteps(r, k, site, name, successor).map((step, i) => <ListItem key={i}>{step}</ListItem>)}
                  </List>
                ))}
              </Box>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}

/** Override the deactivation gate with a reason (plan §16.4); audited, shown on the ticket panel. */
function GateCard({ v, act, busy }: StepProps) {
  const [reason, setReason] = useState('');
  return (
    <Stack space="space.100">
      <Heading size="small">{`Deactivation gate on ${v.case.ticketKey}`}</Heading>
      <Text>The ticket can't pass the "offboarding is ready" step until the verdict is READY. In an emergency you can let it through with a reason (recorded in the audit log).</Text>
      {v.override
        ? (
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance="moved">overridden</Lozenge>
            <Text>{`"${v.override.reason}" (${v.override.at.slice(0, 10)})`}</Text>
            <Button appearance="subtle" isDisabled={!!busy} onClick={() => act('Removing the override', () => api.overrideGate(v.case.id, null))}>Remove override</Button>
          </Inline>
        )
        : (
          <Inline space="space.050">
            <Textfield placeholder="Reason (required)" onChange={(e) => { const t = e.target.value; setReason(t); }} />
            <Button appearance="warning" isDisabled={!!busy || !reason.trim()} onClick={() => act('Overriding the gate', () => api.overrideGate(v.case.id, reason))}>Override gate</Button>
          </Inline>
        )}
    </Stack>
  );
}
