/** Real-browser coverage for cached music, HTTP ranges, and offline app loading.
 * Run after build:prod; set SCS_BASE to test the published game instead. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';
import { MATERIAL_FILES } from '../js/engine/materialAssets.js';
import { CONFIG } from '../js/config.js';
import { arenaWorld } from '../js/renderers/arenaWorld.js';

const EXTERNAL_BASE = process.env.SCS_BASE || '';

async function loadTrack(page, track) {
  const result = await page.evaluate(async name => {
    const audio = new Audio(`audio/music/${name}.mp3`);
    (globalThis.__pwaTestAudio ||= []).push(audio);
    audio.preload = 'metadata';
    const outcome = await new Promise(resolve => {
      const timer = setTimeout(() => resolve('timeout'), 15000);
      const finish = value => { clearTimeout(timer); resolve(value); };
      audio.addEventListener('loadedmetadata', () => finish('loaded'), { once: true });
      audio.addEventListener('error', () => finish('error'), { once: true });
      audio.load();
    });
    let playing = false;
    let playback = null;
    if (outcome === 'loaded') {
      await audio.play();
      // Metadata can be ready before the audio output clock advances on a
      // busy runner. Require actual playback, not a fixed scheduling window.
      const deadline=performance.now()+5000;
      while (!audio.paused && !audio.error && audio.currentTime===0 && performance.now()<deadline) {
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      playing = !audio.paused && audio.currentTime > 0 && !audio.error;
      playback = { time: audio.currentTime, paused: audio.paused, ready: audio.readyState, network: audio.networkState };
      audio.pause();
    }
    return { outcome, playing, playback, duration: Number.isFinite(audio.duration) ? audio.duration : 0, error: audio.error?.message };
  }, track);
  assert.equal(result.outcome, 'loaded', `${track} must decode through the service worker: ${result.error || result.outcome}`);
  assert.ok(result.duration > 0, `${track} must have usable audio metadata`);
  assert.ok(result.playing, `${track} must actually play, not fall back to a silent/failed media element: ${JSON.stringify(result)}`);
}

async function run() {
  const server = EXTERNAL_BASE ? null : await startStaticServer({ root: process.env.SCS_TEST_ROOT || 'docs', port: 0 });
  let browser;
  try {
    const base = EXTERNAL_BASE || server.baseUrl + '/';
    browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    await context.addInitScript(() => localStorage.setItem('scsQa', '1'));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(`${message.text()} (${message.location().url})`);
    });

    await page.goto(new URL('privacy-policy.html', base).href, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await caches.open('qa-neighbor-app');
      await caches.open('scs-v0');
    });
    await page.goto(`${base}?view=arcade`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 30000 });
    const state = await page.evaluate(async () => ({
      cacheNames: await caches.keys(),
      tracks: (await (await fetch('audio/music/tracks.json')).json()).tracks,
    }));
    assert.ok(state.cacheNames.includes('qa-neighbor-app'), 'Updating the game must preserve neighboring app caches');
    assert.ok(!state.cacheNames.includes('scs-v0'), 'The new worker must retire old game caches');
    assert.ok(state.tracks.length > 0, 'The release must ship its music catalog');
    console.log('PASS scoped cache activation');
    if (!EXTERNAL_BASE) {
      const bytes = await page.evaluate(async () => {
        const name = (await caches.keys()).find(key => /^scs-v\d+$/.test(key));
        const cache = await caches.open(name);
        let total = 0;
        for (const request of await cache.keys()) {
          total += (await (await cache.match(request)).arrayBuffer()).byteLength;
        }
        return total;
      });
      assert.ok(bytes <= 16 * 1024 * 1024, `Installed cache exceeds 16 MiB: ${bytes} bytes`);
      console.log(`PASS installed cache budget: ${bytes} bytes`);
    }
    const fonts = await page.evaluate(async () => {
      await document.fonts.load('500 16px Outfit', 'Größe Weiß');
      await document.fonts.load('500 16px "Space Grotesk"', 'Übung 123');
      const cache = await caches.open((await caches.keys()).find(name => /^scs-v\d+$/.test(name)));
      const fontFiles = [...[300, 400, 500, 600, 700, 800, 900].map(weight => `outfit-${weight}`), ...[400, 500, 600, 700].map(weight => `space-grotesk-${weight}`)];
      const cached = await Promise.all(fontFiles.map(async name => {
        const response = await cache.match(new URL(`fonts/${name}.woff2`, location.href).href);
        return response?.ok && new TextDecoder().decode((await response.arrayBuffer()).slice(0, 4)) === 'wOF2';
      }));
      return { cached, external: performance.getEntriesByType('resource').filter(entry => /fonts\.(googleapis|gstatic)\.com/.test(entry.name)).map(entry => entry.name) };
    });
    assert.equal(fonts.cached.length, 11);
    assert.ok(fonts.cached.every(Boolean), 'All local font cuts must be precached before going offline');
    assert.deepEqual(fonts.external, [], 'Typography must not make third-party font requests');

    const networkRange = await context.request.get(new URL('audio/music/menu.mp3', base).href, { headers: { Range: 'bytes=10-31' } });
    assert.equal(networkRange.status(), 206, 'The test server must reproduce GitHub Pages byte-range responses');
    assert.equal((await networkRange.body()).byteLength, 22);
    if (!EXTERNAL_BASE) {
      assert.equal((await context.request.get(new URL('%invalid', base).href)).status(), 400, 'Malformed URLs must not crash the QA server');
      assert.equal((await context.request.head(base)).status(), 200);
    }
    console.log('PASS real HTTP range responses');

    for (const track of state.tracks) {
      await loadTrack(page, track);
      console.log(`PASS cached music: ${track}`);
    }

    const ranges = await page.evaluate(async () => {
      const cacheName = (await caches.keys()).find(name => /^scs-v\d+$/.test(name));
      const cache = await caches.open(cacheName);
      const url = new URL('audio/music/menu.mp3', location.href).href;
      const original = new Uint8Array(await (await cache.match(url)).arrayBuffer());
      const partial = await fetch(url, { headers: { Range: 'bytes=10-31' } });
      const data = new Uint8Array(await partial.arrayBuffer());
      return {
        status: partial.status, header: partial.headers.get('content-range'),
        matches: data.length === 22 && data.every((byte, i) => byte === original[i + 10]),
      };
    });
    assert.equal(ranges.status, 206);
    assert.ok(ranges.header.startsWith('bytes 10-31/'));
    assert.ok(ranges.matches, 'Cached range bytes must match the original track exactly');
    console.log('PASS cached range content');

    const uncached = await page.evaluate(async () => {
      const cacheName = (await caches.keys()).find(name => /^scs-v\d+$/.test(name));
      const cache = await caches.open(cacheName);
      const url = new URL('audio/music/menu.mp3', location.href).href;
      await cache.delete(url);
      const partial = await fetch(url, { headers: { Range: 'bytes=10-31' } });
      await partial.arrayBuffer();
      const storedPartial = Boolean(await cache.match(url));
      const complete = await fetch(url);
      await complete.arrayBuffer();
      return { status: partial.status, storedPartial, restored: (await cache.match(url))?.status };
    });
    assert.equal(uncached.status, 206, 'Uncached partial responses must reach the browser');
    assert.equal(uncached.storedPartial, false, 'Partial network content must not poison the complete-file cache');
    assert.equal(uncached.restored, 200);
    console.log('PASS uncached range and full-file recovery');

    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#btnGuest', { state: 'visible', timeout: 10000 });
    assert.ok(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'Offline reload must remain controlled by the worker');
    console.log('PASS offline app reload');
    assert.equal(await page.evaluate(async () => {
      const faces = await Promise.all([
        ...[300, 400, 500, 600, 700, 800, 900].map(weight => document.fonts.load(`${weight} 16px Outfit`, 'Größe Weiß')),
        ...[400, 500, 600, 700].map(weight => document.fonts.load(`${weight} 16px "Space Grotesk"`, 'Übung 123')),
      ]);
      return faces.every(list => list.length > 0 && list.every(face => face.status === 'loaded'));
    }), true, 'Offline fonts must actually load, not silently fall back');
    console.log('PASS all 11 local, precached and decoded offline DE/EN font cuts');
    const art = await page.evaluate(async files => Promise.all(files.map(async src => {
      const image = new Image(); image.src = src; await image.decode();
      return { src, width: image.naturalWidth, height: image.naturalHeight };
    })), [...MATERIAL_FILES, ...CONFIG.MODE_ORDER.map(mode => arenaWorld(mode).room),
      ...['coast','coast-day','coast-night','coast-morning','seed','mirrors','palace'].map(name=>`img/scenery/${name}.webp`)]);
    assert.equal(new Set(art.map(image => image.src)).size, art.length, 'Every arcade mode has a distinct location');
    assert.ok(art.every(image => image.width > 0 && image.height > 0), 'All original materials and restoration atlases decode offline before their first use');
    console.log(`PASS all ${art.length} material and studio assets decoded offline`);
    for (const track of state.tracks) {
      await loadTrack(page, track);
      console.log(`PASS offline music: ${track}`);
    }
    // No arcade module or Phaser instance has been opened online. A first
    // guest launch must resolve every lazy engine chunk from the worker cache.
    await page.locator('#btnGuest').click();
    await page.waitForSelector('#home.active');
    await page.locator('#btnPlay').click();
    await page.waitForSelector('#tutorial.active,#game.active');
    if (await page.locator('#tutorial.active').count()) await page.locator('#btnTutorialSkip').click();
    await page.waitForFunction(() => __SCS_QA__.gameState().running && __SCS_QA__.gameState().stimulusId != null
      && __SCS_QA__.arcadeRendererState()?.ready);
    const offlineTask = await page.evaluate(() => __SCS_QA__.gameState());
    await page.waitForTimeout(120);
    await page.locator(`#game .corner-shape[data-dir="${offlineTask.direction}"]`).tap();
    await page.waitForFunction(() => __SCS_QA__.gameState().correct > 0 && __SCS_QA__.arcadeRendererState().hits > 0);
    assert.equal(await page.locator('.arcade-engine-layer canvas').count(), 1);
    await page.locator('#btnPause').click();
    await page.locator('#btnPauseQuit').click();
    await page.waitForSelector('#home.active');
    assert.equal(await page.locator('.arcade-engine-layer').count(), 0);
    console.log('PASS first-ever offline arcade launch, lazy Phaser engine, real answer and disposal');
    await page.goto(base);
    await page.locator('#hub.active [data-action=play][aria-current=page]').waitFor();
    const choices = page.getByRole('region', {name:/^(Spielauswahl|Choose a game)$/}).getByRole('button');
    assert.deepEqual(await choices.evaluateAll(nodes => nodes.map(el => el.dataset.action)), ['klassik', 'beginner', 'mix', 'garden']);
    for (const button of await choices.all()) {
      assert.ok(await button.isVisible(), 'Each game can be chosen on the offline root');
    }
    const shortcuts = await page.evaluate(async () => {
      const listing = await (await fetch('manifest.json')).json();
      for (const shot of listing.screenshots) {
        const img = new Image(); img.src = shot.src; await img.decode();
        if (`${img.naturalWidth}x${img.naturalHeight}` !== shot.sizes) throw Error(`Invalid install preview ${shot.src}`);
      }
      const icon = new Image(); icon.src = document.querySelector('link[rel=apple-touch-icon]').href; await icon.decode();
      if (icon.naturalWidth !== 180 || icon.naturalHeight !== 180) throw Error('Missing iOS home screen icon');
      return listing.shortcuts.map(s=>s.url);
    });
    assert.deepEqual(shortcuts.map(url => new URL(url, base).searchParams.get('view')).sort(), ['collection', 'garden', 'play']);
    for (const url of shortcuts) {
      const href = new URL(url,base);
      await page.goto(href.href);
      const entry=href.searchParams.get('view');
      await page.locator(entry==='garden' ? '#prism.active #pwArena canvas' : `#hub.active [data-action="${entry}"][aria-current]`).waitFor();
    }
    console.log('PASS offline install screenshots, home-screen icon and all three launch shortcuts');
    for (const file of ['privacy-policy.html', 'terms-of-service.html']) {
      for (const lang of ['de', 'en']) {
        await page.goto(new URL(`${file}?lang=${lang}`, base).href, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(language => document.documentElement.lang === language && document.querySelector(`article[lang="${language}"]:not([hidden])`), lang);
        assert.equal(await page.locator('article:not([hidden]) h1').count(), 1, 'Offline legal navigation must not fall back to the game');
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(17, 25, 50)');
        assert.match(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundImage), /\/img\/scenery\/coast\.webp/);
      }
    }
    console.log('PASS offline bilingual legal documents and their own stylesheet/script');
    assert.deepEqual(errors, [], `PWA release must not emit browser errors: ${errors.join('; ')}`);
    console.log('PWA release tests passed without browser errors.');
  } finally {
    if (browser) await browser.close();
    if (server) await server.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
