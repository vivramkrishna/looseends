// Jira action adapters (plan §12.1). Each reads fresh state before and after writing; runner.ts
// decides when they may run. Request shapes are the ones proven in spikes S3, S4 and S9.
import type { ActionType, PlanItem } from '../../shared/types';
import { type Http, HttpError, p } from '../http';
import type { Adapter, PrecheckResult } from './runner';

/** Shared shape for "one account holds this slot" actions: owner, lead, assignee. */
function slotAdapter(read: (item: PlanItem) => Promise<string | undefined>, write: (item: PlanItem, to: string) => Promise<void>): Adapter {
  return {
    async precheck(item): Promise<PrecheckResult> {
      let now: string | undefined;
      try { now = await read(item); } catch (e) {
        if (e instanceof HttpError && e.missing) return { status: 'error', message: 'it no longer exists' };
        throw e;
      }
      if (now === item.to) return { status: 'already-done' };
      if (now !== item.from) return now ? { status: 'drifted', now } : { status: 'drifted', now: 'nobody' };
      return { status: 'ok', before: { accountId: now } };
    },
    apply: (item) => write(item, item.to!),
    verify: async (item) => (await read(item)) === item.to,
    undo: (item) => write(item, item.from!),
  };
}

interface RoleDetail { actors?: Array<{ type?: string; actorUser?: { accountId?: string } }> }

/** Role refs are J11 `KEY:roleId`, or J7 `KEY` with the role id (or a role name) in `detail`. */
export async function roleTarget(http: Http, item: PlanItem): Promise<{ key: string; roleId: string }> {
  const [key, idFromRef] = item.ref.surface === 'J11' ? item.ref.id.split(':') : [item.ref.id, undefined];
  if (!key) throw new Error('no project key on this role item');
  const wanted = idFromRef ?? item.detail ?? '';
  if (/^\d+$/.test(wanted)) return { key, roleId: wanted };
  const roles = await http.json<Record<string, string>>('jira', 'GET', p`/rest/api/3/project/${key}/role`);
  const hit = Object.entries(roles).find(([name]) => name.toLowerCase() === wanted.toLowerCase());
  const roleId = hit?.[1].split('/').pop();
  if (!roleId) throw new Error(`project ${key} has no role "${wanted}"`);
  return { key, roleId };
}

interface SchemeGrant { id: number; permission: string; holder?: { type?: string; parameter?: string; value?: string } }

/** J12 refs are `schemeId:PERMISSION_KEY`. */
function grantTarget(item: PlanItem): { scheme: string; permission: string } {
  const i = item.ref.id.indexOf(':');
  if (i < 1) throw new Error('no permission scheme on this item');
  return { scheme: item.ref.id.slice(0, i), permission: item.ref.id.slice(i + 1) };
}

