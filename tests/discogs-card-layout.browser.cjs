const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { createFixture, ORIGIN } = require('../walkthrough/source/demo-fixture.cjs');

(async () => {
  const out = process.env.RCRD_VISUAL_DIR;
  if (out) fs.mkdirSync(out, { recursive: true });
  const fixture = createFixture(path.resolve(__dirname, '..'), { fontManifest: {} });
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(fixture.sdkInstaller, fixture.initial);
    await context.route('**/*', route => fixture.route(route));
    const page = await context.newPage();
    await page.goto(ORIGIN);
    await page.evaluate(() => {
      const base = {
        artist: 'The Paper Lanterns', year: 2020, tone: '#274d3a', accent: '#d9ff48',
        word: 'LP', format: 'Vinyl', source: 'discogs', image: '', releaseId: 9001
      };
      collection.splice(0, collection.length,
        { ...base, title: 'Northern Lights', instanceId: 101 },
        { ...base, title: 'A Long Album Title That Tests Card Wrapping', instanceId: 102 },
        { ...base, title: 'At the River', instanceId: 103, rcrdNotes: { location: 'Shelf A', condition: 'Near Mint' } },
        { ...base, title: 'The Second Sunrise', instanceId: 104 });
      wantlist.splice(0, wantlist.length,
        { ...base, title: 'Northern Lights' },
        { ...base, title: 'A Long Album Title That Tests Card Wrapping', releaseId: 9002 },
        { ...base, title: 'At the River', releaseId: 9003 });
      renderCollection(); renderWantlist();
    });
    for (const width of [1440, 900, 620, 600, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const view of ['collection', 'wantlist']) {
        await page.evaluate(target => {
          document.querySelectorAll('.view').forEach(node => node.classList.toggle('active-view', node.id === target));
          document.querySelectorAll('.sidebar nav a').forEach(node => node.classList.toggle('active', node.dataset.view === target));
          document.querySelector('#toast').classList.remove('show');
        }, view);
        if (out && [1440, 390].includes(width)) await page.screenshot({ path: path.join(out, `${view}-${width}.png`) });
        const geometry = await page.evaluate(target => {
          const cards = [...document.querySelectorAll(`#${target}Grid > article`)];
          const actions = cards.flatMap(card => [...card.querySelectorAll('.want-card-actions > *, .collection-card-actions > *')]);
          return { viewport: innerWidth, documentWidth: document.documentElement.scrollWidth,
            cardRects: cards.map(card => ({ left: card.getBoundingClientRect().left, right: card.getBoundingClientRect().right, width: card.getBoundingClientRect().width })),
            actions: actions.map(action => ({ text: action.textContent.trim(), width: action.getBoundingClientRect().width,
              height: action.getBoundingClientRect().height, color: getComputedStyle(action).color,
              right: action.getBoundingClientRect().right, cardRight: action.closest('article').getBoundingClientRect().right })) };
        }, view);
        if (geometry.documentWidth > geometry.viewport + 1 ||
            geometry.cardRects.some(card => card.right > geometry.viewport + 1) ||
            geometry.actions.some(action => action.right > action.cardRight + 1)) {
          throw new Error(`${view} at ${width}px overflows: ${JSON.stringify(geometry)}`);
        }
        if (view === 'collection') {
          const widths = geometry.cardRects.map(card => card.width);
          assert.ok(widths.length >= 2 && Math.max(...widths) - Math.min(...widths) <= 1, `collection cards use equal columns at ${width}px`);
        }
      }
    }
    await context.close();
    console.log('Discogs collection and wantlist cards fit at desktop, tablet, and mobile widths.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
