// V5 "Without Loose Ends": Sam Rivera's access is suspended with nothing checked first, and we film what happens.
// Set-up objects come from record/v5-setup.ts (filter + board, component) and the imported automation rule.
// Order: before-* while Sam is active, then v5-suspend (changes the site), then the after-* scenes.
import type { Page } from 'playwright';
import { SITE } from '../browser';
import type { Rec } from '../kit';
import { dismissNoise } from './common';
import { CONSOLE, consoleReady } from './app';

type Scene = { url?: string; run: (rec: Rec) => Promise<string | void> };

export const SAM = '712020:8e5ddf78-0b39-415e-80d4-747b2cb51ad5';
const ORG = '25189cb1-1c67-4da1-a219-97579d915044';
export const ADMIN_SAM = `https://admin.atlassian.com/o/${ORG}/users/${SAM}`;
export const RULE = `${SITE}/jira/settings/automation#/rule/01a27729-b36e-7640-a1ab-8e086e7e5b0a`;
const BOARD = `${SITE}/jira/software/c/projects/LEOPS/boards/36`;

async function gotIt(page: Page): Promise<void> {
  const b = page.getByRole('button', { name: 'Got it', exact: true });
  if (await b.isVisible().catch(() => false)) await b.click().catch(() => undefined);
}

/** Open the rule's Settings panel (view mode) so the Actor field is on screen. */
async function ruleSettings(rec: Rec): Promise<void> {
  const page = rec.page;
  await page.getByText('Assign the work item to').waitFor({ timeout: 40000 });
  await gotIt(page);
  await rec.hold(1500);
  rec.mark('flow', { x: 380, y: 200, width: 380, height: 330 });
  await rec.hold(2500);
  await rec.click(page.getByRole('button', { name: 'More Actions' }), 'More Actions', { hold: 900 });
  await rec.click(page.getByRole('menuitem', { name: 'Settings' }), 'Settings', { hold: 2000 });
  await rec.focus(page.getByText('Actor', { exact: false }).last(), 'actor', true);
  rec.mark('actor', { x: 1110, y: 550, width: 390, height: 110 });
  await rec.hold(3500);
}

const visibleText = (page: Page, t: string) => page.locator(`:text-is("${t}"):visible`).first();

/** A ticket's details panel: the assignee, then the component. */
async function ticket(rec: Rec, assignee: string): Promise<string> {
  const page = rec.page;
  await dismissNoise(page);
  await rec.hold(1500);
  const a = await rec.focus(visibleText(page, assignee), 'assignee', true);
  rec.mark('assignee', { x: a.x - 40, y: a.y - 40, width: 360, height: 90 });
  await rec.hold(3500);
  const comp = visibleText(page, 'Payments API');
  if (await comp.isVisible().catch(() => false)) {
    const c = await rec.focus(comp, 'component', true);
    rec.mark('component', { x: c.x - 20, y: c.y - 40, width: 320, height: 80 });
    await rec.hold(3000);
  }
  await rec.park();
  await rec.hold(1000);
  return (await page.locator('body').innerText()).match(/Assignee[\s\S]{0,40}/)?.[0] ?? '';
}

