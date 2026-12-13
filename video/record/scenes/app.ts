// Scenes recorded with the production Loose Ends install on the demo site (V1, V2).
// Order matters: the demo data is loaded on camera (V2), the gate is tried while it still blocks, and the fix-it
// scenes (successors, execute) run last because they change the case.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from 'playwright';
import { SITE } from '../browser';
import type { Rec } from '../kit';
import { RAW } from '../kit';
import { dismissNoise } from './common';

type Scene = { url?: string; run: (rec: Rec) => Promise<string | void> };

const APP = '2ac8dcb6-c560-47d1-96e2-1e9af0454058';
const ENV = '4362ab76-8e5d-4339-8f42-95f968dd68e7'; // production
export const CONSOLE = `${SITE}/jira/settings/apps/${APP}/${ENV}`;
export const TICKET = process.env.LE_TICKET ?? 'LEOPS-9';

/** Wait for the console's tabs (cold starts can take ~20 s). */
export async function consoleReady(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'Cases' }).waitFor({ timeout: 120000 });
  await page.waitForTimeout(2500);
  await dismissNoise(page);
}

export async function openTab(rec: Rec, name: string): Promise<void> {
  await rec.click(rec.page.getByRole('tab', { name, exact: true }), name, { hold: 2500 });
}

/** Wait until a locator is visible, polling (UI Kit re-renders replace nodes). */
async function until(l: Locator, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await l.first().isVisible().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

const INSTALL_LINK = () => readFileSync(join(RAW, 'install-link.txt'), 'utf8').trim();

export const app: Record<string, Scene> = {
  // The listing and the site picker only: the app is already installed on the recording site.
  'install-listing': {
    run: async (rec) => {
      const page = rec.page;
      await page.goto(INSTALL_LINK(), { waitUntil: 'domcontentloaded' });
      const getApp = page.getByRole('button', { name: 'Get app' });
      await getApp.waitFor({ timeout: 45000 });
      await page.waitForTimeout(2000);
      rec.mark('listing', await rec.box(page.getByText('Permissions', { exact: true }).first()).catch(() => undefined));
      await rec.hold(2500);
      await rec.click(getApp, 'Get app', { hold: 3500 });
      rec.mark('picker');
      await rec.hold(4000);
      return (await page.locator('body').innerText()).slice(0, 600);
    },
  },

  'console-card': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const h = page.getByRole('heading', { name: 'Try Loose Ends in 3 minutes' });
      rec.mark('card', await rec.focus(h, 'card'));
      await rec.hold(2500);
      const steps = page.getByText(/^(step \d|optional|done)$/);
      const first = await rec.box(steps.first());
      const last = await rec.box(page.getByText('Run the live check', { exact: true }));
      rec.mark('steps', { x: first.x - 10, y: first.y - 10, width: 760, height: last.y - first.y + 60 });
      await rec.move(first.x + 20, first.y + 8);
      await rec.hold(1500);
      await rec.move(last.x + 40, last.y + 8, 1600);
      await rec.hold(1500);
    },
  },

  'guide-load-demo': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const btn = page.getByRole('button', { name: 'Load demo data' }).first();
      rec.mark('click', await rec.click(btn, 'Load demo data', { hold: 1500 }));
      await rec.park();
      const open = page.getByRole('button', { name: 'Open demo case' }).first();
      const ok = await until(open, 240000);
      await page.waitForTimeout(2000);
      rec.mark('done', await rec.box(page.getByRole('heading', { name: 'Try Loose Ends in 3 minutes' })).catch(() => undefined));
      await rec.hold(3000);
      return ok ? 'loaded' : 'timed out waiting for Open demo case';
    },
  },
  // Step 2: open the case, scan, read the headline, a row with its reason, and coverage.
  'guide-open-case': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await rec.click(page.getByRole('button', { name: 'Open demo case' }).first(), 'Open demo case', { hold: 2500 });
      const start = page.getByRole('button', { name: 'Start scan' });
      if (await until(start, 15000)) rec.mark('scan', await rec.click(start, 'Start scan', { hold: 1500 }));
      else {
        // Already scanned (a retake): go back to the Scan step and scan again.
        await rec.click(page.getByRole('button', { name: 'Scan', exact: true }), 'Scan', { hold: 1500 });
        rec.mark('scan', await rec.click(page.getByRole('button', { name: 'Scan again' }), 'Scan again', { hold: 1500 }));
      }
      await rec.park();
      const headline = page.getByText(/would break, lock or go dark/).first();
      const ok = await until(headline, 420000);
      await page.waitForTimeout(2500);
      rec.mark('headline', await rec.box(headline).catch(() => undefined));
      await rec.hold(5000);
      const oncall = page.getByText(/on-call/i).first();
      if (await oncall.isVisible().catch(() => false)) {
        await oncall.scrollIntoViewIfNeeded();
        await rec.focus(oncall, 'on-call row', true);
        rec.mark('oncall', await rec.box(oncall));
        await rec.hold(5000);
      }
      const cov = page.getByText(/^Coverage/).first();
      if (await cov.isVisible().catch(() => false)) {
        await cov.scrollIntoViewIfNeeded();
        await page.waitForTimeout(800);
        rec.mark('coverage', await rec.box(cov));
        await rec.hold(5000);
      }
      return (ok ? '' : 'NO HEADLINE ') + (await page.locator('body').innerText()).slice(0, 3000);
    },
  },
  // The gate: add "Loose Ends - offboarding is ready" to the Done transition of the demo project's workflow.
  'workflow-validator': {
    url: `${SITE}/plugins/servlet/project-config/LEOPS/workflows`,
    run: async (rec) => {
      const page = rec.page;
      const edit = page.locator('a.project-config-workflow-edit').first();
      await edit.waitFor({ timeout: 60000 });
      await page.waitForTimeout(2000);
      await dismissNoise(page);
      await rec.click(edit, 'Edit workflow', { hold: 1000 });
      const done = page.getByText('(41)').first();
      await done.waitFor({ timeout: 60000 });
      await page.waitForTimeout(3000);
      await rec.click(done, 'Done transition', { hold: 2000 });
      const add = page.locator('button[data-focus-target="add-rule-validator"]').first();
      rec.mark('rules', await rec.focus(add, 'Validate details', true));
      await rec.click(add, 'Add validate details rule', { hold: 2000 });
      const rule = page.getByRole('heading', { name: 'Loose Ends - offboarding is ready' });
      rec.mark('picker', await rec.focus(rule, 'Loose Ends rule', true));
      await rec.hold(1500);
      await rec.click(rule, 'Loose Ends - offboarding is ready', { hold: 1000 });
      await rec.click(page.getByRole('button', { name: 'Select', exact: true }), 'Select', { hold: 2500 });
      await rec.click(page.getByRole('button', { name: 'Add', exact: true }), 'Add', { hold: 2500 });
      const update = page.getByRole('button', { name: 'Update workflow' }).first();
      for (let i = 0; i < 20 && !(await update.isEnabled().catch(() => false)); i++) await page.waitForTimeout(500);
      await rec.click(update, 'Update workflow', { hold: 1500 });
      const toast = page.getByText('Workflow updated').first();
      await until(toast, 20000);
      rec.mark('saved', await rec.box(toast).catch(() => undefined));
      await rec.hold(2500);
      return (await page.locator('body').innerText()).slice(0, 1500);
    },
  },

  // Step 3: try to close the offboarding ticket; the gate blocks it.
  'guide-gate': {
    url: `${SITE}/browse/${TICKET}`,
    run: async (rec) => {
      const page = rec.page;
      const status = page.getByRole('button', { name: /Change status/ }).first();
      await status.waitFor({ timeout: 90000 });
      await page.waitForTimeout(3000);
      await dismissNoise(page);
      rec.mark('ticket');
      await rec.hold(2000);
      await rec.click(status, 'Change status', { hold: 1500 });
      const done = page.locator('[role=listbox],[role=menu],[role=dialog]').getByText('Done', { exact: true }).first();
      await rec.click(done, 'Done', { hold: 1000 });
      await rec.park();
      await page.waitForTimeout(5000);
      const err = page.getByText(/not ready|NOT READY|Loose Ends/).last();
      rec.mark('error', await rec.box(err).catch(() => undefined));
      await rec.hold(6000);
      return (await page.locator('body').innerText()).slice(0, 2500);
    },
  },

  // Back on the console card, step 3 shows as done.
  'guide-card-ticks': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const step = page.getByText(/^Try to close/).first();
      await step.scrollIntoViewIfNeeded().catch(() => undefined);
      rec.mark('ticked', await rec.focus(step, 'step 3', true));
      await rec.hold(5000);
      return (await page.locator('main').innerText().catch(() => '')).slice(0, 1500);
    },
  },
  // Step 5: the live check compares the scan with what the demo planted.
  'guide-live-check': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const btn = page.getByRole('button', { name: 'Run live check' }).first();
      await btn.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1000);
      // The card already shows the previous run on a retake; wait for the button to come back after this run.
      rec.mark('click', await rec.click(btn, 'Run live check', { hold: 1000 }));
      await rec.park();
      for (let i = 0; i < 240 && (await btn.isEnabled().catch(() => true)); i++) { if (i > 5) break; await page.waitForTimeout(500); }
      for (let i = 0; i < 240 && !(await btn.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000);
      const result = page.getByText(/planted problems found/).first();
      const ok = await until(result, 240000);
      await result.scrollIntoViewIfNeeded().catch(() => undefined);
      await page.waitForTimeout(1200);
      rec.mark('result', await rec.box(result).catch(() => undefined));
      await rec.hold(6000);
      return ok ? await result.innerText() : 'no result';
    },
  },
  // The demand: Atlassian's public tracker.
  'ax-1166': {
    url: 'https://jira.atlassian.com/browse/AX-1166',
    run: async (rec) => {
      const page = rec.page;
      await page.getByRole('heading', { name: 'JIRA API disabling users' }).waitFor({ timeout: 60000 });
      await page.waitForTimeout(2000);
      rec.mark('title', await rec.box(page.getByRole('heading', { name: 'JIRA API disabling users' })));
      await rec.hold(2500);
      const votes = page.getByText('Vote for this issue').first();
      rec.mark('votes', await rec.focus(votes, 'votes', true));
      await rec.hold(4000);
    },
  },

  // The ticket panel on the offboarding ticket, opened from the issue's app actions.
  'ticket-panel': {
    url: `${SITE}/browse/${TICKET}`,
    run: async (rec) => {
      const page = rec.page;
      const apps = page.getByRole('button', { name: 'View app actions' }).first();
      await apps.waitFor({ timeout: 90000 });
      await page.waitForTimeout(3000);
      await dismissNoise(page);
      await rec.hold(1500);
      await rec.click(apps, 'View app actions', { hold: 1500 });
      const item = page.getByRole('menuitem', { name: 'Loose Ends' }).or(page.locator('[role=menu],[role=dialog],[data-testid*=popup]').getByText('Loose Ends', { exact: true })).first();
      await rec.click(item, 'Loose Ends', { hold: 1000 });
      await rec.park();
      const line = page.getByText(/would break, lock or go dark|NOT READY|CANNOT DETERMINE|READY/).first();
      await until(line, 60000);
      await page.waitForTimeout(3000);
      rec.mark('panel', await rec.box(line).catch(() => undefined));
      await rec.hold(6000);
      return (await page.locator('main').innerText().catch(() => '')).slice(0, 2000);
    },
  },

  'benchmark-tab': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Benchmark');
      const t = page.getByRole('table').first();
      await t.waitFor({ timeout: 30000 });
      rec.mark('table', await rec.box(t));
      await rec.hold(5000);
      const safe = page.getByText(/^Verdict safety/).first();
      await safe.scrollIntoViewIfNeeded().catch(() => undefined);
      await page.waitForTimeout(800);
      rec.mark('safety', await rec.box(safe).catch(() => undefined));
      await rec.hold(4000);
      return (await page.locator('main').innerText().catch(() => '')).slice(0, 2500);
    },
  },
  // Hover only: the clean-up button (no click).
  'remove-demo-hover': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const rm = page.getByRole('button', { name: 'Remove demo data' }).first();
      await rm.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1000);
      rec.mark('remove', await rec.focus(rm, 'Remove demo data', true));
      await rec.hold(4000);
    },
  },

};

