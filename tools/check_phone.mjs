// Check the production build, including its real service worker. Chrome touch
// emulation is a functional test, not a benchmark of Safari or an iPhone GPU.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const executablePath = [process.env.CHROME, '/usr/bin/chromium', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
// Optionally exercise the exact compressed build that is serving a phone.
const port = Number(process.env.CHECK_PORT);
const server = port ? null : await preview({ preview: { host: '127.0.0.1', port: 0 } });
const base = port ? 'http://127.0.0.1:' + port + '/' : server.resolvedUrls.local[0];
const url = new URL(process.env.CHECK_PATH || './', base).href;
let browser;
try {
  browser = await chromium.launch({ executablePath, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const errors = [];
  for (const offline of [false, true]) {
    await context.setOffline(offline);
    const page = await context.newPage();
    page.setDefaultTimeout(150000);
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (msg.type() === 'error' && /webgl|shader|three\.js/i.test(msg.text())) errors.push(msg.text()); });
    page.on('requestfailed', req => { if (req.url().startsWith(url.split('#')[0])) errors.push(req.url()); });
    await page.route(/googleapis|gstatic|open-meteo/, r => r.fulfill({ contentType: 'text/css', body: '' }));
    // Exercise a tap before the game bundle has even arrived on the cold visit.
    let release;
    if (!offline) {
      const wait = new Promise(resolve => { release = resolve; });
      await page.route('**/assets/index-*.js', async r => { await wait; await r.continue(); });
    }
    await page.addInitScript(() => {
      window.passportPopup = false;
      new MutationObserver(() => {
        if (document.querySelector('#placeCard:not(.hidden)')) window.passportPopup = true;
      }).observe(document, {subtree: true, attributes: true, attributeFilter: ['class']});
    });
    const response = await page.goto(url, { waitUntil: 'commit' });
    if (offline) assert(response.fromServiceWorker(), 'Offline document was not served by the phone cache');
    if (!offline) {
      await page.locator('#bootRoam').waitFor({ state: 'visible' });
      if (process.env.CHECK_SHOTS) await page.screenshot({ path: process.env.CHECK_SHOTS + '/launch.png' });
      await page.locator('#bootRoam').tap();
      release();
    } else {
      await page.locator('#boot').waitFor({ state: 'detached' });
      await page.locator('#btnQuick').tap();
    }
    await page.waitForFunction(() => !document.querySelector('#boot') && document.querySelector('#tJump')?.offsetWidth);
    const walk={
      '#blanton':'Laura Lee Blanton Building','#blanton-fountain':'Blanton Fountain',
      '#engineering-garden':'Engineering Garden','#amphitheater':'Hillcrest Foundation Amphitheater',
      '#east-walk':'Hughes-Trigg Bridge','#student-terrace':'Hughes-Trigg Terrace',
      '#fincher-east':'Fincher East Terrace','#centennial':'Centennial Pavilion','#collins':'Collins Terrace'
    }[new URL(url).hash];
    if(walk)await page.waitForFunction(name=>document.querySelector('#areaName').textContent===name,walk);
    const indoor={
      '#science-152':'Fondren Science 152','#science-153':'Fondren Science 153',
      '#blanton-lobby':'Blanton Lobby','#blanton-overlook':'Blanton Overlook',
      '#caruth-lobby':'Caruth Lobby','#caruth-lounge':'Caruth Heritage Lounge',
      '#dig':'Deason Innovation Gym','#vester-hughes':'Vester Hughes',
      '#science-lobby':'Fondren Science Lobby',
      '#rotunda':'Dallas Hall Rotunda','#mccord':'McCord Auditorium','#dallas-ground':'Thomson Study Area'}[new URL(url).hash];
    if (indoor) {
      await page.waitForFunction(name=>document.querySelector('#areaName').textContent===name,indoor);
      for (const button of ['#tWeb','#travelBar']) assert.equal(await page.locator(button).isVisible(),false);
      console.log('Free Roam opened inside '+indoor+' with pedestrian controls.');
    }
    if (new URL(url).hash==='#cox') {
      await page.waitForFunction(() => document.querySelector('#areaName').textContent.includes('Cox Family Commons'));
      console.log('Free Roam opened in the Commons.');
    }
    if (new URL(url).hash==='#rankin') {
      await page.waitForFunction(()=>document.querySelector('#areaName').textContent==='Rankin Avenue');
      console.log('Free Roam opened on Rankin Avenue.');
    }
    const shop = {'#snider':"Kuby's Sausage House",'#hillcrest':"Bubba's Cooks Country"}[new URL(url).hash];
    if (shop) {
      await page.waitForFunction(name=>document.querySelector('#areaName').textContent===name,shop);
      console.log('Free Roam opened at '+shop);
    }
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { polling: 250 });
    assert.equal(await page.evaluate(() => navigator.serviceWorker.controller.scriptURL),
      new URL('phone-worker.js',url).href);
    const size = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return [c.width, c.height];
    });
    assert.deepEqual(size, [585, 1266]);
    if (!offline) {
      const missing = await page.evaluate(async () => {
        // A host that forgets assets can return the HTML shell with status 200.
        const files=performance.getEntriesByType('resource')
          .filter(r=>r.name.includes('/assets/') && new URL(r.name).origin===location.origin);
        const bad=[];
        for (const file of files) {
          const hit=await caches.match(file.name);
          if (!hit || hit.headers.get('content-type')?.includes('text/html')) bad.push(file.name);
        }
        return bad;
      });
      assert.deepEqual(missing, [], 'Phone cache missing assets');
      const session = await context.newCDPSession(page);
      const send = (type, points) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      await send('touchStart', [{ x: 96, y: 640 }]);
      await send('touchMove', [{ x: 96, y: 550 }]);
      await page.waitForSelector('#stick.on', { state: 'attached' });
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
      await send('touchEnd', []);
      await page.waitForSelector('#stick.on', { state: 'detached' });
    }
    if (process.env.CHECK_SHOTS) await page.screenshot({ path: process.env.CHECK_SHOTS + (offline ? '/offline.png' : '/play.png') });
    assert.equal(await page.evaluate(() => window.passportPopup), false, 'Unexpected mobile Passport card');
    if (!new URL(url).hash) {
      const stamp = await page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('smusim.passport') || '{}');
        document.getElementById('tMenu').click();
        const pass = [...document.querySelectorAll('#sheet .sheetRow')].find(b => b.textContent.includes('Campus Passport'));
        pass.click();
        const open = !!document.querySelector('#passport:not(.hidden) .stamp.got');
        document.getElementById('btnPassClose').click();
        return { saved: !!saved.quad, open };
      });
      assert.deepEqual(stamp, { saved: true, open: true }, 'Quiet stamp and manual Passport access');
    }
    console.log(offline ? 'Offline relaunch and Resume Free Roam passed.' : 'Cold shortcut, full mobile resolution and touch stick passed.');
    await page.close();
    assert.deepEqual(errors, []);
  }
} finally {
  await browser?.close();
  await server?.close();
}