export function jiraAdapters(http: Http): Partial<Record<ActionType, Adapter>> {
  const owner = (path: (id: string) => string) => async (item: PlanItem) =>
    (await http.json<{ owner?: { accountId?: string } }>('jira', 'GET', path(item.ref.id))).owner?.accountId;
  const lead = (path: (id: string) => string) => async (item: PlanItem) =>
    (await http.json<{ lead?: { accountId?: string } }>('jira', 'GET', path(item.ref.id))).lead?.accountId;

  const dashboardWrite = async (item: PlanItem, to: string) => {
    const res = await http.json<{ entityErrors?: Record<string, { errorMessages?: string[] }> }>('jira', 'PUT', '/rest/api/3/dashboard/bulk/edit', {
      action: 'changeOwner', entityIds: [item.ref.id], changeOwnerDetails: { newOwner: to }, extendAdminPermissions: true,
    });
    const errs = Object.values(res.entityErrors ?? {}).flatMap((e) => e.errorMessages ?? []);
    if (errs.length > 0) throw new Error(errs.join('; ')); // 200 with per-entity errors (D-025)
  };

  const role: Adapter = {
    async precheck(item) {
      const { key, roleId } = await roleTarget(http, item);
      const d = await http.json<RoleDetail>('jira', 'GET', p`/rest/api/3/project/${key}/role/${roleId}`);
      const users = (d.actors ?? []).filter((a) => a.type === 'atlassian-user-role-actor').map((a) => a.actorUser?.accountId);
      return users.includes(item.to) ? { status: 'already-done' } : { status: 'ok', before: { users } };
    },
    async apply(item) {
      const { key, roleId } = await roleTarget(http, item);
      await http.json('jira', 'POST', p`/rest/api/3/project/${key}/role/${roleId}`, { user: [item.to] });
    },
    async verify(item) {
      return (await role.precheck(item)).status === 'already-done';
    },
    async undo(item) {
      const { key, roleId } = await roleTarget(http, item);
      await http.json('jira', 'DELETE', p`/rest/api/3/project/${key}/role/${roleId}?user=${item.to!}`);
    },
  };

  // PERMISSION_GRANT_ADD (J12): the successor gets the same scheme permission as a person. A user holder
  // takes `parameter` (account id); `value` alone is refused (VERIFY-LOG J12). The leaver's grant stays.
  const grantOf = async (item: PlanItem) => {
    const { scheme, permission } = grantTarget(item);
    const r = await http.json<{ permissions?: SchemeGrant[] }>('jira', 'GET', p`/rest/api/3/permissionscheme/${scheme}/permission`);
    return (r.permissions ?? []).find((g) => g.permission === permission && g.holder?.type === 'user' && (g.holder.parameter ?? g.holder.value) === item.to);
  };
  const grant: Adapter = {
    async precheck(item) {
      try {
        return (await grantOf(item)) ? { status: 'already-done' } : { status: 'ok', before: { granted: false } };
      } catch (e) {
        if (e instanceof HttpError && e.missing) return { status: 'error', message: 'the permission scheme no longer exists' };
        throw e;
      }
    },
    async apply(item) {
      const { scheme, permission } = grantTarget(item);
      const r = await http.json<{ id?: number }>('jira', 'POST', p`/rest/api/3/permissionscheme/${scheme}/permission`, { holder: { type: 'user', parameter: item.to }, permission });
      return { permissionId: r.id };
    },
    verify: async (item) => !!(await grantOf(item)),
    async undo(item) {
      const g = await grantOf(item);
      if (g) await http.json('jira', 'DELETE', p`/rest/api/3/permissionscheme/${grantTarget(item).scheme}/permission/${g.id}`);
    },
  };

  // USER_FIELD (J10/J14): single-user fields are set, multi-user fields get remove + add. No notification mails.
  const fieldValue = async (item: PlanItem) => {
    const f = item.detail ?? '';
    const r = await http.json<{ fields?: Record<string, unknown> }>('jira', 'GET', p`/rest/api/3/issue/${item.ref.id}?fields=${f}`);
    const v = r.fields?.[f];
    const ids = (Array.isArray(v) ? v : v ? [v] : []).map((u) => (u as { accountId?: string }).accountId).filter((x): x is string => !!x);
    return { multi: Array.isArray(v), ids };
  };
  const replaceIn = async (item: PlanItem, remove: string, add: string) => {
    const f = item.detail ?? '';
    const { multi } = await fieldValue(item);
    const body = multi
      ? { update: { [f]: [{ remove: { accountId: remove } }, { add: { accountId: add } }] } }
      : { fields: { [f]: { accountId: add } } };
    await http.json('jira', 'PUT', `${p`/rest/api/3/issue/${item.ref.id}`}?notifyUsers=false`, body);
  };
  const userField: Adapter = {
    async precheck(item) {
      if (!/^customfield_\d+$/.test(item.detail ?? '')) return { status: 'error', message: 'no user field on this item' };
      const { ids } = await fieldValue(item);
      if (ids.includes(item.to!) && !ids.includes(item.from!)) return { status: 'already-done' };
      if (!ids.includes(item.from!)) return { status: 'drifted', now: ids.join(', ') || 'nobody' };
      return { status: 'ok', before: { accountIds: ids } };
    },
    apply: (item) => replaceIn(item, item.from!, item.to!),
    async verify(item) { const { ids } = await fieldValue(item); return ids.includes(item.to!) && !ids.includes(item.from!); },
    undo: (item) => replaceIn(item, item.to!, item.from!),
  };

  return {
    USER_FIELD: userField,
    FILTER_OWNER: slotAdapter(
      owner((id) => p`/rest/api/3/filter/${id}?expand=owner&overrideSharePermissions=true`), // private filters of others are 404 without it
      async (item, to) => { await http.json('jira', 'PUT', p`/rest/api/3/filter/${item.ref.id}/owner`, { accountId: to }); },
    ),
    DASHBOARD_OWNER: slotAdapter(owner((id) => p`/rest/api/3/dashboard/${id}`), dashboardWrite),
    PROJECT_LEAD: slotAdapter(
      lead((key) => p`/rest/api/3/project/${key}`),
      async (item, to) => { await http.json('jira', 'PUT', p`/rest/api/3/project/${item.ref.id}`, { leadAccountId: to }); },
    ),
    COMPONENT_LEAD: slotAdapter(
      lead((id) => p`/rest/api/3/component/${id}`),
      async (item, to) => { await http.json('jira', 'PUT', p`/rest/api/3/component/${item.ref.id}`, { leadAccountId: to }); },
    ),
    ISSUE_ASSIGNEE: slotAdapter(
      async (item) => (await http.json<{ fields?: { assignee?: { accountId?: string } | null } }>('jira', 'GET', p`/rest/api/3/issue/${item.ref.id}?fields=assignee`)).fields?.assignee?.accountId,
      // Edit with notifyUsers=false (admins may) instead of the /assignee endpoint, which always emails:
      // a reassignment must not announce that someone is leaving (plan §21.2).
      async (item, to) => { await http.json('jira', 'PUT', `${p`/rest/api/3/issue/${item.ref.id}`}?notifyUsers=false`, { fields: { assignee: { accountId: to } } }); },
    ),
    ROLE_ACTOR_ADD: role,
    PERMISSION_GRANT_ADD: grant,
  };
}
