// Drives the production build in Chromium on a desktop and a phone: npm run build && npm run e2e.
// Playwright is not a dependency of the project; it has to be available on the machine.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { preview } from 'vite';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const server = await preview({ preview: { port: 4199, strictPort: true }, logLevel: 'error' });
const home = 'http://localhost:4199/';
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

let failed = 0;
let last;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
};
const until = async (what, read, seconds = 60) => {
  for (let t = 0; t < seconds * 4; t++) {
    const v = await read();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${what}`);
};

async function open(options, settings = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const problems = [];
  last = { page, problems };
  const foreign = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  context.on(
    'request',
    (r) => /^https?:/.test(r.url()) && !r.url().startsWith(home) && foreign.push(r.url()),
  );
  await context.addInitScript(
    (s) => {
      if (!localStorage.getItem('drosophila.settings'))
        localStorage.setItem('drosophila.settings', JSON.stringify(s));
    },
    { quality: 'low', reduced: true, catchUp: false, ...settings },
  );
  await page.goto(home);
  const reading = async () => {
    const t = await page.locator('.masthead').innerText();
    return {
      day: Number(/Day ([\d.]+)/.exec(t)?.[1]),
      agents: Number(/([\d,]+) agents/.exec(t)?.[1].replace(',', '')),
    };
  };
  await until('the first agents', async () => (await reading()).agents > 0);
  return { context, page, problems, foreign, reading };
}

const section = async (page, name) => {
  const panel = page.getByRole('complementary', {
    name: name === 'Journal' ? 'Research Journal' : name,
    exact: true,
  });
  if (!(await panel.count())) await page.getByRole('navigation').getByRole('button', { name }).click();
  await panel.waitFor();
};
const wide = (page) =>
  page.evaluate(() => {
    const p = document.querySelector('.panel .body');
    return (
      document.documentElement.scrollWidth > innerWidth + 1 || (!!p && p.scrollWidth > p.clientWidth + 1)
    );
  });
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const SECTIONS = [
  'Terrarium',
  'Individuals',
  'Civilization',
  'Rosetta',
  'Experiments',
  'Journal',
  'Observatory',
];

async function desktop() {
  console.log('\nDesktop, 1440 by 900');
  const { context, page, problems, foreign, reading } = await open({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  check('a first visit is introduced', await page.locator('.welcome').isVisible());
  await shot(page, 'desktop-welcome');
  await page.evaluate(() => navigator.serviceWorker.ready);

  await page.keyboard.press(' ');
  await page.waitForTimeout(600);
  const still = await page.locator('.reading').innerText();
  await page.waitForTimeout(1500);
  check('space pauses', (await reading()).day === Number(/Day ([\d.]+)/.exec(still)[1]));
  await page.keyboard.press(' ');

  await section(page, 'Rosetta');
  await page.getByRole('button', { name: /Run a full lesson/ }).click();
  const speed = (name) =>
    page.getByRole('radiogroup', { name: 'Speed' }).getByRole('radio', { name, exact: true }).click();
  await speed('Max');
  const verdict = await until(
    'the lesson to finish',
    async () => {
      if (await page.getByRole('button', { name: /Run a full lesson/ }).count())
        return /Supported association|Supported generalisation|cause unknown|Not supported|Generalis/.exec(
          await page.locator('.panel .body').innerText(),
        )?.[0];
      return null;
    },
    240,
  );
  await speed('1x');
  check('a lesson ends in a measured verdict, whichever it is', !!verdict, verdict);
  await shot(page, 'desktop-rosetta');
  const learned = await page.locator('.panel .body').innerText();
  check(
    'the dictionary shows the response and the comparison world',
    /Approached it\s+\d+%/.test(learned) && /Same places, no signal\s+\d+%/.test(learned),
  );

  await page.keyboard.press(' ');
  await page.waitForTimeout(500);
  await section(page, 'Terrarium');
  await page.locator('#world-name').fill('The Amber Colony');
  await page.getByRole('button', { name: 'Save now' }).click();
  await page.getByText('Saved.', { exact: true }).waitFor();
  const before = await reading();
  await page.reload();
  await until('the saved world', async () => (await reading()).agents > 0);
  const after = await reading();
  check(
    'a reload restores the world',
    Math.abs(after.day - before.day) <= 0.2 && Math.abs(after.agents - before.agents) <= 12,
    `day ${before.day} then ${after.day}, ${before.agents} then ${after.agents} agents`,
  );
  check('its name is kept', (await page.locator('.masthead').innerText()).includes('The Amber Colony'));
  await section(page, 'Rosetta');
  check(
    'the dictionary is kept',
    (await page.locator('.panel .body').innerText()).includes(verdict),
    verdict,
  );

  await section(page, 'Journal');
  const replay = page.locator('.panel').getByRole('button', { name: 'View replay' });
  if (await replay.count()) {
    for (const [button, panel] of [
      ['Investigate', null],
      ['Run control experiment', 'Experiments'],
    ]) {
      await page.locator('.panel').getByRole('button', { name: button }).first().click();
      await page.waitForTimeout(800);
      const now = await page
        .locator('.panel h2')
        .innerText()
        .catch(() => 'the terrarium');
      check(`"${button}" leads somewhere`, panel ? now === panel : now !== 'Research Journal', now);
      await section(page, 'Journal');
    }
    await replay.first().click();
    const shown = () =>
      page
        .locator('.holding')
        .innerText({ timeout: 1000 })
        .catch(() => '');
    await until('the replay', async () => /Replay:/.test(await shown()) && (await reading()).agents > 0);
    const start = (await reading()).day;
    check('a finding can be replayed', start > 0 && start < before.day, `from day ${start}`);
    await shot(page, 'desktop-replay');
    await page.getByRole('button', { name: 'Leave' }).click();
    await until('the terrarium again', async () => Math.abs((await reading()).day - before.day) < 1);
  } else console.log('--   no finding in this world, so replay was not checked');

  await section(page, 'Terrarium');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export file' }).click(),
  ]);
  const path = `${tmpdir()}/drosophila-e2e.drosophila`;
  await file.saveAs(path);
  check(
    'a world can be exported',
    statSync(path).size > 100_000 && readFileSync(path).length > 0,
    `${(statSync(path).size / 1e6).toFixed(1)} MB`,
  );
  await page.locator('#import-file').setInputFiles(path);
  const list = page.locator('.masthead select');
  await until('the imported world', async () => (await list.count()) && (await reading()).agents > 0);
  const [name, back] = [await list.locator('option:checked').innerText(), await reading()];
  check(
    'and imported again',
    name === 'drosophila-e2e' && Math.abs(back.day - after.day) <= 0.3,
    `day ${back.day}, ${back.agents} agents`,
  );
  await page.locator('#import-file').setInputFiles({
    name: 'bad.drosophila',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('not a save at all'),
  });
  check(
    'a file that is not a save is refused in words',
    (await page
      .getByText('This file is not a Drosophila save.')
      .isVisible({ timeout: 3000 })
      .catch(() => false)) ||
      (await until('the refusal', () => page.getByText('This file is not a Drosophila save.').count(), 5)) >
        0,
  );

  await page
    .getByRole('button', { name: /^No agent signals|signals/i })
    .first()
    .click();
  await until('two worlds side by side', async () => (await page.locator('.views canvas').count()) === 2);
  await page.waitForTimeout(3000);
  check(
    'a branch runs beside its original',
    /Day [\d.]+, \d+ agents/.test(await page.locator('.beside').innerText()),
  );
  await shot(page, 'desktop-branch');
  await page
    .getByRole('button', { name: 'Side by side' })
    .last()
    .click()
    .catch(() => {});

  await section(page, 'Experiments');
  await page.locator('#level-attention summary').click();
  await page
    .locator('#level-attention')
    .getByRole('slider', { name: /Worlds/ })
    .fill('6');
  await page.locator('#level-attention').getByRole('button', { name: 'Run the experiment' }).click();
  await until(
    'the experiment',
    async () => /Your latest run/.test(await page.locator('#level-attention').innerText()),
    180,
  );
  check(
    'an experiment runs in the browser and reports a test',
    /Permutation test/.test(await page.locator('#level-attention').innerText()),
  );
  await shot(page, 'desktop-experiment');

  for (const name of SECTIONS) {
    await section(page, name);
    await page.waitForTimeout(500);
    check(`${name} fits its panel`, !(await wide(page)));
  }
  await page.keyboard.press('h');
  await page.waitForTimeout(500);
  check(
    'the interface can be hidden',
    !(await page.getByRole('navigation').isVisible()) && !(await page.locator('.panel').isVisible()),
  );
  await shot(page, 'desktop-hidden');
  await page.keyboard.press('h');

  await context.setOffline(true);
  await page.reload();
  await until('the offline copy', async () => (await reading()).agents > 0);
  check('it opens and runs without a network', (await reading()).agents > 0);
  check('nothing was requested from another address', foreign.length === 0, foreign[0]);
  check('no errors were logged', problems.length === 0, problems[0]);
  await context.close();
}

async function phone(name, options) {
  console.log(`\n${name}`);
  const { context, page, problems, reading } = await open(options);
  await page.waitForTimeout(1500);
  // A control counts only if a finger put on its middle would reach it.
  const lost = await page
    .locator('nav button, .transport button, .transport select, .welcome button')
    .evaluateAll((list) =>
      list
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width && !e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        })
        .map((e) => e.getAttribute('aria-label') ?? e.textContent.slice(0, 20)),
    );
  check('no control is cut off or covered', lost.length === 0, lost.join(' | '));
  await shot(page, `${name.split(',')[0].toLowerCase().replace(/ /g, '-')}-welcome`);
  for (const s of SECTIONS) {
    await section(page, s);
    await page.waitForTimeout(700);
    const small = await page.locator('.panel button:visible, nav button:visible').evaluateAll((list) =>
      list
        .filter((b) => {
          const r = b.getBoundingClientRect();
          return r.width > 0 && Math.min(r.width, r.height) < 32;
        })
        .map((b) => b.textContent || b.getAttribute('aria-label')),
    );
    check(
      `${s} fits, with buttons a thumb can hit`,
      !(await wide(page)) && small.length === 0,
      small.slice(0, 3).join(' | '),
    );
    await shot(page, `${name.split(',')[0].toLowerCase().replace(/ /g, '-')}-${s}`);
  }
  await section(page, 'Terrarium');
  await page.getByRole('button', { name: 'Banana', exact: true }).click();
  const open1 = await page
    .locator('.holding')
    .innerText()
    .catch(() => '');
  check('a chosen food waits to be placed', /banana/i.test(open1), open1.replace(/\n/g, ' '));
  const { day } = await reading();
  await until('time to pass', async () => (await reading()).day > day, 60);
  check('the world keeps running', true);
  check('no errors were logged', problems.length === 0, problems[0]);
  await context.close();
}

try {
  if (!process.argv.includes('phone')) await desktop();
  await phone('Phone, upright', devices['Pixel 7']);
  await phone('Phone on its side, 844 by 390', {
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
} catch (e) {
  failed++;
  console.log('FAIL', e.message.split('\n').slice(0, 6).join(' | '));
  console.log('Errors on the page:', last?.problems.join(' | ') || 'none');
  await shot(last.page, 'stopped');
}
await browser.close();
await server.close();
console.log(failed ? `\n${failed} checks failed` : '\nEverything passed');
process.exit(failed ? 1 : 0);
