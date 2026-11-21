// Handover runbook as Confluence storage format (plan §12.6). Every value is escaped; links only http(s).
import type {
  Analysis, Attestation, ChecklistItem, ChecklistTick, Coverage, OrgSnapshot, PlanItem, Verdict,
} from '../../shared/types';
import { PRODUCT_NAME } from '../../shared/brand';
import { cmpStr, nameOf, refKey, SURFACE_NAMES } from '../util';

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function link(title: string, url: string | undefined): string {
  return url && /^https?:\/\//i.test(url) ? `<a href="${esc(url)}">${esc(title)}</a>` : esc(title);
}

function table(head: string[], rows: string[][]): string {
  if (rows.length === 0) return '<p><em>None.</em></p>';
  const th = head.map((h) => `<th>${esc(h)}</th>`).join('');
  const tr = rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
  return `<table><tbody><tr>${th}</tr>${tr}</tbody></table>`;
}

const VERDICT_COLOUR: Record<Verdict, string> = { READY: 'Green', NOT_READY: 'Red', CANNOT_DETERMINE: 'Yellow' };
const VERDICT_TEXT: Record<Verdict, string> = { READY: 'READY', NOT_READY: 'NOT READY', CANNOT_DETERMINE: 'CANNOT DETERMINE' };

const ACTION_TEXT: Record<string, string> = {
  FILTER_OWNER: 'filter owner', DASHBOARD_OWNER: 'dashboard owner', PROJECT_LEAD: 'project lead',
  COMPONENT_LEAD: 'component lead', ISSUE_ASSIGNEE: 'assignee', USER_FIELD: 'user field',
  ROLE_ACTOR_ADD: 'added to role', PERMISSION_GRANT_ADD: 'granted the same permission', PAGE_OWNER: 'page owner', PAGE_RESTRICTION_ADD: 'added to page restriction',
  SPACE_ADMIN_ADD: 'added as space admin', KNOWLEDGE_TASK: 'walkthrough task', MANUAL: 'manual step',
};

export interface RunbookInput {
  snapshot: OrgSnapshot;
  analysis: Analysis;
  items: PlanItem[];
  date: string;
  caseOwnerName: string;
  caseUrl?: string;
  lastDay?: string;
  checklist: ChecklistItem[];
  ticks: Record<string, ChecklistTick>;
  attestations?: Partial<Record<string, Attestation>>;
  tasks?: Record<string, { key: string; url?: string; status?: string }>; // plan item id -> created task
}

export function runbookTitle(leaverName: string, date: string): string {
  return `Handover: ${leaverName} (${date})`;
}