async function openCase(rec: Rec) {
  const page = rec.page;
  await consoleReady(page);
  await rec.click(page.getByRole('button', { name: 'Open demo case' }).first(), 'Open demo case', { hold: 2500 });
}

async function pick(rec: Rec, combo: Locator, option: string | RegExp, label: string) {
  await rec.click(combo, label, { hold: 800 });
  await rec.click(rec.page.getByRole('option', { name: option }).first(), String(option), { hold: 800 });
}

/** The bulk bar above the successors table. */
function bulkBar(page: Page) {
  return page.locator('div').filter({ has: page.getByRole('button', { name: /^Apply to \d+ row/ }) }).last();
}

async function bulk(rec: Rec, scope: string | RegExp, kind: 'Give to…' | 'Not needed', value: string) {
  const page = rec.page;
  const bar = bulkBar(page);
  await bar.scrollIntoViewIfNeeded();
  const combos = bar.getByRole('combobox');
  await pick(rec, combos.nth(0), scope, 'scope');
  const applyBtn = page.getByRole('button', { name: /^Apply to \d+ row/ });
  if (/Apply to 0 row/.test(await applyBtn.innerText())) return;
  await pick(rec, combos.nth(1), kind, 'kind');
  if (kind === 'Not needed') await rec.type(bar.getByPlaceholder('Why? (required)'), value, 25);
  else {
    const picker = bar.getByRole('combobox', { name: 'Enter people or teams...' });
    if (await picker.isVisible().catch(() => false)) {
      await rec.type(picker, value.split(' ')[0]!, 80);
      await rec.click(page.getByRole('option', { name: new RegExp(value) }).first(), value, { hold: 800 });
    }
  }
  await rec.click(applyBtn, 'Apply', { hold: 1000 });
  await page.waitForTimeout(3000);
}

