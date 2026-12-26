// Compare the mobile index path to the unculled interior at the same
// resolution and pose. Read pixels only here, never in the game loop.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const executablePath = [process.env.CHROME, '/usr/bin/chromium', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
const server = await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({executablePath, args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()); });
  await page.route('**/test.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Dallas Hall</title>'}));
  await page.goto(server.resolvedUrls.local[0]+'test.html');
  const results=await page.evaluate(async()=>{
    const {compare}=await import('/tools/rotunda_pixels.js');
    return compare();
  });
  console.table(results);
  assert.deepEqual(errors,[]);
  assert(results.every(t=>t.delta===0 && t.drawn>0 && t.drawn<t.full));
} finally {
  await browser?.close();
  await server.close();
}
