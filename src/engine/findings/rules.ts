// Finding rules per surface (plan §9.3). Each rule looks at one object and returns zero or more raw
// findings. Severity terms beyond the base are added in severity.ts.
import type {
  AutomationHitKind, AutomationRuleHit, BreakMode, FixAction, FixKind, ObjectRef, OrgSnapshot,
  OwnedObject, Principal, Reason, Settings, Source, SurfaceId,
} from '../../shared/types';
import type { Indexed } from '../normalize';
import { cmpStr, isRunbook, refKey } from '../util';

export interface RuleCtx {
  leaverId: string;
  snapshot: OrgSnapshot;
  idx: Indexed;
  settings: Settings;
}

export interface RawFinding {
  ref: ObjectRef;
  surface: SurfaceId;
  title: string;
  url: string;
  mode: BreakMode;
  base: number;
  reasons: Reason[]; // base reason first, then rule-specific facts
  sources: Source[];
  fix: FixKind;
  fixActions: FixAction[];
  obj?: OwnedObject;
  rule?: AutomationRuleHit;
}

const BROAD_SHARES = new Set(['global', 'authenticated', 'project', 'group', 'role']);

export function hasBroadShare(obj: OwnedObject): boolean {
  return (obj.shares ?? []).some((s) => BROAD_SHARES.has(s.type));
}

/**
 * Only the leaver, no other person and no group/role. App accounts are ignored (`ignore`): Confluence adds
 * apps as space admins, and an app can't take over for a person (I-9, FAILURES F-008).
 */
export function soleLeaver(principals: Principal[] | undefined, leaverId: string, ignore: (accountId: string) => boolean = () => false): boolean {
  const list = (principals ?? []).filter((p) => !(p.kind === 'user' && p.id !== leaverId && ignore(p.id)));
  if (list.length === 0) return false;
  const users = list.filter((p) => p.kind === 'user');
  const others = list.filter((p) => p.kind !== 'user');
  return others.length === 0 && users.length > 0 && users.every((p) => p.id === leaverId);
}

function finding(
  obj: OwnedObject, surface: SurfaceId, mode: BreakMode, base: number, reason: Omit<Reason, 'points'>,
  fix: FixKind, fixActions: FixAction[], extra: Reason[] = [],
): RawFinding {
  return {
    ref: obj.ref, surface, title: obj.title, url: obj.url, mode, base,
    reasons: [{ ...reason, points: base }, ...extra],
    sources: obj.sources, fix, fixActions, obj,
  };
}

/** App and bot accounts never count as "someone else who can act" (I-9). */
const isApp = (ctx: RuleCtx) => (id: string) => id === ctx.settings.appAccountId || ctx.snapshot.people[id]?.accountType === 'app';

const self = (obj: OwnedObject, action: FixAction['action'], detail?: string): FixAction =>
  detail === undefined ? { ref: obj.ref, action } : { ref: obj.ref, action, detail };

/** Point at the edge that links a filter to what uses it: the user's `uses`, else the filter's `usedBy`. */
function usedFact(filter: OwnedObject, user: OwnedObject | undefined): string {
  return user?.uses?.some((r) => refKey(r) === refKey(filter.ref)) ? `obj:${refKey(user.ref)}.uses` : `obj:${refKey(filter.ref)}.usedBy`;
}

function filterRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  const L = ctx.leaverId;
  const key = refKey(obj.ref);
  if (obj.ownerId === L) {
    const consumers = ctx.idx.consumersOf.get(key) ?? [];
    // Viewers lose a private filter's results when someone else owns the consumer, or when the
    // leaver's own consumer is shared broadly (it moves to a successor; the filter stays private).
    const sharedOwn = (ctx.idx.usersOf.get(key) ?? []).filter((c) => c.ownerId === L && hasBroadShare(c));
    const dependants = consumers.length + sharedOwn.length;
    const dark = !hasBroadShare(obj) && dependants > 0;
    const extra: Reason[] = [];
    if ((obj.shares?.length ?? 0) > 0 || (obj.usedBy?.length ?? 0) > 0 || (ctx.idx.usersOf.get(key)?.length ?? 0) > 0) {
      extra.push({ code: 'R_DELETED_WITH_USER', text: 'deleted if the account is deleted', points: 5, factRef: `obj:${key}.ownerId` });
    }
    return [dark
      ? finding(obj, 'J1', 'DARK', 30, { code: 'R_PRIVATE_USED', text: `private filter used by ${dependants} shared board(s), dashboard(s) or subscription(s)`, factRef: usedFact(obj, consumers[0] ?? sharedOwn[0]) }, 'AUTO', [self(obj, 'FILTER_OWNER')], extra)
      : finding(obj, 'J1', 'ORPHANS', 15, { code: 'R_OWNED_FILTER', text: 'filter owned by the leaver', factRef: `obj:${key}.ownerId` }, 'AUTO', [self(obj, 'FILTER_OWNER')], extra)];
  }
  if (obj.jql && obj.jql.includes(L)) {
    return [finding(obj, 'J13', 'STALE', 10, { code: 'R_JQL_NAMES', text: 'JQL names the leaver', factRef: `obj:${key}.jql` }, 'REPORT', [])];
  }
  return [];
}

function dashboardRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  const L = ctx.leaverId;
  const key = refKey(obj.ref);
  if (obj.ownerId === L) {
    return [finding(obj, 'J3', 'ORPHANS', 15, { code: 'R_OWNED_DASHBOARD', text: 'dashboard owned by the leaver', factRef: `obj:${key}.ownerId` }, 'AUTO', [self(obj, 'DASHBOARD_OWNER')])];
  }
  const privateFilters = (obj.uses ?? [])
    .map((r) => ctx.idx.byKey.get(refKey(r)))
    .filter((f): f is OwnedObject => !!f && f.ref.surface === 'J1' && f.ownerId === L && !hasBroadShare(f))
    .sort((a, b) => cmpStr(refKey(a.ref), refKey(b.ref)));
  if (privateFilters.length === 0) return [];
  return [finding(obj, 'J4', 'BREAKS', 40,
    { code: 'R_GADGET_PRIVATE_FILTER', text: `gadgets read ${privateFilters.length} private filter(s) of the leaver`, factRef: `obj:${key}.uses` },
    'AUTO', privateFilters.map((f) => ({ ref: f.ref, action: 'FILTER_OWNER' as const })))];
}

function boardRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  const key = refKey(obj.ref);
  const filters = (obj.uses ?? [])
    .map((r) => ctx.idx.byKey.get(refKey(r)))
    .filter((f): f is OwnedObject => !!f && f.ref.surface === 'J1' && f.ownerId === ctx.leaverId);
  if (filters.length === 0) return [];
  return [finding(obj, 'J5', 'ORPHANS', 25,
    { code: 'R_BOARD_FILTER', text: 'board runs on a filter owned by the leaver', factRef: `obj:${key}.uses` },
    'AUTO', filters.map((f) => ({ ref: f.ref, action: 'FILTER_OWNER' as const })),
    [{ code: 'R_BOARD_BREAKS_ON_DELETE', text: 'board breaks if the account is deleted', points: 0, factRef: `obj:${key}.uses` }])];
}

function leadRules(obj: OwnedObject, ctx: RuleCtx, surface: 'J7' | 'J8'): RawFinding[] {
  if (obj.leadId !== ctx.leaverId) return [];
  const key = refKey(obj.ref);
  const action = surface === 'J7' ? 'PROJECT_LEAD' : 'COMPONENT_LEAD';
  const what = surface === 'J7' ? 'project' : 'component';
  return [obj.defaultAssigneeIsLead
    ? finding(obj, surface, 'MISROUTES', 30, { code: 'R_DEFAULT_ASSIGNEE', text: `new work defaults to the ${what} lead`, factRef: `obj:${key}.defaultAssigneeIsLead` }, 'AUTO', [self(obj, action)])
    : finding(obj, surface, 'ORPHANS', 15, { code: 'R_LEAD', text: `${what} lead is the leaver`, factRef: `obj:${key}.leadId` }, 'AUTO', [self(obj, action)])];
}

function issueRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  const L = ctx.leaverId;
  const key = refKey(obj.ref);
  if (obj.statusCategory === 'done') return [];
  const out: RawFinding[] = [];
  if (obj.assigneeId === L) {
    const others = Object.entries(obj.commenters ?? {}).filter(([id, n]) => id !== L && n > 0);
    out.push(others.length === 0
      ? finding(obj, 'J9', 'KNOWLEDGE', 20, { code: 'R_ONLY_PARTICIPANT', text: 'nobody else has worked on it', factRef: `obj:${key}.commenters` }, 'AUTO', [self(obj, 'ISSUE_ASSIGNEE')])
      : finding(obj, 'J9', 'ORPHANS', 10, { code: 'R_ASSIGNED', text: 'assigned to the leaver', factRef: `obj:${key}.assigneeId` }, 'AUTO', [self(obj, 'ISSUE_ASSIGNEE')]));
  }
  const fields = Object.entries(obj.userFields ?? {}).filter(([, ids]) => ids.includes(L)).map(([f]) => f).sort(cmpStr);
  if (fields.length > 0) {
    out.push(finding(obj, 'J10', 'STALE', 10, { code: 'R_USER_FIELD', text: `user field(s) ${fields.join(', ')} still name the leaver`, factRef: `obj:${key}.userFields` },
      'AUTO', fields.map((f) => self(obj, 'USER_FIELD', f))));
  }
  if ((obj.approvers ?? []).includes(L)) {
    // Fixed by the approver user field when it is one (J10), else by hand (DECISIONS D-007).
    out.push(fields.length > 0
      ? finding(obj, 'J14', 'BREAKS', 35, { code: 'R_PENDING_APPROVAL', text: 'waiting for the leaver to approve', factRef: `obj:${key}.approvers` }, 'AUTO', fields.map((f) => self(obj, 'USER_FIELD', f)))
      : finding(obj, 'J14', 'BREAKS', 35, { code: 'R_PENDING_APPROVAL', text: 'waiting for the leaver to approve', factRef: `obj:${key}.approvers` }, 'MANUAL', [self(obj, 'MANUAL', 'reassign-approvals')]));
  }
  return out;
}

function roleRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  if (!soleLeaver(obj.admins, ctx.leaverId, isApp(ctx))) return [];
  const key = refKey(obj.ref);
  return [finding(obj, 'J11', 'LOCKS', 35, { code: 'R_SOLE_ROLE', text: 'the leaver is the only member of this role', factRef: `obj:${key}.admins` }, 'AUTO', [self(obj, 'ROLE_ACTOR_ADD')])];
}

function grantRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  const holders = obj.admins ?? [];
  const L = ctx.leaverId;
  if (!holders.some((p) => p.kind === 'user' && p.id === L)) return [];
  if (holders.some((p) => p.kind !== 'user')) return [];
  const key = refKey(obj.ref);
  return [finding(obj, 'J12', 'LOCKS', 30, { code: 'R_SOLE_GRANT', text: 'permission granted to the leaver alone, no group or role', factRef: `obj:${key}.admins` }, 'AUTO', [self(obj, 'PERMISSION_GRANT_ADD')])];
}

/** J16: `isl:` security levels (holders in `admins`), `ns:` notification scheme events that email the leaver by name. */
function schemeRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  const L = ctx.leaverId;
  const key = refKey(obj.ref);
  if (!(obj.admins ?? []).some((p) => p.kind === 'user' && p.id === L)) return [];
  if (obj.ref.id.startsWith('isl:')) {
    return soleLeaver(obj.admins, L, isApp(ctx))
      ? [finding(obj, 'J16', 'DARK', 30, { code: 'R_SOLE_SECURITY_LEVEL', text: 'only the leaver can see work items at this security level', factRef: `obj:${key}.admins` }, 'REPORT', [])]
      : [finding(obj, 'J16', 'STALE', 5, { code: 'R_SECURITY_LEVEL_NAMES', text: 'security level still lists the leaver by name', factRef: `obj:${key}.admins` }, 'REPORT', [])];
  }
  return [finding(obj, 'J16', 'STALE', 5, { code: 'R_NOTIFIES_BY_NAME', text: 'notification scheme emails the leaver by name', factRef: `obj:${key}.admins` }, 'REPORT', [])];
}

function pageRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  const L = ctx.leaverId;
  const key = refKey(obj.ref);
  const out: RawFinding[] = [];
  if (obj.ownerId === L) {
    out.push(finding(obj, 'C1', 'ORPHANS', 15, { code: 'R_OWNED_PAGE', text: 'page owned by the leaver', factRef: `obj:${key}.ownerId` }, 'AUTO', [self(obj, 'PAGE_OWNER')]));
  }
  if (soleLeaver(obj.restriction?.update, L, isApp(ctx))) {
    out.push(finding(obj, 'C2', 'LOCKS', 35, { code: 'R_EDIT_LOCKED', text: 'edit-restricted to the leaver only', factRef: `obj:${key}.restriction.update` }, 'AUTO', [self(obj, 'PAGE_RESTRICTION_ADD', 'update')]));
  }
  if (soleLeaver(obj.restriction?.read, L, isApp(ctx))) {
    out.push(finding(obj, 'C3', 'DARK', 30, { code: 'R_READ_LOCKED', text: 'view-restricted to the leaver only', factRef: `obj:${key}.restriction.read` }, 'AUTO', [self(obj, 'PAGE_RESTRICTION_ADD', 'read')]));
  }
  if (obj.personalSpaceOf === L && (isRunbook(obj, ctx.settings.runbookLabels) || (obj.usedBy?.length ?? 0) > 0)) {
    const dup = out.find((f) => f.mode === 'DARK');
    const reason: Reason = { code: 'R_PERSONAL_SPACE', text: 'in the leaver\'s personal space, which may be deleted with them', points: 0, factRef: `obj:${key}.personalSpaceOf` };
    if (dup) dup.reasons.push(reason);
    else out.push(finding(obj, 'C5', 'DARK', 25, { code: reason.code, text: reason.text, factRef: reason.factRef }, 'MANUAL', [self(obj, 'MANUAL', 'move-page')]));
  }
  const contributors = obj.contributors ?? [];
  if (contributors.length > 0 && contributors.every((c) => c === L)) {
    out.push(finding(obj, 'C6', 'KNOWLEDGE', 20, { code: 'R_SOLE_AUTHOR', text: 'only the leaver has ever edited it', factRef: `obj:${key}.contributors` }, 'AUTO', []));
  }
  if ((obj.mentions ?? []).includes(L) && obj.ownerId !== L) {
    out.push(finding(obj, 'C8', 'STALE', 5, { code: 'R_MENTIONS', text: 'mentions the leaver (likely as a contact)', factRef: `obj:${key}.mentions` }, 'REPORT', []));
  }
  return out;
}

function spaceRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  if (!soleLeaver(obj.admins, ctx.leaverId, isApp(ctx))) return [];
  const key = refKey(obj.ref);
  return [finding(obj, 'C4', 'LOCKS', 35, { code: 'R_SOLE_SPACE_ADMIN', text: 'the leaver is the only space administrator', factRef: `obj:${key}.admins` }, 'ASSIST', [self(obj, 'SPACE_ADMIN_ADD')])];
}

function simpleRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  const L = ctx.leaverId;
  const key = refKey(obj.ref);
  switch (obj.ref.surface) {
    case 'J2':
      return obj.ownerId === L ? [finding(obj, 'J2', 'BREAKS', 20, { code: 'R_SUBSCRIPTION', text: 'email subscription stops with the account', factRef: `obj:${key}.ownerId` }, 'REPORT', [])] : [];
    case 'C7':
      return obj.assigneeId === L ? [finding(obj, 'C7', 'STALE', 5, { code: 'R_TASK', text: 'open task assigned to the leaver', factRef: `obj:${key}.assigneeId` }, 'REPORT', [])] : [];
    case 'X1': {
      const m = obj.members ?? [];
      return m.length > 0 && m.every((x) => x === L) ? [finding(obj, 'X1', 'ORPHANS', 10, { code: 'R_SOLE_TEAM_MEMBER', text: 'the leaver is the only team member', factRef: `obj:${key}.members` }, 'REPORT', [])] : [];
    }
    case 'C9':
      return obj.ownerId === L ? [finding(obj, 'C9', 'ORPHANS', 15, { code: 'R_OWNED_BOARD', text: 'whiteboard or database owned by the leaver', factRef: `obj:${key}.ownerId` }, 'REPORT', [])] : [];
    case 'X3':
      return obj.ownerId === L ? [finding(obj, 'X3', 'STALE', 10, { code: 'R_ASSET_NAMES', text: 'Assets object still names the leaver as its person', factRef: `obj:${key}.ownerId` }, 'REPORT', [])] : [];
    case 'X2':
      return obj.ownerId === L ? [finding(obj, 'X2', 'ORPHANS', 15, { code: 'R_GOAL_OWNER', text: 'goal or project owned by the leaver', factRef: `obj:${key}.ownerId` }, 'REPORT', [])] : [];
    default:
      return [];
  }
}