/** Successors: reasons, the suggestions stay, decide the rest, build the plan. */
export const fixIt: Record<string, Scene> = {
  successors: {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await openCase(rec);
      await rec.click(page.getByRole('button', { name: 'Choose successors →' }), 'Choose successors →', { hold: 2500 });
      await page.getByText('Pick who takes over each item').waitFor({ timeout: 30000 });
      rec.mark('intro');
      await rec.hold(2000);
      await rec.click(page.getByRole('button', { name: 'Page 2' }), 'Page 2', { hold: 1500 });
      const pay = page.locator('tr').filter({ hasText: 'Payments (LEOPS)' }).first();
      await pay.scrollIntoViewIfNeeded();
      rec.mark('reasons', await rec.focus(pay, 'Payments row', true));
      await rec.hold(5000);
      // Rows with no evidence: one at a time on this page (filters and a dashboard outside any project).
      for (let i = 0; i < 6; i++) {
        const next = page.locator('tr').filter({ hasText: 'No evidence for anyone yet.' }).filter({ hasNotText: 'Saved:' }).filter({ hasNotText: /LEDEMO|^SD$|~7120/ }).first();
        if (!(await next.isVisible().catch(() => false))) break;
        const title = (await next.locator('td').first().innerText()).trim();
        const row = page.locator('tr').filter({ has: page.getByRole('link', { name: title, exact: true }) }).first();
        await row.scrollIntoViewIfNeeded();
        await rec.type(row.getByRole('combobox', { name: 'Enter people or teams...' }), 'Priya', 60);
        await rec.click(page.getByRole('option', { name: /Priya Shah/ }).first(), 'Priya Shah', { hold: 500 });
        await rec.click(row.getByRole('button', { name: 'Save' }), 'Save', { hold: 500 });
        await row.getByText('Saved:').waitFor({ timeout: 30000 });
      }
      rec.mark('rows');
      await bulk(rec, /^Only ~7120/, 'Not needed', 'Personal space: archived with the account');
      await bulk(rec, 'Only LEDEMO', 'Give to…', 'Priya Shah');
      await bulk(rec, 'Only SD', 'Give to…', 'Priya Shah');
      rec.mark('bulk');
      const build = page.getByRole('button', { name: 'Build plan →' });
      await build.scrollIntoViewIfNeeded();
      await rec.click(build, 'Build plan →', { hold: 1000 });
      await page.getByRole('button', { name: 'Approve plan' }).waitFor({ timeout: 120000 });
      await page.waitForTimeout(1500);
      rec.mark('plan');
      await rec.hold(3500);
      return (await page.getByText(/change\(s\) in the plan/).first().innerText().catch(() => '?'));
    },
  },
  // Approve, dry run (reads everything again, writes nothing), then execute with read-back.
  'plan-dryrun': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await openCase(rec);
      const approve = page.getByRole('button', { name: 'Approve plan' });
      await approve.waitFor({ timeout: 60000 });
      const summary = page.getByText(/change\(s\) in the plan/).first();
      rec.mark('plan', await rec.box(summary).catch(() => undefined));
      await rec.hold(3500);
      await rec.click(approve, 'Approve plan', { hold: 1500 });
      const dry = page.getByRole('button', { name: 'Run dry run' });
      for (let i = 0; i < 60 && !(await dry.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000);
      rec.mark('dry', await rec.click(dry, 'Run dry run', { hold: 1000 }));
      await rec.park();
      const go = page.getByRole('button', { name: 'Go to execute →' });
      for (let i = 0; i < 400 && !(await go.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000);
      await page.waitForTimeout(1500);
      rec.mark('dryresult', await rec.box(page.getByRole('table').first()).catch(() => undefined));
      await rec.hold(4000);
      await rec.click(go, 'Go to execute →', { hold: 2000 });
      return (await page.locator('main').innerText().catch(() => '')).slice(0, 1200);
    },
  },

  execute: {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await openCase(rec);
      const exec = page.getByRole('button', { name: 'Execute', exact: true }).last();
      await exec.waitFor({ timeout: 60000 });
      await page.waitForTimeout(1500);
      rec.mark('click', await rec.click(exec, 'Execute', { hold: 1000 }));
      await rec.park();
      for (let i = 0; i < 5 && (await exec.isEnabled().catch(() => true)); i++) await page.waitForTimeout(500);
      for (let i = 0; i < 600 && !(await exec.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000);
      await page.waitForTimeout(2000);
      const moved = page.getByText('moved and checked').first();
      rec.mark('done', await rec.box(page.getByRole('table').first()).catch(() => undefined));
      await rec.hold(4000);
      await moved.scrollIntoViewIfNeeded().catch(() => undefined);
      await rec.hold(3000);
      const body = await page.locator('main').innerText().catch(() => '');
      const n = (body.match(/moved and checked/g) ?? []).length, failed = (body.match(/\bfailed\b/g) ?? []).length;
      return `moved-and-checked on screen: ${n}; failed: ${failed}\n` + body.slice(0, 1500);
    },
  },
  // Handover: announce the case, publish the runbook, show the page in Confluence.
  handover: {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await openCase(rec);
      const go = page.getByRole('button', { name: 'Handover →' });
      if (await until(go, 20000)) await rec.click(go, 'Handover →', { hold: 2000 });
      else await rec.click(page.getByRole('button', { name: 'Handover', exact: true }).first(), 'Handover', { hold: 2000 });
      const announce = page.getByRole('button', { name: 'Announce', exact: true });
      if (await announce.isVisible().catch(() => false)) {
        await announce.scrollIntoViewIfNeeded();
        rec.mark('announce', await rec.click(announce, 'Announce', { hold: 1500 }));
        for (let i = 0; i < 60 && (await announce.isVisible().catch(() => false)); i++) await page.waitForTimeout(1000);
      }
      const publish = page.getByRole('button', { name: /^(Publish|Update) runbook$/ });
      await publish.scrollIntoViewIfNeeded();
      if (!(await publish.isEnabled())) await rec.type(page.getByPlaceholder(/Space key/), 'LEDEMO', 90);
      rec.mark('publish', await rec.click(publish, 'Publish runbook', { hold: 1000 }));
      await rec.park();
      const link = page.getByRole('link', { name: /^open the page in / });
      await until(link, 180000);
      await page.waitForTimeout(1500);
      rec.mark('published', await rec.box(link).catch(() => undefined));
      await rec.hold(2500);
      const href = await link.getAttribute('href');
      if (href) {
        await page.goto(href, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(9000);
        await dismissNoise(page);
        rec.mark('runbook');
        await rec.hold(4000);
        await page.mouse.wheel(0, 700);
        await rec.hold(4000);
        await page.mouse.wheel(0, 900);
        await rec.hold(4000);
      }
      return href ?? 'no runbook link';
    },
  },

  // Verdict: automation from the sample export, the checklist, coverage checks by hand, re-check.
  verdict: {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await openCase(rec);
      if (!(await until(page.getByRole('button', { name: 'Re-check now' }), 15000))) {
        await rec.click(page.getByRole('button', { name: 'Verdict', exact: true }).last(), 'Verdict', { hold: 2000 });
      }
      rec.mark('verdict-before');
      await rec.hold(3000);
      const sample = page.getByRole('button', { name: 'Use the sample export (demo)' });
      await sample.scrollIntoViewIfNeeded();
      rec.mark('auto', await rec.click(sample, 'Use the sample export (demo)', { hold: 1000 }));
      const read = page.getByText(/rule\(s\) read/).first();
      await until(read, 60000);
      await page.waitForTimeout(1500);
      rec.mark('rules', await rec.box(read).catch(() => undefined));
      await rec.hold(5000);
      const after = page.getByRole('button', { name: 'Use the sample re-export after fixing (demo)' });
      await rec.click(after, 'Use the sample re-export after fixing (demo)', { hold: 1000 });
      const fixed = page.getByText(/reference\(s\) fixed \(verified by re-export\)/).first();
      await until(fixed, 60000);
      await page.waitForTimeout(1500);
      rec.mark('fixed', await rec.box(fixed).catch(() => undefined));
      await rec.hold(4000);
      // Checklist (things with no API): none of them exist for the demo leaver, so N/A with a note.
      for (let i = 0; i < 12; i++) {
        const row = page.locator('tr').filter({ has: page.getByPlaceholder('Note (needed for N/A)') }).first();
        if (!(await row.isVisible().catch(() => false))) break;
        const title = (await row.locator('td').first().innerText()).trim();
        const stable = page.locator('tr').filter({ hasText: title }).first();
        await stable.scrollIntoViewIfNeeded();
        await rec.type(stable.getByPlaceholder('Note (needed for N/A)'), 'Demo: Maya is not really leaving', 20);
        await rec.click(stable.getByRole('button', { name: 'N/A', exact: true }), 'N/A', { hold: 400, ms: 350 });
        await stable.getByRole('button', { name: 'Reopen' }).waitFor({ timeout: 30000 }).catch(() => undefined);
        await page.waitForTimeout(800);
      }
      rec.mark('checklist');
      // Coverage rows that could not be fully read: record what was checked by hand.
      for (let i = 0; i < 6; i++) {
        const field = page.getByPlaceholder('What did you check?').first();
        if (!(await field.isVisible().catch(() => false))) break;
        await field.scrollIntoViewIfNeeded();
        await rec.type(field, 'Demo hidden page: covered by the live check (30 of 30)', 18);
        const btn = page.getByRole('button', { name: 'I checked this' }).first();
        await rec.click(btn, 'I checked this', { hold: 500 });
        await field.waitFor({ state: 'detached', timeout: 30000 }).catch(() => undefined);
        await page.waitForTimeout(1500);
      }
      rec.mark('attested');
      const recheck = page.getByRole('button', { name: 'Re-check now' });
      await recheck.scrollIntoViewIfNeeded();
      rec.mark('recheck', await rec.click(recheck, 'Re-check now', { hold: 1000 }));
      await rec.park();
      for (let i = 0; i < 5 && (await recheck.isEnabled().catch(() => true)); i++) await page.waitForTimeout(500);
      for (let i = 0; i < 400 && !(await recheck.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000);
      await page.waitForTimeout(2000);
      await page.mouse.wheel(0, -4000);
      await page.waitForTimeout(800);
      rec.mark('verdict');
      await rec.hold(5000);
      return (await page.locator('main').innerText().catch(() => '')).slice(0, 2500);
    },
  },

  // With the case READY, the gate lets the ticket close.
  'gate-ready': {
    url: `${SITE}/browse/${TICKET}`,
    run: async (rec) => {
      const page = rec.page;
      const status = page.getByRole('button', { name: /Change status/ }).first();
      await status.waitFor({ timeout: 90000 });
      await page.waitForTimeout(3000);
      await dismissNoise(page);
      await rec.hold(1500);
      await rec.click(status, 'Change status', { hold: 1500 });
      const done = page.locator('[role=listbox],[role=menu],[role=dialog]').getByText('Done', { exact: true }).first();
      await rec.click(done, 'Done', { hold: 1000 });
      await rec.park();
      await page.waitForTimeout(5000);
      const now = page.getByRole('button', { name: /Change status/ }).first();
      rec.mark('status', await rec.box(now).catch(() => undefined));
      await rec.hold(5000);
      return (await now.innerText().catch(() => '?')) + ' | ' + (await page.locator('body').innerText()).match(/Transition failed[^\n]*\n[^\n]*/)?.[0];
    },
  },
  // After the space admins were added by hand: retry the failed rows, re-check, READY.
  ready: {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await openCase(rec);
      await rec.click(page.getByRole('button', { name: 'Execute', exact: true }).first(), 'Execute step', { hold: 2000 });
      const retry = page.getByRole('button', { name: 'Retry failed' });
      await retry.waitFor({ timeout: 30000 });
      if (await retry.isEnabled()) {
        rec.mark('retry', await rec.click(retry, 'Retry failed', { hold: 1000 }));
        await rec.park();
        for (let i = 0; i < 5 && (await retry.isEnabled().catch(() => true)); i++) await page.waitForTimeout(500);
        for (let i = 0; i < 300 && (await page.getByText(/^failed$/).first().isVisible().catch(() => false)); i++) await page.waitForTimeout(1000);
        await page.waitForTimeout(2000);
        rec.mark('retried', await rec.box(page.getByRole('table').first()).catch(() => undefined));
        await rec.hold(4000);
      }
      await rec.click(page.getByRole('button', { name: 'Verdict', exact: true }).last(), 'Verdict', { hold: 2000 });
      const recheck = page.getByRole('button', { name: 'Re-check now' });
      rec.mark('recheck', await rec.click(recheck, 'Re-check now', { hold: 1000 }));
      await rec.park();
      for (let i = 0; i < 5 && (await recheck.isEnabled().catch(() => true)); i++) await page.waitForTimeout(500);
      for (let i = 0; i < 400 && !(await recheck.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000);
      await page.waitForTimeout(2000);
      const badge = page.getByText(/^(READY|NOT READY|CANNOT DETERMINE)$/).first();
      rec.mark('verdict', await rec.box(badge).catch(() => undefined));
      await rec.hold(5000);
      return (await badge.innerText().catch(() => '?')) + ' | ' + (await page.getByText(/^Ready:|^Not ready:|^Cannot determine:/).first().innerText().catch(() => ''));
    },
  },
};