export function buildRunbook(input: RunbookInput): string {
  const { snapshot, analysis, items } = input;
  const name = snapshot.leaver.displayName;
  const objTitle = (p: PlanItem) => {
    const row = analysis.rows.find((r) => r.key === refKey(p.ref));
    const obj = snapshot.objects.find((o) => refKey(o.ref) === refKey(p.ref));
    return { title: row?.title ?? obj?.title ?? p.title ?? p.ref.id, url: row?.url ?? obj?.url ?? p.url };
  };
  const parts: string[] = [];

  // 1. Status panel
  const v = analysis.verdict.value;
  parts.push(
    '<ac:structured-macro ac:name="info"><ac:rich-text-body>',
    `<p><strong>Readiness:</strong> <ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">${VERDICT_COLOUR[v]}</ac:parameter><ac:parameter ac:name="title">${VERDICT_TEXT[v]}</ac:parameter></ac:structured-macro></p>`,
    `<p><strong>Person:</strong> ${esc(name)}${input.lastDay ? ` · <strong>Last day:</strong> ${esc(input.lastDay)}` : ''} · <strong>Case owner:</strong> ${esc(input.caseOwnerName)}${input.caseUrl ? ` · ${link('Open the case', input.caseUrl)}` : ''}</p>`,
    '</ac:rich-text-body></ac:structured-macro>',
  );

  // 2. What moved
  const moved = items.filter((p) => p.state === 'VERIFIED' && p.action !== 'KEEP' && p.action !== 'NOT_NEEDED' && p.action !== 'MANUAL' && p.action !== 'KNOWLEDGE_TASK')
    .sort((a, b) => a.order - b.order);
  parts.push(`<h2>What moved</h2>`, table(['Product', 'Object', 'What changed', 'From', 'To'], moved.map((p) => {
    const o = objTitle(p);
    return [esc(p.ref.product), link(o.title, o.url), esc(`${ACTION_TEXT[p.action] ?? p.action}${p.detail ? ` (${p.detail})` : ''}`), esc(nameOf(snapshot, p.from)), esc(nameOf(snapshot, p.to))];
  })));

  // 3. Kept / not needed
  const kept = items.filter((p) => p.action === 'KEEP' || p.action === 'NOT_NEEDED').sort((a, b) => cmpStr(refKey(a.ref), refKey(b.ref)));
  parts.push('<h2>Kept as is or not needed</h2>', table(['Object', 'Decision', 'Reason'], kept.map((p) => {
    const o = objTitle(p);
    return [link(o.title, o.url), p.action === 'KEEP' ? 'Kept as is' : 'Not needed', esc(p.reason ?? '')];
  })));

  // 4. Who to ask now
  const areas = new Map<string, Set<string>>();
  for (const p of moved) {
    const obj = snapshot.objects.find((o) => refKey(o.ref) === refKey(p.ref));
    const area = obj?.projectKey ? `Jira project ${obj.projectKey}` : obj?.spaceKey ? `Confluence space ${obj.spaceKey}` : p.ref.product === 'jira' ? 'Jira (filters and dashboards)' : 'Other';
    if (!p.to) continue;
    areas.set(area, (areas.get(area) ?? new Set()).add(nameOf(snapshot, p.to)));
  }
  parts.push('<h2>Who to ask now</h2>', table(['Area', 'Ask'], [...areas.entries()].sort((a, b) => cmpStr(a[0], b[0])).map(([a, ns]) => [esc(a), esc([...ns].sort(cmpStr).join(', '))])));

  // 5. Only <name> knew
  const knowledge = analysis.findings.filter((f) => f.mode === 'KNOWLEDGE').sort((a, b) => b.severity - a.severity || cmpStr(refKey(a.ref), refKey(b.ref)));
  parts.push(`<h2>Only ${esc(name)} knew</h2>`, table(['Object', 'Why', 'Walkthrough'], knowledge.map((f) => {
    const task = items.find((p) => p.action === 'KNOWLEDGE_TASK' && refKey(p.ref) === refKey(f.ref));
    const created = task ? input.tasks?.[task.id] : undefined;
    const walk = task ? `${esc(nameOf(snapshot, task.to))}${created ? ` · ${link(created.key, created.url)}${created.status ? ` (${esc(created.status)})` : ''}` : ''}` : 'Not planned';
    return [link(f.title, f.url), esc(f.reasons.map((r) => r.text).join('; ')), walk];
  })));

  // 6. Check by hand
  parts.push('<h2>Check by hand</h2>', table(['Item', 'State', 'By', 'When', 'Note'], input.checklist.map((c) => {
    const t = input.ticks[c.key];
    return [link(c.title, c.url), t ? (t.state === 'done' ? 'Done' : 'Not applicable') : 'Open', esc(t ? nameOf(snapshot, t.by) : ''), esc(t?.at ?? ''), esc(t?.note ?? '')];
  })));

  // 7. What we could not check
  const gaps: Coverage[] = snapshot.coverage.filter((c) => c.status !== 'complete' && !c.notApplicable).sort((a, b) => cmpStr(a.surface, b.surface));
  parts.push('<h2>What we could not check</h2>', table(['Surface', 'Status', 'Why'], gaps.map((c) => {
    const att = input.attestations?.[c.surface];
    return [esc(SURFACE_NAMES[c.surface]), esc(c.status), esc(`${c.reason ?? ''}${att ? ` · checked by hand by ${nameOf(snapshot, att.by)}: ${att.note}` : ''}`)];
  })));

  parts.push(`<hr /><p><em>Generated by ${esc(PRODUCT_NAME)} on ${esc(input.date)}. Nothing here was written by AI.</em></p>`);
  return parts.join('');
}