export function objectRules(obj: OwnedObject, ctx: RuleCtx): RawFinding[] {
  switch (obj.ref.surface) {
    case 'J1': return filterRules(obj, ctx);
    case 'J3': return dashboardRules(obj, ctx);
    case 'J5': return boardRules(obj, ctx);
    case 'J7': return leadRules(obj, ctx, 'J7');
    case 'J8': return leadRules(obj, ctx, 'J8');
    case 'J9': return issueRules(obj, ctx);
    case 'J11': return roleRules(obj, ctx);
    case 'J12': return grantRules(obj, ctx);
    case 'J16': return schemeRules(obj, ctx);
    case 'C1': return pageRules(obj, ctx);
    case 'C4': return spaceRules(obj, ctx);
    default: return simpleRules(obj, ctx);
  }
}

const AUTOMATION_MODE: Record<AutomationHitKind, { mode: BreakMode; base: number; text: string }> = {
  actor: { mode: 'BREAKS', base: 40, text: 'rule runs as the leaver' },
  owner: { mode: 'ORPHANS', base: 15, text: 'rule owned by the leaver' },
  assigns: { mode: 'MISROUTES', base: 30, text: 'rule assigns work to the leaver' },
  notifies: { mode: 'STALE', base: 10, text: 'rule notifies the leaver' },
  condition: { mode: 'STALE', base: 10, text: 'rule condition or JQL names the leaver' },
  references: { mode: 'STALE', base: 10, text: 'rule mentions the leaver' },
};

export function automationRules(ctx: RuleCtx): RawFinding[] {
  const scan = ctx.snapshot.automation;
  if (!scan) return [];
  const out: RawFinding[] = [];
  const site = ctx.snapshot.siteUrl.replace(/\/$/, '');
  for (const rule of [...scan.rules].sort((a, b) => cmpStr(a.ruleId, b.ruleId))) {
    const ref: ObjectRef = { surface: 'J15', product: 'jira', id: rule.ruleId };
    const byMode = new Map<BreakMode, { base: number; kinds: AutomationHitKind[]; paths: string[] }>();
    for (const hit of rule.hits) {
      const m = AUTOMATION_MODE[hit.kind];
      const cur = byMode.get(m.mode) ?? { base: 0, kinds: [], paths: [] };
      cur.base = Math.max(cur.base, m.base);
      if (!cur.kinds.includes(hit.kind)) cur.kinds.push(hit.kind);
      cur.paths.push(hit.path);
      byMode.set(m.mode, cur);
    }
    for (const [mode, v] of [...byMode.entries()].sort((a, b) => cmpStr(a[0], b[0]))) {
      const kinds = v.kinds.sort(cmpStr);
      out.push({
        ref, surface: 'J15', title: rule.name, url: `${site}/jira/settings/automation#/rule/${encodeURIComponent(rule.ruleId)}`,
        mode, base: v.base,
        reasons: [{ code: `R_AUTOMATION_${kinds[0]!.toUpperCase()}`, text: kinds.map((k) => AUTOMATION_MODE[k].text).join('; '), points: v.base, factRef: `auto:${rule.ruleId}` }],
        sources: [scan.source === 'DEMO' ? 'DEMO' : 'EXPORT'],
        fix: 'MANUAL',
        fixActions: [{ ref, action: 'MANUAL', detail: kinds.join('+') }],
        rule,
      });
    }
  }
  return out;
}
