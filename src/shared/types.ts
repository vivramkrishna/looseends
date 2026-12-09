// Engine and API types (plan §9.1). Extensions beyond the plan are noted in docs/DECISIONS.md.

export type Product = 'jira' | 'confluence' | 'jsm' | 'atlassian';
export type SurfaceId =
  | 'J1' | 'J2' | 'J3' | 'J4' | 'J5' | 'J6' | 'J7' | 'J8' | 'J9' | 'J10' | 'J11' | 'J12'
  | 'J13' | 'J14' | 'J15' | 'J16' | 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6' | 'C7' | 'C8'
  | 'C9' | 'X1' | 'X2' | 'X3' | 'X4' | 'M1';
export type BreakMode = 'BREAKS' | 'LOCKS' | 'DARK' | 'MISROUTES' | 'ORPHANS' | 'KNOWLEDGE' | 'STALE';
export type Tier = 'critical' | 'high' | 'medium' | 'low';
export type Source = 'REST' | 'GRAPH' | 'EXPORT' | 'MANUAL' | 'DEMO';
export type CoverageStatus = 'complete' | 'partial' | 'denied' | 'failed' | 'skipped';
export type Verdict = 'READY' | 'NOT_READY' | 'CANNOT_DETERMINE';
export type AccountType = 'atlassian' | 'app' | 'customer' | 'unknown';
export type FixKind = 'AUTO' | 'ASSIST' | 'REPORT' | 'MANUAL';

export interface Person {
  accountId: string;
  displayName: string;
  active: boolean;
  accountType: AccountType;
  email?: never; // never stored
}

export interface Share {
  type: 'global' | 'authenticated' | 'project' | 'group' | 'user' | 'role';
  id?: string;
}

/**
 * An object's ref. `surface` is the object's *kind* surface:
 * filter J1, subscription J2, dashboard J3, board J5, project J7, component J8, issue J9,
 * role J11, permission grant J12, approval J14, automation rule J15, page C1, space C4,
 * Confluence task C7, team X1, goal X2.
 */
export interface ObjectRef {
  surface: SurfaceId;
  product: Product;
  id: string;
}

export interface Principal {
  kind: 'user' | 'group' | 'role';
  id: string;
}

export interface OwnedObject {
  ref: ObjectRef;
  title: string;
  url: string;
  ownerId?: string; // filter/dashboard/page/subscription/goal owner
  leadId?: string; // project/component lead
  assigneeId?: string; // issue or Confluence task assignee
  shares?: Share[]; // filters, dashboards
  restriction?: { read: Principal[]; update: Principal[] }; // pages (direct restrictions)
  admins?: Principal[]; // spaces (administer), roles (actors), permission grants (holders of that permission)
  members?: string[]; // teams
  projectKey?: string;
  spaceKey?: string;
  componentId?: string;
  personalSpaceOf?: string; // page lives in this account's personal space
  labels?: string[];
  priority?: string;
  dueDate?: string; // ISO date
  statusCategory?: 'new' | 'indeterminate' | 'done';
  usedBy?: ObjectRef[]; // boards/gadgets/subscriptions using this filter
  uses?: ObjectRef[]; // dashboard -> filters its gadgets read; board -> its filter
  contributors?: string[]; // accountIds (pages)
  commenters?: Record<string, number>; // accountId -> count (issues)
  mentions?: string[]; // accountIds mentioned on the page
  jql?: string; // filters owned by others (J13)
  userFields?: Record<string, string[]>; // issue user-picker field id -> accountIds (J10)
  approvers?: string[]; // pending approval approvers (J14)
  grantRoleId?: string; // project: role used to grant "assignable" access to a successor
  watchers?: number;
  childCount?: number;
  viewers90d?: number;
  recentInflow90d?: number; // projects/components
  linkedFromIncident?: boolean;
  defaultAssigneeIsLead?: boolean; // project/component routing
  sources: Source[];
  raw?: never; // never keep API bodies in the snapshot
}

export interface Activity {
  accountId: string;
  projectIssues90d: Record<string, number>;
  componentIssues90d: Record<string, number>;
  spacesEdited90d: Record<string, number>;
  teams: string[]; // team ARIs (GRAPH)
  openLoad: number;
}

/** What a candidate can access (eligibility, §9.6.4). Missing = not checked. */
export interface AccessFacts {
  assignable?: Record<string, boolean>; // projectKey -> assignable
  spaceView?: Record<string, boolean>; // spaceKey -> can view
}

export interface Coverage {
  surface: SurfaceId;
  status: CoverageStatus;
  found: number;
  scanned: number;
  reason?: string;
  source: Source;
  /** The surface does not exist on this site (e.g. Confluence not installed). Not a gap. */
  notApplicable?: boolean;
}

export type AutomationHitKind = 'actor' | 'owner' | 'assigns' | 'notifies' | 'condition' | 'references';

export interface AutomationHit {
  path: string;
  kind: AutomationHitKind;
}

export interface AutomationRuleHit {
  ruleId: string;
  name: string;
  state: 'ENABLED' | 'DISABLED' | 'UNKNOWN';
  scope: string; // 'global' | 'multi-project' | comma separated project keys/ids
  hits: AutomationHit[];
}

export interface AutomationScan {
  source: 'EXPORT' | 'DEMO';
  uploadedAt: string;
  ruleCount: number;
  rules: AutomationRuleHit[]; // only rules that touch the leaver
  warnings: string[];
}

export interface OrgSnapshot {
  takenAt: string;
  siteUrl: string;
  leaver: Person;
  people: Record<string, Person>;
  objects: OwnedObject[];
  activity: Record<string, Activity>;
  access?: Record<string, AccessFacts>;
  projectMembers?: Record<string, string[]>; // projectKey -> role members (accountIds)
  automation?: AutomationScan;
  coverage: Coverage[];
}

