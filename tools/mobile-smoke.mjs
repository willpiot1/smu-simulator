// Touch-device browser regression checks. Requires local Vite and isolated Chrome
// with --remote-debugging-port=9287. No account or personal browser data is used.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
const url = process.argv[2] || 'http://127.0.0.1:5187';
const out = process.argv[3] || '/tmp/smu-mobile';
mkdirSync(out, { recursive: true });
const tabs = await (await fetch('http://127.0.0.1:9287/json/list')).json();
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map(), errors = [], checks = [];
ws.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(m.error) : p.resolve(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails);
});
const call = (method, params = {}) => new Promise((resolve, reject) => { pending.set(++id, {resolve,reject}); ws.send(JSON.stringify({id,method,params})); });
const ev = async expression => {
  const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value;
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const check = (name, value) => { assert.ok(value, name); checks.push(name); };
const visible = selector => ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return !!e && !!e.getClientRects().length && getComputedStyle(e).visibility!=='hidden'})()`);
const rect = selector => ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height}})()`);
const touch = (type, points) => call('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ radiusX: 2, radiusY: 2, force: 1, ...p })) });
const tap = async selector => { const r=await rect(selector); await touch('touchStart',[{x:r.x,y:r.y,id:1}]); await touch('touchEnd',[]); await wait(140); };
const screenshot = async name => { const s=await call('Page.captureScreenshot',{format:'png'});writeFileSync(`${out}/${name}.png`,Buffer.from(s.data,'base64')); };
const viewport = async (width,height) => {
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5}); await wait(200);
};
let init;
try {
  await call('Runtime.enable'); await call('Page.enable'); await viewport(390,844);
  init = await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.clear();localStorage.setItem('smusim.settings',JSON.stringify({time:'noon',wx:'clear',quality:'low',shadows:false,gameDay:'off',lights:'off'}));`});
  errors.length = 0; // Runtime.enable can replay errors from the previously open page.
  await call('Page.navigate',{url});
  const deadline=Date.now()+120000;
  while(!(await ev('!document.getElementById("boot") && !!document.getElementById("btnPlay")'))) { if(Date.now()>deadline||errors.length)throw Error(JSON.stringify(errors));await wait(500); }
  check('Touch layout selected',await ev('document.body.classList.contains("touch-ui")'));
  await tap('#btnPlay'); await tap('#btnCustomDone'); await tap('#btnEnter'); await wait(500);
  for(const selector of ['#minimap','#clock','#gamesPanel','#travelBar','#chat','#placeCard','#banner','#areaTitle','#tIron','#tWeb']) check(`${selector} absent from default play`,!(await visible(selector)));
  for(const selector of ['#tMap','#btnMobileMenu','#stick','#tJump']) {check(`${selector} usable`,await visible(selector));const r=await rect(selector);check(`${selector} at least 44px`,r.w>=44&&r.h>=44);}
  check('Center of view accepts camera gestures', await ev('document.elementFromPoint(innerWidth/2,innerHeight/2).id === "game"'));
  await screenshot('portrait-play');
  const dev=await ev('!!window.__smu');
  if(dev){
    const stick=await rect('#stick'),start=await ev('__smu.player.pos.toArray()');
    await touch('touchStart',[{id:1,x:stick.x,y:stick.y}]);
    await touch('touchMove',[{id:1,x:stick.x,y:stick.y-35}]);await wait(300);
    const yaw=await ev('__smu.player.camYaw');
    await touch('touchStart',[{id:1,x:stick.x,y:stick.y-35},{id:2,x:300,y:350}]);
    await touch('touchMove',[{id:1,x:stick.x,y:stick.y-35},{id:2,x:340,y:365}]);await wait(150);
    check('Joystick and look work simultaneously',await ev(`__smu.player.pos.distanceTo({x:${start[0]},y:${start[1]},z:${start[2]}})>0.1 && Math.abs(__smu.player.camYaw-${yaw})>0.01`));
    await touch('touchEnd',[]); await wait(100);
    check('Releasing touch clears movement',await ev('__smu.input.stick.x===0 && __smu.input.stick.y===0 && !__smu.input.dragging'));
    await ev('__smu.input.stick.y=-1');
  }
  await tap('#btnMobileMenu'); check('Menu opens',await ev('document.getElementById("mobileMenu").open'));
  if(dev)check('Menu stops and clears input',await ev('!__smu.input.enabled && __smu.input.stick.y===0'));
  await screenshot('portrait-menu');
  await tap('#travelBar [data-mode="bike"]');
  check('Travel selection closes menu',!(await ev('document.getElementById("mobileMenu").open')));
  if(dev)check('Bike selection reaches game',await ev('__smu.player.vehicle==="bike"'));
  await tap('#btnMobileMenu');await tap('#travelBar [data-mode="walk"]');
  await tap('#btnMobileMenu'); await tap('[data-mobile-action="settings"]');
  check('Settings opens without menu overlap',await visible('#settings'));
  await screenshot('portrait-settings');await tap('#btnSettingsClose');
  check('Close settings restores controls',await visible('#stick'));
  await tap('#btnMobileMenu');await tap('[data-mobile-action="settings"]');await tap('#btnPassport');check('Passport remains accessible',await visible('#passport'));await tap('#btnPassportCloseTop');
  await tap('#tMap');check('Map opens on one tap',await visible('#bigmap'));await tap('#bmClose');
  await tap('#btnMobileMenu');await tap('[data-mobile-action="chat"]');check('Chat is opt-in',await visible('#chat'));await tap('#mobileChatClose');await wait(180);
  await tap('#btnMobileMenu');await tap('[data-mobile-action="settings"]');await tap('#btnTour');check('Challenge has compact HUD',await visible('#gameHud'));check('Challenge details stay off play screen',!(await visible('#gameList')));
  await tap('#btnMobileMenu');const timer=await ev('document.getElementById("gameTimer").textContent');await wait(250);check('Menu pauses challenge timer',await ev(`document.getElementById('gameTimer').textContent===${JSON.stringify(timer)}`));await tap('#btnGiveUp');
  await wait(2000);
  for(const [name,w,h] of [['small-portrait',375,667],['landscape',844,390],['small-landscape',667,375]]) {
    await viewport(w,h);
    check(`${name} has no horizontal overflow`,await ev('document.documentElement.scrollWidth<=innerWidth'));
    for(const s of ['#stick','#tJump','#tMap','#btnMobileMenu']){const r=await rect(s);check(`${name} ${s} inside viewport`,r.x-r.w/2>=0 && r.y-r.h/2>=0 && r.x+r.w/2<=w && r.y+r.h/2<=h);}
    await screenshot(name);
  }
  if(dev){
    await tap('#btnMobileMenu');await tap('#travelBar [data-mode="heli"]');
    check('Flight reveals climb, descend and land',await visible('#tDown') && await visible('#tLand') && await ev('document.getElementById("tJump").textContent==="UP"'));
    await screenshot('flight-controls');
    const down=await rect('#tDown');await touch('touchStart',[{id:1,x:down.x,y:down.y}]);check('Descent can be held',await ev('__smu.input.down("KeyQ")'));await touch('touchEnd',[]);
    check('Descent releases',await ev('!__smu.input.down("KeyQ")'));
  }
  check('No uncaught browser errors',errors.length===0);
  writeFileSync(`${out}/checks.json`,JSON.stringify({url,dev,checks,errors},null,2));
  console.log(JSON.stringify({passed:checks.length,checks,errors},null,2));
} finally { if(init)await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier}); ws.close(); }
