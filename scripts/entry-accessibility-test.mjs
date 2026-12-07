import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({root: 'docs', port: 0});
const browser = await chromium.launch();
const phone = { viewport: {width: 360, height: 640}, isMobile: true, hasTouch: true, locale: 'de-DE' };
const errors = [];

// Two real touch contacts; changing CSS font size would not test browser zoom.
async function pinch(page, client, selector) {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  const r = await target.boundingBox();
  const x = Math.max(100, Math.min(260, r.x + r.width / 2));
  const y = Math.max(15, Math.min(620, r.y + r.height / 2));
  for (let i = 0; i < 8; i++) {
    const dx = 15 + i * 8;
    await client.send('Input.dispatchTouchEvent', {
      type: i ? 'touchMove' : 'touchStart',
      touchPoints: [{x: x - dx, y, id: 1}, {x: x + dx, y, id: 2}],
    });
  }
  await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await page.waitForFunction(() => visualViewport.scale > 1.05);
}

try {
  const page = await browser.newPage(phone);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.audioSourcesStarted = 0;
    for (const prototype of [OscillatorNode.prototype, AudioBufferSourceNode.prototype]) {
      const start = prototype.start;
      prototype.start = function (...args) { window.audioSourcesStarted++; return start.apply(this, args); };
    }
  });
  const client = await page.context().newCDPSession(page);
  await page.goto(`${server.baseUrl}/?view=collection`);
  await page.locator('#hub [data-action=settings]').waitFor();
  assert.equal(await page.evaluate(() => audioSourcesStarted), 0, 'No blocked or queued intro sounds');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#hub')).opacity === '1' &&
    !document.querySelector('#hub').classList.contains('screen-enter'));
  await page.locator('#hub [data-action=play]').tap();
  const lowestOpacity = await page.locator('#hub').evaluate(async hub => {
    let minimum = 1;
    const start = performance.now();
    do {
      await new Promise(resolve => requestAnimationFrame(resolve));
      minimum = Math.min(minimum, Number(getComputedStyle(hub).opacity));
    } while (performance.now() - start < 650);
    return minimum;
  });
  assert.ok(lowestOpacity >= .8, 'The persistent dock and its current page never flash black during a tab switch');
  await page.locator('#hub [data-action=settings]').tap();
  await page.locator('#settings.active #toggleSound:checked').waitFor();
  await page.locator('#toggleSound').uncheck();
  await page.locator('#toggleMusic').uncheck();
  await pinch(page, client, '#settingsDisplay legend');
  await page.reload();
  await page.locator('#hub [data-action=looks]').tap();
  await page.locator('[data-preview-id=default]').first().tap();
  await pinch(page, client, '#designPreviewNote');
  // Reading the magnified note can move the action below the visual viewport.
  // Bring it back into view without resetting the pinch scale.
  await page.locator('#btnCloseDesignPreview').evaluate(button =>
    button.scrollIntoView({block: 'center', inline: 'center', behavior: 'instant'}));
  assert.ok(await page.evaluate(() => visualViewport.scale > 1.05));
  // CDP input positions are relative to the magnified visual viewport.
  const closePoint = await page.locator('#btnCloseDesignPreview').evaluate(button => {
    const r = button.getBoundingClientRect();
    return {
      x: r.x + r.width / 2 - visualViewport.offsetLeft,
      y: r.y + r.height / 2 - visualViewport.offsetTop,
    };
  });
  assert.ok(await page.evaluate(({x, y}) =>
    x > 0 && x < visualViewport.width && y > 0 && y < visualViewport.height, closePoint));
  await client.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [closePoint]});
  await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await page.locator('#designPreviewOverlay').waitFor({state: 'hidden'});
  assert.equal(await page.evaluate(() => audioSourcesStarted), 0, 'Muted reload and navigation remain silent');

  await page.goto(`${server.baseUrl}/?view=garden`);
  await page.locator('#pwFire').waitFor();
  await page.locator('#pwArena .pw-loading').waitFor({state: 'detached'});
  const field = await page.locator('#pwArena canvas').boundingBox();
  await page.touchscreen.tap(field.x + field.width / 2, field.y + field.height * 170 / 560);
  await page.locator('#pwFire').tap();
  await page.locator('#pwNext:not(:disabled)').waitFor();
  await page.locator('#pwNext').focus();
  const actions = new Set();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    actions.add(await page.locator(':focus').getAttribute('id'));
  }
  assert.deepEqual(actions, new Set(['pwResultReplay', 'pwShare', 'pwNext']), 'Decorative SVG never traps forward Tab at Next');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'pwShare');

  const full = await browser.newPage(phone);
  full.on('pageerror', error => errors.push(error.message));
  await full.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
  });
  await full.goto(server.baseUrl);
  await full.locator('#appDialog.active').waitFor();
  assert.match(await full.locator('#appDialogTitle').innerText(), /Speichern/);
  await full.locator('#appDialogConfirm').tap();
  await full.locator('#hub.active [data-action=garden]').tap();
  await full.locator('#pwArena .pw-loading').waitFor({state: 'detached'});
  await full.locator('#pwPause').tap();
  await full.locator('#pwResume').tap();
  await full.locator('#pwFire:not(:disabled)').waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: silent cold/muted entry, real pinch zoom, result dialog keyboard loop and playable guest entry with full storage');
} finally {
  await browser.close();
  await server.close();
}
