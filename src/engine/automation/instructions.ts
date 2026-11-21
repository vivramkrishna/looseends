// Exact manual steps per automation rule hit (plan §13.2 step 4). Apps can't edit rules (V5).
// UI labels and the rule URL (numeric id from the export) checked on the dev site, 21 Nov 2026:
// rules are called "flows"; actor lives under ••• → Settings, owner under ••• → Flow details.
import type { AutomationHitKind, AutomationRuleHit } from '../../shared/types';

export function ruleUrl(siteUrl: string, ruleId: string): string {
  return `${siteUrl.replace(/\/$/, '')}/jira/settings/automation#/rule/${encodeURIComponent(ruleId)}`;
}

export function manualSteps(rule: AutomationRuleHit, kind: AutomationHitKind, siteUrl: string, leaverName: string, successorName?: string): string[] {
  const open = `Open flow "${rule.name}" (${ruleUrl(siteUrl, rule.ruleId)}).`;
  const to = successorName ?? 'Automation for Jira';
  const paths = rule.hits.filter((h) => h.kind === kind).map((h) => h.path);
  const where = paths.length > 0 ? ` (export path: ${paths.join(', ')})` : '';
  switch (kind) {
    case 'actor':
      return [open, 'Open ••• → Settings → Actor.', `Change the actor from ${leaverName} to ${to}.`, 'Save.'];
    case 'owner':
      return [open, 'Open ••• → Flow details → Owner.', `Change the owner from ${leaverName} to ${successorName ?? 'the new owner'}.`, 'Save.'];
    case 'assigns':
      return [open, `Edit the "Assign" action${where}.`, `Replace ${leaverName} with ${successorName ?? 'the new assignee'}.`, 'Save.'];
    case 'notifies':
      return [open, `Edit the notification action${where}.`, `Remove ${leaverName}${successorName ? ` and add ${successorName}` : ''}.`, 'Save.'];
    case 'condition':
      return [open, `Edit the condition or JQL${where}.`, `Replace ${leaverName}'s account ID${successorName ? ` with ${successorName}'s` : ''}.`, 'Save.'];
    default:
      return [open, `Find ${leaverName}'s account ID${where} and replace or remove it.`, 'Save.'];
  }
}

/** One-step alternative for actor/owner hits: Jira's own bulk tool (Automation → ••• → Transfer User). */
export function transferUserHint(siteUrl: string, leaverName: string): string {
  return `To move every flow ${leaverName} owns or runs as in one go: ${siteUrl.replace(/\/$/, '')}/jira/settings/automation → ••• → Transfer User.`;
}