export interface Reason {
  code: string;
  text: string;
  points?: number;
  factRef?: string;
}

export interface Finding {
  ref: ObjectRef;
  surface: SurfaceId; // the rule that fired (may differ from ref.surface, e.g. C2 on a page)
  title: string;
  url: string;
  mode: BreakMode;
  severity: number;
  tier: Tier;
  reasons: Reason[];
  sources: Source[];
  fix: FixKind;
  /** Plan actions that together resolve this finding, and the objects they act on. */
  fixActions: FixAction[];
}

export interface FixAction {
  ref: ObjectRef;
  action: ActionType;
  detail?: string;
}

export interface AccessGrant {
  kind: 'project-role' | 'space-permission' | 'page-read';
  target: string;
  detail: string;
}

export interface Suggestion {
  accountId: string;
  points: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  reasons: Reason[];
  eligible: boolean;
  needs?: AccessGrant[];
}

export type ActionType =
  | 'FILTER_OWNER' | 'DASHBOARD_OWNER' | 'PROJECT_LEAD' | 'COMPONENT_LEAD' | 'ISSUE_ASSIGNEE'
  | 'USER_FIELD' | 'ROLE_ACTOR_ADD' | 'PERMISSION_GRANT_ADD' | 'PAGE_OWNER' | 'PAGE_RESTRICTION_ADD' | 'SPACE_ADMIN_ADD'
  | 'KNOWLEDGE_TASK' | 'MANUAL' | 'KEEP' | 'NOT_NEEDED';

export type PlanState = 'PLANNED' | 'APPROVED' | 'VERIFIED' | 'SKIPPED' | 'FAILED' | 'UNDONE';

export interface PlanItem {
  id: string; // sha256(caseId|refKey|action|detail|to)
  ref: ObjectRef;
  action: ActionType;
  detail?: string; // e.g. restriction op 'read'|'update', custom field id, role id
  title?: string; // display copy kept with the item, so history reads well after a re-scan
  url?: string;
  from?: string;
  to?: string;
  order: number;
  decidedBy: string;
  reason?: string;
  state: PlanState;
  before?: unknown;
  after?: unknown;
  error?: string;
  warnings?: string[];
}

export interface ChecklistItem {
  key: string;
  surface: SurfaceId;
  title: string;
  url?: string;
  required: boolean;
}

export interface Attestation {
  by: string;
  at: string;
  note: string;
}

export interface ChecklistTick {
  state: 'done' | 'na';
  by: string;
  at: string;
  note?: string;
}

/** A row decision, keyed by the refKey of the object the fix acts on. */
export type RowDecision =
  | { kind: 'TRANSFER'; to: string; by: string }
  | { kind: 'WALKTHROUGH'; to?: string; by: string }
  | { kind: 'KEEP'; reason: string; by: string }
  | { kind: 'NOT_NEEDED'; reason: string; by: string };

export interface CaseState {
  caseId: string;
  today?: string; // ISO date; defaults to snapshot.takenAt
  lastDay?: string;
  managerId?: string;
  planItems?: PlanItem[];
  checklist?: Record<string, ChecklistTick>;
  attestations?: Partial<Record<SurfaceId, Attestation>>;
  verifyScanAt?: string;
}

export interface Settings {
  runbookLabels: string[];
  blockOnCriticalKnowledge: boolean;
  requireChecklist: boolean;
  defaultSuccessor?: string;
  appAccountId?: string;
  useGraph: boolean;
  /** Project for walkthrough tasks when the case has no ticket. */
  taskProject?: string;
  /** Projects whose tickets show the offboarding panel; empty = every project. */
  offboardingProjects?: string[];
  /** Weekly orphan sweep on (default) or off. */
  sweepEnabled?: boolean;
  /** Issue types (names or ids) that are offboarding tickets; empty = every type. */
  offboardingIssueTypes?: string[];
  /** User field on the offboarding ticket that names the person leaving (e.g. customfield_10050). */
  leaverField?: string;
  /** Open a case automatically when an offboarding ticket with the leaver field set is created (needs offboardingProjects). */
  autoStart?: boolean;
  /** Space the runbook is published in unless the admin picks another. */
  runbookSpaceKey?: string;
  /** Cases older than this many days are purged by the daily job; 0 = keep. Default 365. */
  retentionDays?: number;
  /** Execute waits until each successor has accepted their items (default off). */
  requireAcceptance?: boolean;
  /** The admin closed the first-run card on the Cases tab. */
  firstRunHidden?: boolean;
}

export interface Row {
  key: string; // refKey of the object the fix acts on
  ref: ObjectRef;
  title: string;
  url: string;
  maxSeverity: number;
  findings: Array<{ refKey: string; mode: BreakMode; surface: SurfaceId }>;
  actions: Array<{ action: ActionType; detail?: string }>;
  suggestions: Suggestion[];
  defaultDecision: 'TRANSFER' | 'WALKTHROUGH' | 'PICK' | 'NONE';
  /** Project key or space key the object lives in (bulk decisions by scope). */
  scope?: string;
}

export interface Analysis {
  findings: Finding[];
  rows: Row[];
  suggestions: Record<string, Suggestion[]>; // key = row key (refKey)
  checklist: ChecklistItem[];
  verdict: { value: Verdict; reasons: Reason[] };
  headline: {
    total: number;
    byMode: Record<BreakMode, number>;
    /** Objects counted once, at their highest tier: adds up to `total`. */
    byTier: Record<Tier, number>;
    /** Objects with a break, lock, dark or misroute finding that is not yet resolved (what the gate waits for). */
    blocking: number;
    critical: number;
    unknownSurfaces: number;
    checklist: number;
  };
}
