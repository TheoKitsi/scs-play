import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({root:process.env.SCS_TEST_ROOT || 'docs',port:0});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,locale:'de-DE'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  // Use physical hit points: locator.click()/tap() could silently scroll the
  // requested button into view and conceal an unreachable page or control.
  async function walk(container, required, persistent = []) {
    const box = page.locator(container);
    const bar = box.locator(':scope > .page-controls');
    await bar.waitFor();
    const reached = new Set();
    for (let i = 0; i < 80; i++) {
      const state = await box.evaluate((el, selectors) => {
        const point = node => {
          if (!node) return null;
          const r = node.getBoundingClientRect();
          const x = r.x + r.width / 2, y = r.y + r.height / 2;
          return node.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
        };
        const rail = el.querySelector(':scope > .page-controls');
        const next = rail.lastElementChild;
        return {overflow:getComputedStyle(el).overflowY,top:el.scrollTop,
          reached:selectors.filter(s => point(el.querySelector(s))),
          done:next.disabled,next:point(next),prev:point(rail.firstElementChild)};
      },required);
      assert.equal(state.overflow,'hidden');
      for (const selector of persistent) {
        assert.ok(state.reached.includes(selector), `${container}: ${selector} stays above the pager on page ${i + 1}`);
      }
      state.reached.forEach(item => reached.add(item));
      if (state.done) {
        assert.ok(i > 0 && state.prev);
        await page.touchscreen.tap(state.prev.x,state.prev.y);
        await page.waitForFunction(([selector,top]) => document.querySelector(selector).scrollTop < top,[container,state.top]);
        break;
      }
      assert.ok(state.next,`${container}: next button is hittable`);
      await page.touchscreen.tap(state.next.x,state.next.y);
      await page.waitForFunction(([selector,top]) => document.querySelector(selector).scrollTop > top,[container,state.top]);
      assert.ok(i < 79,`${container}: finite page count`);
    }
    assert.deepEqual(required.filter(s => !reached.has(s)),[],`${container}: controls reachable by paging alone`);
  }
  await page.goto(server.baseUrl);
  const gameChoices = ['klassik','beginner','mix','garden'].map(action => `.hub-game-list .hub-game-choice[data-action="${action}"]`);
  await walk('#hub .hub-scroll',[...gameChoices,'[data-action=today]']);
  await page.locator('#hub [data-action=settings]').tap();
  await walk('#settings .screen-content',['#toggleMotion','#toggleSound','#selectLang','#btnEngagementReport','.btn-back-bottom'],['.btn-back-bottom']);
  await page.goto(server.baseUrl+'/?view=arcade');
  await page.locator('#btnAllModes').click();
  await walk('#modePickerGrid',['[data-mode-choice=klassik]','[data-mode-choice=mix]','[data-mode-choice=chaos]']);
  await page.goto(server.baseUrl+'/privacy-policy.html?lang=en');
  await walk('body',['h1:lang(en)','footer a']);
  assert.deepEqual(errors,[]);
  console.log('PASS 320×568: touch paging reaches all four game choices, the secondary actions, settings, catalog and legal footer.');
} finally {
  await browser.close();
  await server.close();
}
