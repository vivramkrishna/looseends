// Exact manual steps per automation rule hit (plan §13.2 step 4). Apps can't edit rules (V5).
// ⚠ VERIFY the automation UI labels and the rule URL pattern on the dev site.
import type { AutomationHitKind, AutomationRuleHit } from '../../shared/types';

export function ruleUrl(siteUrl: string, ruleId: string): string {
  return `${siteUrl.replace(/\/$/, '')}/jira/settings/automation#/rule/${encodeURIComponent(ruleId)}`;
}

export function manualSteps(rule: AutomationRuleHit, kind: AutomationHitKind, siteUrl: string, leaverName: string, successorName?: string): string[] {
  const open = `Open rule "${rule.name}" (${ruleUrl(siteUrl, rule.ruleId)}).`;
  const to = successorName ?? 'Automation for Jira';
  const paths = rule.hits.filter((h) => h.kind === kind).map((h) => h.path);
  const where = paths.length > 0 ? ` (export path: ${paths.join(', ')})` : '';
  switch (kind) {
    case 'actor':
      return [open, 'Go to Rule details → Actor.', `Change the actor from ${leaverName} to ${to}.`, 'Publish the rule.'];
    case 'owner':
      return [open, 'Go to Rule details → Owner.', `Change the owner from ${leaverName} to ${successorName ?? 'the new owner'}.`, 'Publish the rule.'];
    case 'assigns':
      return [open, `Edit the "Assign" action${where}.`, `Replace ${leaverName} with ${successorName ?? 'the new assignee'}.`, 'Publish the rule.'];
    case 'notifies':
      return [open, `Edit the notification action${where}.`, `Remove ${leaverName}${successorName ? ` and add ${successorName}` : ''}.`, 'Publish the rule.'];
    case 'condition':
      return [open, `Edit the condition or JQL${where}.`, `Replace ${leaverName}'s account ID${successorName ? ` with ${successorName}'s` : ''}.`, 'Publish the rule.'];
    default:
      return [open, `Find ${leaverName}'s account ID${where} and replace or remove it.`, 'Publish the rule.'];
  }
}