export const v5: Record<string, Scene> = {
  'v5-before-rule': {
    url: RULE,
    run: async (rec) => {
      await ruleSettings(rec);
      return (await rec.page.locator('body').innerText()).split('Actor')[1]?.slice(0, 60);
    },
  },

  'v5-before-ticket': { url: `${SITE}/browse/LEOPS-26`, run: (rec) => ticket(rec, 'Sam Rivera') },

  'v5-suspend': {
    url: ADMIN_SAM,
    run: async (rec) => {
      const page = rec.page;
      await page.getByRole('heading', { name: 'Sam Rivera' }).waitFor({ timeout: 30000 });
      await rec.hold(2000);
      await rec.click(page.getByRole('button', { name: 'More actions for user Sam Rivera' }), 'More actions', { hold: 1200 });
      await rec.focus(page.getByRole('menuitem', { name: 'Suspend access' }), 'Suspend access', true);
      await rec.hold(1200);
      await rec.click(page.getByRole('menuitem', { name: 'Suspend access' }), 'Suspend access', { hold: 1500 });
      await page.getByText('Suspended', { exact: true }).first().waitFor({ timeout: 20000 });
      await rec.park();
      rec.mark('suspended', await rec.box(page.getByText('Suspended', { exact: true }).first()).then((b) => ({ x: b.x - 60, y: b.y - 20, width: 900, height: 70 })));
      await rec.hold(4500);
      return (await page.locator('body').innerText()).match(/Suspended[\s\S]{0,120}/)?.[0];
    },
  },

  'v5-ticket-after': { url: `${SITE}/browse/LEOPS-28`, run: (rec) => ticket(rec, 'Leo Park') },
  'v5-rule-ticket-after': { url: `${SITE}/browse/LEOPS-29`, run: (rec) => ticket(rec, 'Leo Park') },

  'v5-audit-after': {
    url: RULE,
    run: async (rec) => {
      const page = rec.page;
      await page.getByText('Assign the work item to').waitFor({ timeout: 40000 });
      await gotIt(page);
      await rec.hold(1500);
      await rec.click(page.getByTestId('rule-builder-tab-audit-log'), 'Audit log', { hold: 2500 });
      const more = page.getByRole('button', { name: /Show more operations information/ });
      await more.first().waitFor({ timeout: 40000 });
      await gotIt(page);
      await rec.hold(1500);
      const status = visibleText(page, 'Some errors');
      rec.mark('statuses', await rec.focus(status, 'Some errors', true).then((b) => ({ x: 340, y: b.y - 30, width: 1180, height: 260 })));
      await rec.hold(3000);
      await rec.click(more.first(), 'expand', { hold: 2500 });
      const msg = page.getByText(/flow actor doesn't have permission/).first();
      await msg.waitFor({ timeout: 20000 });
      const m = await rec.focus(msg, 'error', true);
      rec.mark('error', { x: m.x - 40, y: m.y - 50, width: Math.max(m.width + 80, 700), height: 110 });
      await rec.hold(5000);
      await rec.park();
      await rec.hold(1000);
      return (await msg.innerText()).trim();
    },
  },

  'v5-restore': {
    url: ADMIN_SAM,
    run: async (rec) => {
      const page = rec.page;
      await page.getByRole('heading', { name: 'Sam Rivera' }).waitFor({ timeout: 30000 });
      await rec.hold(1500);
      rec.mark('restore', await rec.click(page.getByRole('button', { name: 'Restore access' }), 'Restore access', { hold: 1500 }));
      await page.getByText('Access restored').first().waitFor({ timeout: 20000 });
      await rec.park();
      await rec.hold(3500);
      return 'restored';
    },
  },

  // After restoring access: the same person through Loose Ends. A case for Sam (new, or reopened on a retake),
  // scanned on camera. Automation rules need the export, uploaded on the Verdict step (after Execute), so the case
  // stays CANNOT DETERMINE here; the live export was checked off camera (VERIFY-LOG, V5).
  'v5-case': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const row = page.getByRole('row').filter({ hasText: 'Sam Rivera' }).first();
      if (await row.isVisible().catch(() => false)) {
        await rec.click(row.getByRole('button', { name: 'Open' }), 'Open', { hold: 2500 });
        const again = page.getByRole('button', { name: 'Scan again' });
        if (!(await again.isVisible().catch(() => false))) await rec.click(page.getByRole('button', { name: 'Scan', exact: true }), 'Scan', { hold: 1500 });
        rec.mark('scan', await rec.click(again, 'Scan again', { hold: 1500 }));
      } else {
        const who = page.getByRole('combobox', { name: 'Enter people or teams...' }).first();
        await who.scrollIntoViewIfNeeded();
        rec.mark('form', await rec.box(page.getByText('Who is leaving?').first()).then((b) => ({ x: b.x - 20, y: b.y - 40, width: 700, height: 320 })));
        await rec.type(who, 'Sam', 90);
        const opt = page.getByRole('option', { name: /Sam Rivera/ }).first();
        await opt.waitFor({ timeout: 20000 });
        await rec.click(opt, 'Sam Rivera', { hold: 1200 });
        await rec.click(page.getByRole('button', { name: 'Create case' }), 'Create case', { hold: 2500 });
        const start = page.getByRole('button', { name: 'Start scan' });
        await start.waitFor({ timeout: 60000 });
        rec.mark('scan', await rec.click(start, 'Start scan', { hold: 1500 }));
      }
      await rec.park();
      const headline = page.getByText(/would break, lock or go dark/).first();
      const end = Date.now() + 420000;
      while (Date.now() < end && !(await headline.isVisible().catch(() => false))) await page.waitForTimeout(1000);
      await page.waitForTimeout(2500);
      rec.mark('headline', await rec.box(headline).catch(() => undefined));
      await rec.hold(4000);
      const table = page.getByRole('table').filter({ hasText: "Sam's open payments work" }).first();
      await table.scrollIntoViewIfNeeded().catch(() => undefined);
      await page.waitForTimeout(800);
      rec.mark('findings', await rec.box(table).catch(() => undefined));
      await rec.hold(8000);
      // The verdict chip: automation rules are not checked until someone uploads the automation export.
      await page.mouse.wheel(0, -4000);
      await page.waitForTimeout(800);
      const chip = visibleText(page, 'CANNOT DETERMINE');
      rec.mark('verdict', await rec.focus(chip, 'verdict', true).then((b) => ({ x: b.x - 500, y: b.y - 30, width: 700, height: 90 })).catch(() => undefined));
      await rec.hold(4000);
      await rec.park();
      return (await page.locator('main').innerText().catch(() => page.locator('body').innerText())).slice(0, 5000);
    },
  },

  'v5-board-after': {
    url: BOARD,
    run: async (rec) => {
      const page = rec.page;
      await dismissNoise(page);
      await rec.hold(4000);
      await rec.park();
      await rec.hold(2000);
      return (await page.locator('body').innerText()).slice(0, 1200);
    },
  },
};
