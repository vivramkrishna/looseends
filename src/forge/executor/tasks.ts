// KNOWLEDGE_TASK (plan §12.6): a Jira task assigned to the leaver, asking them to walk the successor through
// something only they know. Created once (idempotency is the runner's apply record); no undo, mark only.
import { WALKTHROUGH_LABEL } from '../../shared/brand';
import type { PlanItem } from '../../shared/types';
import { type Http, HttpError, p } from '../http';
import type { Adapter } from './runner';

export interface TaskOptions {
  projectKey?: string;
  /** Confidential case: no tasks until Announce (a task tells the person and others). */
  confidential?: boolean;
  dueDate?: string; // ISO date
  nameOf: (accountId?: string) => string;
}

const adf = (paragraphs: string[]) => ({ type: 'doc', version: 1, content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) });

export function summaryOf(item: PlanItem, nameOf: TaskOptions['nameOf']): string {
  return `Walk ${nameOf(item.to)} through "${(item.title ?? item.ref.id).slice(0, 150)}" (15 min)`;
}

/** The last day minus one business day, so the walkthrough happens while the person is still here. */
export function dueBefore(lastDay: string): string {
  const d = new Date(`${lastDay}T00:00:00Z`);
  do d.setUTCDate(d.getUTCDate() - 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

export function knowledgeTaskAdapter(http: Http, opts: TaskOptions): Adapter {
  const findExisting = async (item: PlanItem) => {
    const jql = `labels = "${WALKTHROUGH_LABEL}" AND summary ~ "\\"${summaryOf(item, opts.nameOf).replace(/["\\]/g, ' ').slice(0, 80)}\\""`;
    const r = await http.json<{ issues?: Array<{ key: string }> }>('jira', 'POST', '/rest/api/3/search/jql', { jql, fields: ['summary'], maxResults: 1 });
    return r.issues?.[0]?.key;
  };
  return {
    async precheck(item) {
      if (opts.confidential) return { status: 'error', message: 'Confidential case: walkthrough tasks are created after you press Announce (then Retry failed).' };
      if (!opts.projectKey) return { status: 'error', message: 'No project for walkthrough tasks: link the case to a ticket or set a task project in Settings.' };
      return (await findExisting(item)) ? { status: 'already-done' } : { status: 'ok' };
    },
    async apply(item) {
      const fields: Record<string, unknown> = {
        project: { key: opts.projectKey }, issuetype: { name: 'Task' }, summary: summaryOf(item, opts.nameOf),
        assignee: { accountId: item.from }, labels: [WALKTHROUGH_LABEL],
        description: adf([
          `${opts.nameOf(item.from)} is leaving. Only they know "${item.title ?? item.ref.id}" well. Please spend 15 minutes walking ${opts.nameOf(item.to)} through it.`,
          ...(item.url ? [`Link: ${item.url}`] : []),
          'Created by Loose Ends.',
        ]),
      };
      if (opts.dueDate) fields.duedate = opts.dueDate;
      const created = await http.json<{ key: string }>('jira', 'POST', '/rest/api/3/issue', { fields });
      return { key: created.key };
    },
    async verify(item) {
      const key = (item.after as { key?: string } | undefined)?.key ?? await findExisting(item);
      if (!key) return false;
      try { await http.json('jira', 'GET', p`/rest/api/3/issue/${key}?fields=summary`); return true; } catch (e) {
        if (e instanceof HttpError && e.missing) return false;
        throw e;
      }
    },
  };
}
