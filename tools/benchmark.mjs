// Isolated Chrome CDP benchmark. Run with a dev server and Chrome --headless=new
// --user-data-dir=/tmp/smu-benchmark --remote-debugging-port=9287.
// node tools/benchmark.mjs http://127.0.0.1:5187 /tmp/smu-before
import { writeFileSync } from 'node:fs';
const [url = 'http://127.0.0.1:5187', out = '/tmp/smu-benchmark'] = process.argv.slice(2);
const tabs = await (await fetch('http://127.0.0.1:9287/json/list')).json();
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map(), errors = [];
ws.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(m.error) : p.resolve(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails);
});
const call = (method, params = {}) => new Promise((resolve, reject) => {
  pending.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
  const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};
try {
  await call('Runtime.enable');
  await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
  const init = await call('Page.addScriptToEvaluateOnNewDocument', { source: `
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = cb => window.__benchPause ? 0 : raf(cb);
    let seed = 42; Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    localStorage.setItem('smusim.settings', JSON.stringify({time:'noon',wx:'clear',quality:'high',shadows:true,gameDay:'off',lights:'off'}));
  ` });
  await call('Page.navigate', { url });
  const deadline = Date.now() + 180000;
  while (!(await evaluate('!!window.__smu'))) {
    if (Date.now() > deadline || errors.length) throw new Error('Boot failed: ' + JSON.stringify(errors));
    await new Promise(r => setTimeout(r, 500));
  }
  await evaluate('window.__benchPause = true');
  await new Promise(r => setTimeout(r, 1000));
  const result = await evaluate(`(async () => {
    const s = window.__smu, {renderer:r,post,scene,camera,landmarks,sky} = s;
    const gl = r.getContext();
    const info = { userAgent:navigator.userAgent, viewport:[innerWidth,innerHeight], dpr:r.getPixelRatio(),
      bootMs:performance.now(), objects:0, meshes:0, targets:{composer:[post.composer.readBuffer.width,post.composer.readBuffer.height],bloom:[post.bloom.resolution.x,post.bloom.resolution.y]}, views:[] };
    scene.traverse(o => { info.objects++; if(o.isMesh)info.meshes++; });
    for (const [name,eye,look] of [
      ['quad',[0,8,168],[0,16,0]],
      ['aerial',[120,100,180],[0,14,0]],
      ['stadium',[330,90,850],[260,0,750]]
    ]) {
      camera.position.set(...eye); camera.lookAt(...look); camera.updateMatrixWorld();
      landmarks.updateTreeLOD(camera.position); sky.update(0.016,s.player.pos,1);
      r.info.autoReset = false;
      for(let i=0;i<3;i++){post.render(sky.night);gl.finish();}
      const times=[],calls=[],triangles=[];
      for(let i=0;i<15;i++) {
        r.info.reset(); const t=performance.now(); post.render(sky.night);gl.finish();
        times.push(performance.now()-t);calls.push(r.info.render.calls);triangles.push(r.info.render.triangles);
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      times.sort((a,b)=>a-b);
      info.views.push({name,medianMs:times[7],p95Ms:times[14],drawCalls:calls[7],triangles:triangles[7]});
    }
    info.batching = landmarks.batchStats;
    return info;
  })()`);
  result.errors = errors;
  writeFileSync(out + '.json', JSON.stringify(result, null, 2));
  const shot = await call('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out + '.png', Buffer.from(shot.data, 'base64'));
  await call('Page.removeScriptToEvaluateOnNewDocument', { identifier: init.identifier });
  console.log(JSON.stringify(result, null, 2));
} finally { ws.close(); }