/** V3 (feature guide): the tabs and features the other videos don't show. */
export const features: Record<string, Scene> = {
  'add-gate': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const btn = page.getByRole('button', { name: 'Add the gate for me' });
      await rec.focus(btn, 'step 3', true);
      rec.mark('button', await rec.box(btn));
      await rec.hold(2000);
      await rec.click(btn, 'Add the gate for me', { hold: 500 });
      await rec.park();
      const on = page.getByText(/^The gate is on "/);
      await until(on, 60000);
      rec.mark('on', await rec.box(on).catch(() => undefined));
      await rec.hold(4000);
      return await on.innerText().catch(() => (page.getByText(/won't change it|Load the demo|Something went wrong/).first().innerText().catch(() => '?')));
    },
  },
  'orphan-sweep': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Orphan sweep');
      rec.mark('tab');
      const run = page.getByRole('button', { name: 'Run sweep now' });
      await rec.click(run, 'Run sweep now', { hold: 1000 });
      await rec.park();
      for (let i = 0; i < 5 && (await run.isEnabled().catch(() => true)); i++) await page.waitForTimeout(500);
      for (let i = 0; i < 300 && !(await run.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000);
      await page.waitForTimeout(1500);
      const result = page.getByText(/object\(s\) owned by/).first();
      rec.mark('result', await rec.box(result).catch(() => undefined));
      await rec.hold(5000);
      return await result.innerText().catch(() => '?');
    },
  },
  continuity: {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Continuity');
      const key = page.getByPlaceholder('Project key, e.g. OPS');
      await rec.click(key, 'project key', { hold: 300 });
      await rec.type(key, 'LEOPS');
      const check = page.getByRole('button', { name: 'Check the team' });
      await rec.click(check, 'Check the team', { hold: 1000 });
      await rec.park();
      await until(page.getByRole('button', { name: 'Check the team' }), 400000);
      await page.waitForTimeout(1500);
      const head = page.getByText(/people checked/).first();
      rec.mark('result', await rec.box(head).catch(() => undefined));
      await rec.hold(3000);
      const table = page.getByRole('table').first();
      if (await table.isVisible().catch(() => false)) { rec.mark('table', await rec.focus(table, 'team table')); await rec.hold(5000); }
      return (await head.innerText().catch(() => '?')) + ' | ' + (await page.getByText(/would leave something/).first().innerText().catch(() => ''));
    },
  },
  'settings-tab': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Settings');
      rec.mark('top');
      await rec.hold(3000);
      for (const label of [/offboarding project/i, /auto-start/i, /Teamwork Graph/i, /retention|Retention/]) {
        const l = page.getByText(label).first();
        if (await l.isVisible().catch(() => false) || await l.count()) {
          rec.mark(String(label).replace(/[^a-z-]/gi, '').slice(0, 14), await rec.focus(l, String(label)).catch(() => undefined));
          await rec.hold(2500);
        }
      }
      return 'ok';
    },
  },
  'audit-tab': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Audit');
      await page.getByRole('table').first().waitFor({ timeout: 30000 }).catch(() => undefined);
      rec.mark('log', await rec.box(page.getByRole('table').first()).catch(() => undefined));
      await rec.hold(3000);
      await rec.click(page.getByRole('button', { name: 'Verify chain' }), 'Verify chain', { hold: 500 });
      const ok = page.getByText(/^Chain (intact|broken)/);
      await until(ok, 30000);
      // The wide audit table lets the click scroll the page sideways; put it back before showing the result.
      await page.evaluate(() => { for (const el of [document.scrollingElement, ...document.querySelectorAll('*')]) if (el && el.scrollLeft) el.scrollLeft = 0; });
      for (const f of page.frames()) await f.evaluate(() => { for (const el of [document.scrollingElement, ...document.querySelectorAll('*')]) if (el && el.scrollLeft) el.scrollLeft = 0; }).catch(() => undefined);
      await page.waitForTimeout(500);
      rec.mark('chain', await rec.box(ok).catch(() => undefined));
      await rec.hold(4000);
      return await ok.innerText().catch(() => '?');
    },
  },
  'about-tab': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'About');
      rec.mark('about');
      await rec.hold(6000);
      return 'ok';
    },
  },
  'new-case-form': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const who = page.getByText('Who is leaving?').first();
      rec.mark('form', await rec.focus(who, 'New case'));
      await rec.hold(3000);
      const mode = page.getByText(/role change|Role change/).first();
      if (await mode.count()) { rec.mark('mode', await rec.focus(mode, 'role change', true)); await rec.hold(3000); }
      return 'ok';
    },
  },
};
