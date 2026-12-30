#!/usr/bin/env node
// SMU Simulator Free Roam verification. See docs/VERIFY.md.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { joinUrl } from './verify-url.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'verify.budget.json'), 'utf8'));
const DIST = path.resolve(ROOT, budget.outputDir);
const OUT = path.join(ROOT, '.verify-out');
const started = performance.now();
const secs = t => +(t / 1000).toFixed(2);
const U = 'unavailable';

function parseArgs(argv) {
  const o = { noVisual: false, backend: budget.capture.backend, view: budget.capture.view, baseline: null, hardware: false, desktopQuality:null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => { if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(a + ' needs a value'); return argv[++i]; };
    if (a === '--no-visual') o.noVisual = true;
    else if (a === '--baseline') o.baseline = path.resolve(value());
    else if (a === '--hardware') o.hardware = true;
    else if (a === '--desktop-quality') {
      o.desktopQuality=value();
      if(!['high','mobile'].includes(o.desktopQuality))throw new Error('Invalid desktop quality');
    }
    else if (a === '--help') {
      console.log('node scripts/verify.mjs [--no-visual] [--desktop-quality high|mobile] [--baseline report.json] [--hardware]');
      process.exit(0);
    } else throw new Error('Unknown argument: ' + a);
  }
  return o;
}

const MIME = {
  '.html':'text/html; charset=utf-8', '.htm':'text/html; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json', '.png':'image/png',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml',
  '.wasm':'application/wasm', '.glb':'model/gltf-binary', '.gltf':'model/gltf+json',
  '.ktx2':'image/ktx2', '.ico':'image/x-icon', '.woff':'font/woff', '.woff2':'font/woff2',
  '.mp3':'audio/mpeg', '.mp4':'video/mp4', '.hdr':'application/octet-stream'
};

function inside(root, file) {
  const rel = path.relative(root, file);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}

async function serve() {
  const realRoot = fs.realpathSync(DIST);
  const server = http.createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
      const raw = String(req.url || '/').split(/[?#]/, 1)[0];
      const decoded = decodeURIComponent(raw).replace(/\/{2,}/g, '/');
      let file = path.resolve(realRoot, '.' + (decoded.startsWith('/') ? decoded : '/' + decoded));
      if (!inside(realRoot, file)) { res.writeHead(403).end(); return; }
      if (!fs.existsSync(file)) { res.writeHead(404).end('not found'); return; }
      if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) { res.writeHead(404).end('not found'); return; }
      if (!inside(realRoot, fs.realpathSync(file))) { res.writeHead(403).end(); return; }
      const data = fs.readFileSync(file);
      res.writeHead(200, {
        'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'content-length': data.length,
        'cache-control': 'no-store'
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch (e) {
      res.writeHead(e instanceof URIError ? 400 : 500).end('request error');
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return {
    url: 'http://127.0.0.1:' + server.address().port + '/',
    close: () => new Promise(resolve => { server.closeAllConnections?.(); server.close(() => resolve()); })
  };
}

const children = new Set();
function run(command, args, { timeoutMs = 120000, cwd = ROOT, logFile } = {}) {
  return new Promise(resolve => {
    let out = '', err = '', timedOut = false, finished = false;
    let child;
    const done = (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (child) children.delete(child);
      if (logFile) fs.writeFileSync(logFile, out + (err ? '\n--- stderr ---\n' + err : ''));
      resolve({ code, out, err, timedOut });
    };
    try {
      child = spawn(command, args, { cwd, detached: process.platform !== 'win32', stdio: ['ignore','pipe','pipe'] });
    } catch (e) {
      // The timer is initialized synchronously below only if spawn does not throw.
      resolve({ code: 1, out: '', err: String(e), timedOut: false });
      return;
    }
    children.add(child);
    const timer = setTimeout(() => { timedOut = true; stopChild(child); }, timeoutMs);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => { err += String(e); done(1); });
    child.on('close', code => done(timedOut ? 124 : (code ?? 1)));
  });
}
function stopChild(child) {
  try {
    if (process.platform !== 'win32') process.kill(-child.pid, 'SIGTERM');
    else child.kill('SIGTERM');
  } catch {}
  setTimeout(() => {
    try {
      if (child.exitCode === null && !child.signalCode && process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL');
    } catch {}
  }, 1500).unref();
}

function walk(dir) {
  const result = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isSymbolicLink()) throw new Error('Unexpected symlink in build output: ' + path.relative(ROOT, full));
    if (ent.isDirectory()) result.push(...walk(full));
    else if (ent.isFile()) result.push(full);
  }
  return result;
}

function git(...args) {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : U;
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + ' timed out after ' + ms + ' ms')), ms); })
  ]).finally(() => clearTimeout(timer));
}

function percentile(values, p) {
  if (!values.length) return U;
  const a = [...values].sort((x,y) => x-y);
  return +a[Math.min(a.length-1, Math.ceil(p*a.length)-1)].toFixed(2);
}
const maxOf = values => values.length ? Math.max(...values) : U;
const num = v => typeof v === 'number' && Number.isFinite(v);

// Record shader compilation even after the initial scene is ready.
function installProbes(sampleMs) {
  const p = window.__verifyProbe = { canvasMs: null, shaders: 0, shaderEvents:[], longTasks: [] };
  const count = (proto, name) => {
    if (!proto || typeof proto[name] !== 'function') return;
    const original = proto[name];
    proto[name] = function(...args) { p.shaders++;
          if(p.shaderEvents.length<2000)p.shaderEvents.push({at:performance.now(),name});
          return original.apply(this, args); };
  };
  count(globalThis.WebGL2RenderingContext?.prototype, 'compileShader');
  count(globalThis.WebGL2RenderingContext?.prototype, 'linkProgram');
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) p.longTasks.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: 'longtask', buffered: true });
  } catch {}
  p.frames = [];
  p.gpuErrors = [];
  document.addEventListener('webglcontextlost', () => p.gpuErrors.push('WebGL context lost'), true);
  // Respond to real input in the page, avoiding extra automation round trips
  // between frames on slow software GPUs.
  const startSample = () => {
    if (!p.sceneReadyMs || p.sampleStart) return;
    p.sampleStart = {at:performance.now(),heap:performance.memory?.usedJSHeapSize};
    p.sampling = true;
  };
  addEventListener('keydown',e=>{if(e.code==='KeyW')startSample();});
  addEventListener('pointermove',e=>{if(e.target.id==='stickZone' && e.pointerType==='touch')startSample();});

  function checkReady() {
    if(p.sceneReadyMs || !p.canvasMs || document.querySelector('#boot') || !document.querySelector('#hud')?.offsetWidth)return;
    p.sceneReadyMs=performance.now();
    const box=document.querySelector('#stickZone')?.getBoundingClientRect();
    window.__campusReady({mobile:p.mobile,canvasMs:p.canvasMs,sceneReadyMs:p.sceneReadyMs,
      quality:p.quality,renderer:p.webgl,position:p.position,stick:box?.toJSON()});
  }
  addEventListener('DOMContentLoaded',()=>{
    const boot=document.querySelector('#boot');
    if(!boot)return;
    const observer=new MutationObserver(()=>{
      // The fading cover releases pointer events when the title is ready.
      if(!matchMedia('(pointer: coarse)').matches && boot.classList.contains('fade')){
        const resume=document.querySelector('#btnQuick');
        if(resume?.offsetWidth)resume.click();
      }
      if(!boot.isConnected){observer.disconnect();checkReady();}
    });
    observer.observe(boot,{attributes:true,attributeFilter:['class']});
    observer.observe(boot.parentNode,{childList:true});
  });
  window.__smuVerifyFrame = (renderer, player, mobile, started) => {
    const now = performance.now();
    const { calls, triangles } = renderer.info.render;
    if (!calls) return;
    if (p.canvasMs === null) {
      p.canvasMs = now;
      p.readyShaders = p.shaders;
      p.firstFrameDrawCalls = calls;
      p.mobile = mobile;
      const low = document.querySelector('#setQuality')?.value === 'low';
      p.quality = mobile || (low && !renderer.shadowMap.enabled) ? 'mobile' : document.querySelector('#setQuality')?.value;
      const gl = renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      p.webgl = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      p.memory = () => ({
        ...renderer.info.memory,
        ...gl.getExtension('GMAN_webgl_memory')?.getMemoryInfo().memory,
        programs: renderer.info.programs?.length
      });
    }
    p.position = [player.x, player.z];
    p.pixelRatio = renderer.getPixelRatio();
    p.canvas = [renderer.domElement.width, renderer.domElement.height];
    checkReady();
    if (p.sampling) {
      p.frames.push({ at: now, cpuMs: now - started, drawCalls: calls, triangles });
      if(p.frames.length>=4 && now-p.frames[0].at>=sampleMs){
          p.sampling=false;
          const visible=selector=>!!document.querySelector(selector)?.checkVisibility({opacityProperty:true,visibilityProperty:true});
          window.__motionDone({sampleStart:p.sampleStart,
            probe:{...p,memory:p.memory(),devicePixelRatio,jsHeapBytes:performance.memory?.usedJSHeapSize},
            ui:{
              overlay:visible('#hud')&&visible('#game'),
              loadingHidden:!visible('#boot') && !visible('#titleMenu'),
              stick:visible('#stickZone') && visible('#stick.on'),
              keyboardHints:[...document.querySelectorAll('#hud kbd')].some(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})),
              viewport:[innerWidth,innerHeight],
              overflow:document.documentElement.scrollWidth>innerWidth
            }
          });
      }
    }
  };
}

function extractJson(text) {
  if (text && typeof text === 'object') return text;
  const s = String(text || '').trim();
  try { return JSON.parse(s); } catch {}
  const fenced = s.match(/\x60\x60\x60(?:json)?\s*([\s\S]*?)\x60\x60\x60/);
  if (fenced) { try { return JSON.parse(fenced[1]); } catch {} }
  for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i+1)) {
    let depth = 0, quoted = false, escaped = false;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (quoted) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === '"') quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        try { return JSON.parse(s.slice(i, j+1)); } catch { break; }
      }
    }
  }
  return null;
}

async function main() {
  if (process.platform === 'linux' && os.getPriority() < 15) os.setPriority(15);
  const opts = parseArgs(process.argv.slice(2));
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  const report = {
    date: new Date().toISOString(), commit: git('rev-parse','HEAD'), branch: git('branch','--show-current'),
    status: 'running', eligibleToLand: false, view: opts.view,
    requestedBackend: opts.backend, timingsSeconds: {}, checks: {}, failures: [], incomplete: [], views: {}
  };
  const fail = (check, message) => { report.failures.push({ check, message }); console.log('FAIL [' + check + '] ' + message); };
  const stage = async (name, fn) => {
    const t = performance.now();
    try { await fn(); }
    catch (e) { fail(name, e?.stack || String(e)); }
    report.timingsSeconds[name] = secs(performance.now()-t);
    console.log(name + ': ' + report.timingsSeconds[name] + 's');
  };

  let browser, server;
  const cleanup = async () => {
    const b = browser, s = server;
    browser = null; server = null;
    if (b) await withTimeout(b.close(), 10000, 'browser close').catch(()=>{});
    if (s) await s.close().catch(()=>{});
  };
  for (const sig of ['SIGINT','SIGTERM']) process.once(sig, async () => {
    for (const c of children) stopChild(c);
    await cleanup();
    process.exit(130);
  });

  const baselinePath = opts.baseline || path.join(ROOT, 'verify.baseline.json');
  let baseline = null;
  if (fs.existsSync(baselinePath)) {
    try { baseline = JSON.parse(fs.readFileSync(baselinePath,'utf8')); }
    catch(e) { fail('baseline', 'Cannot read baseline: ' + e.message); }
  } else if (opts.baseline) fail('baseline', 'Baseline file does not exist: ' + baselinePath);

  await stage('syntax', async () => {
    const sources = ['src','tools','scripts','tests'].flatMap(dir => walk(path.join(ROOT,dir)))
      .filter(f => /\.m?js$/.test(f)).concat('vite.config.js');
    for (const source of sources) {
      const check = await run(process.execPath, ['--check', source]);
      if (check.code !== 0) fail('syntax', source + ': ' + check.err);
    }
    report.checks.syntax = { files:sources.length, command:'node --check', status:report.failures.some(f=>f.check==='syntax')?'failed':'passed' };
  });
  let built = false;
  await stage('build', async () => {
    const res = await run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run','build'], { timeoutMs: 120000, logFile: path.join(OUT,'build.log') });
    built = res.code === 0;
    report.checks.build = built ? 'passed' : 'failed';
    report.checks.typecheck = 'not applicable: JavaScript project';
    if (!built) throw new Error('npm run build failed (' + res.code + '):\n' + (res.out+res.err).slice(-3000));
  });

  let files = new Map();
  if (built) await stage('size', async () => {
    if (!fs.existsSync(path.join(DIST,budget.mainPage))) throw new Error('Build did not produce ' + budget.mainPage);
    files = new Map(walk(DIST).map(f=>[path.relative(DIST,f).split(path.sep).join('/'),fs.statSync(f).size]));
    const totalBytes=[...files.values()].reduce((a,b)=>a+b,0);
    const html=[]; const hashes=new Map(); const duplicates=[];
    for (const [name,bytes] of files) {
      if(!/\.html?$/i.test(name))continue;
      html.push({name,bytes});
      if(bytes>budget.size.maxHtmlBytes)fail('size',name+' is '+bytes+' bytes; HTML limit is '+budget.size.maxHtmlBytes);
      const content=fs.readFileSync(path.join(DIST,name));
      const hash=createHash('sha256').update(content).digest('hex');
      if(hashes.has(hash))duplicates.push(name+' duplicates '+hashes.get(hash));
      else hashes.set(hash,name);
      if(name!==budget.mainPage) {
        const text=content.toString('utf8');
        if(/<script\b/i.test(text)&&/canvas|type=["']module["']/i.test(text)&&!hashesEqualEarlier(hashes,name,hash))
          duplicates.push(name+' is an additional game page; share '+budget.mainPage+' through query-based viewpoints');
      }
    }
    if(!budget.size.allowDuplicatePages)for(const d of duplicates)fail('size',d);
    if(totalBytes>budget.size.maxTotalBytes)fail('size','Total build is '+totalBytes+' bytes; limit is '+budget.size.maxTotalBytes);

    // Static entry assets plus every statically imported chunk and CSS asset.
    const initial=new Set();
    const add=(from,ref)=>{
      if(!ref||/^(data:|blob:|https?:|\/\/|#)/i.test(ref))return;
      const clean=ref.split(/[?#]/)[0];
      const resolved=clean.startsWith('/')?path.posix.normalize(clean.slice(1)):path.posix.normalize(path.posix.join(path.posix.dirname(from),clean));
      if(files.has(resolved))visit(resolved);
    };
    const visit=name=>{
      if(initial.has(name))return;
      initial.add(name);
      if(!/\.(html?|[cm]?js|css)$/i.test(name))return;
      const text=fs.readFileSync(path.join(DIST,name),'utf8');
      if(/\.html?$/i.test(name)){
        for(const tag of text.matchAll(/<(script|link)\b[^>]*>/gi)){
          const t=tag[0];
          if(tag[1].toLowerCase()==='link'&&!/rel=["'](?:stylesheet|modulepreload|preload)["']/i.test(t))continue;
          const m=t.match(/\b(?:src|href)=["']([^"']+)["']/i);
          if(m)add(name,m[1]);
        }
      }else if(/\.css$/i.test(name)){
        for(const m of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g))add(name,m[1]);
        for(const m of text.matchAll(/@import\s+["']([^"']+)["']/g))add(name,m[1]);
      }else{
        for(const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*)["'](\.{1,2}\/[^"']+|\/[^"']+)["']/g))add(name,m[1]);
      }
    };
    visit(budget.mainPage);
    const initialStaticBytes=[...initial].reduce((a,n)=>a+files.get(n),0);
    if(initialStaticBytes>budget.size.maxInitialDownloadBytes)fail('size','Initial download is '+initialStaticBytes+' bytes; limit is '+budget.size.maxInitialDownloadBytes);
    report.checks.size={
      measurement:'uncompressed bytes',
      totalBytes, gzipTotalBytes:[...files.keys()].reduce((a,n)=>a+gzipSync(fs.readFileSync(path.join(DIST,n))).length,0),
      initialStaticBytes, initialFiles:[...initial], html, duplicates,
      files:Object.fromEntries(files), limits:budget.size
    };
    console.log('Build size: '+(totalBytes/1e6).toFixed(3)+' MB total; '+(initialStaticBytes/1e6).toFixed(3)+' MB initial static assets');
  });

  const analysis = { page:null, context:null };
  async function transformImage(buffer, savePath, maxWidth) {
    if(!analysis.page){
      analysis.context=await browser.newContext();
      analysis.page=await analysis.context.newPage();
    }
    const result=await analysis.page.evaluate(async ({data,maxWidth})=>{
      const img=new Image(); img.src='data:image/png;base64,'+data; await img.decode();
      const c=document.createElement('canvas'); c.width=160;c.height=100;
      const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,160,100);
      const px=x.getImageData(0,0,160,100).data;
      let sum=0,sq=0,cs=0,cq=0,cn=0;const colors=new Set(),cc=new Set();
      for(let i=0;i<px.length;i+=4){
        const l=.2126*px[i]+.7152*px[i+1]+.0722*px[i+2];
        sum+=l;sq+=l*l;colors.add((px[i]>>3)+','+(px[i+1]>>3)+','+(px[i+2]>>3));
        const ix=(i/4)%160,iy=Math.floor(i/4/160);
        if(ix>=24&&ix<136&&iy>=15&&iy<85){cs+=l;cq+=l*l;cn++;cc.add((px[i]>>3)+','+(px[i+1]>>3)+','+(px[i+2]>>3));}
      }
      const n=px.length/4,mean=sum/n,stddev=Math.sqrt(Math.max(0,sq/n-mean*mean));
      let jpeg=null;
      if(maxWidth){
        const scale=Math.min(1,maxWidth/Math.max(img.naturalWidth,img.naturalHeight));
        const o=document.createElement('canvas');o.width=Math.round(img.naturalWidth*scale);o.height=Math.round(img.naturalHeight*scale);
        o.getContext('2d').drawImage(img,0,0,o.width,o.height);
        jpeg=o.toDataURL('image/jpeg',.84).split(',')[1];
      }
      return {centerStddev:+Math.sqrt(Math.max(0,cq/cn-(cs/cn)**2)).toFixed(2),centerColors:cc.size,width:img.naturalWidth,height:img.naturalHeight,mean:+mean.toFixed(2),stddev:+stddev.toFixed(2),colors:colors.size,jpeg};
    },{data:buffer.toString('base64'),maxWidth});
    if(savePath&&result.jpeg)fs.writeFileSync(savePath,Buffer.from(result.jpeg,'base64'));
    delete result.jpeg;
    result.blank=result.stddev<6||result.colors<30;
    return result;
  }

  const softwareExpected=process.platform==='linux'&&!opts.hardware;
  report.backendSelection = { selected: 'webgl' };
  const memoryProbe = fs.readFileSync(fileURLToPath(import.meta.resolve('webgl-memory')), 'utf8');

  if(built&&files.size)await stage('browser',async()=>{
    server=await serve();
    const candidates=[process.env.CHROMIUM_PATH,process.env.CHROME_PATH,'/usr/bin/google-chrome','/usr/bin/google-chrome-stable',
      '/usr/bin/chromium','/usr/bin/chromium-browser','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
    try{candidates.push(chromium.executablePath());}catch{}
    const executablePath=candidates.find(p=>p&&fs.existsSync(p));
    if(!executablePath)throw new Error('Chrome/Chromium not found. Set CHROMIUM_PATH or CHROME_PATH.');
    const args=['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required'];
    if(softwareExpected)args.push('--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist');
    if(process.platform==='linux'&&typeof process.getuid==='function'&&process.getuid()===0)args.push('--no-sandbox');
    browser=await chromium.launch({executablePath,headless:true,args});
    report.browser={executablePath,version:browser.version(),args};

    for(const name of ['desktop','mobile']){
      const mobile=name==='mobile';
      const quality=mobile?budget.capture.mobileQuality:(opts.desktopQuality||((softwareExpected&&budget.capture.softwareDesktopQuality)||budget.capture.desktopQuality));
      const limits=budget.smoothness[name];
      const v=report.views[name]={
        viewport:mobile?[390,844]:[1440,900],
        consoleErrors:[],pageErrors:[],crashes:[],httpErrors:[],failedRequests:[],warnings:[],gpuErrors:[]
      };
      const viewStart=performance.now();
      let context,closing=false;
      const requested=new Set(),external=new Map();
      let initialFrozen=false;
      try{
        context=await browser.newContext({
          viewport:{width:v.viewport[0],height:v.viewport[1]},
          deviceScaleFactor:mobile?budget.capture.mobileDeviceScaleFactor:1,
          isMobile:mobile,hasTouch:mobile,serviceWorkers:'allow',
          ...(mobile?{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'}:{})
        });
        const page=await context.newPage();
        page.setDefaultTimeout(budget.capture.readyTimeoutMs);
        page.on('console',m=>{
          if(closing)return;
          const text=m.text().slice(0,2000);
          if(m.type()==='error'||/WebGL.*(?:context lost|INVALID_|OUT_OF_MEMORY)/i.test(text))v.consoleErrors.push(text);
          else if(m.type()==='warning'&&v.warnings.length<30)v.warnings.push(text);
        });
        page.on('pageerror',e=>{console.error(name,e);v.pageErrors.push(String(e.stack||e));});
        page.on('crash',()=>v.crashes.push('Page crashed'));
        page.on('request',r=>{
          if(initialFrozen)return;
          const u=new URL(r.url());
          if(u.origin===new URL(server.url).origin){
            let p=decodeURIComponent(u.pathname).replace(/^\/+/,'');
            if(!p||p.endsWith('/'))p+='index.html';
            requested.add(p);
          }
        });
        page.on('response',r=>{
          if(r.status()>=400)v.httpErrors.push('HTTP '+r.status()+' '+r.url());
          if(!initialFrozen){
            const u=new URL(r.url());
            if(/^https?:$/.test(u.protocol)&&u.origin!==new URL(server.url).origin)
              external.set(r.url(),r.body().then(b=>b.length).catch(e=>{
                fail('size',name+' cannot measure '+r.url()+': '+e.message);
                return 0;
              }));
          }
        });
        page.on('requestfailed',r=>{if(!closing)v.failedRequests.push((r.failure()?.errorText||'failed')+' '+r.url());});
        let onReady,onMotion;
        const ready=new Promise(resolve=>{onReady=resolve;});
        const motion=new Promise(resolve=>{onMotion=resolve;});
        await page.exposeFunction('__campusReady',onReady);
        await page.exposeFunction('__motionDone',onMotion);
        await page.addInitScript({content: memoryProbe + '\n(' + installProbes.toString() + ')('+budget.capture.sampleMs+');'});
        // Use a returning student's saved outfit and normal Free Roam controls.
        await page.addInitScript(quality=>{
          localStorage.setItem('smusim.look',JSON.stringify({suit:'student',shirt:'#c8102e',pants:'#2b3a5c',
            skin:'#c68b62',hair:'#1e1712',hairStyle:'short',hat:'none',backpack:true}));
          localStorage.setItem('smusim.settings',JSON.stringify({time:'morning',wx:'clear',quality:quality==='mobile'?'low':'high',shadows:quality==='high'}));
        },quality);
        v.url=joinUrl(server.url,'/#'+opts.view);
        const cdp=await context.newCDPSession(page);
        const t0=performance.now();
        await page.goto(v.url,{waitUntil:'commit',timeout:budget.capture.readyTimeoutMs});
        if(mobile)await page.locator('#bootRoam').tap();
        // A missed deadline still fails the run. Retain late frames for diagnosis
        // and grading on slow software GPUs, bounded by a second timeout.
        const deadline=setTimeout(()=>fail(name,'Free Roam timed out after '+budget.capture.readyTimeoutMs+' ms'),budget.capture.readyTimeoutMs);
        const initial=await withTimeout(ready,2*budget.capture.readyTimeoutMs,'Free Roam diagnostics')
          .finally(()=>clearTimeout(deadline));
        initialFrozen=true;
        v.canvasReadyMs=Math.round(initial.canvasMs);
        v.sceneReadyMs=Math.round(initial.sceneReadyMs);
        v.readyWallMs=Math.round(performance.now()-t0);
        v.captureMode='realtime animation loop';
        v.backend='WebGL 2';
        v.quality=initial.quality;
        v.phonePath=initial.mobile;
        if(v.phonePath!==mobile)fail(name,'Unexpected coarse-pointer rendering path');
        console.log(name+' ready at '+v.sceneReadyMs+' ms, position '+initial.position);
        v.renderer=initial.renderer;
        const software=/swiftshader|llvmpipe|softpipe|software/i.test(v.renderer);
        v.softwareRendering=software;
        if(opts.hardware && software)fail(name,'Hardware requested but renderer is '+v.renderer);
        if(v.quality!==quality)fail(name,'Requested quality '+quality+' but received '+v.quality);

        // Screenshot the opening camera before the short motion sample.
        const screenshot=path.join(OUT,name+'.png');
        // Playwright uses the emulation session that owns the device metrics.
        // A clipped screenshot via a second CDP session can reset the phone DPR.
        if(mobile)await page.screenshot({path:screenshot,timeout:120000});
        else {
          const shot=await withTimeout(cdp.send('Page.captureScreenshot',{format:'png'}),120000,'desktop screenshot');
          fs.writeFileSync(screenshot,Buffer.from(shot.data,'base64'));
        }
        v.screenshot=path.relative(ROOT,screenshot);

        // Drive the normal controls, including pointer capture on the phone stick.
        let touch;
        if(mobile){
          const box=initial.stick;
          if(!box)throw Error('Missing mobile stick');
          touch=cdp;
          const x=box.x+box.width/2,y=box.y+box.height/2;
          await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
          await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-30}]});
        }else await page.keyboard.down('w');
        const {sampleStart,...end}=await withTimeout(motion,90000,'motion sample');
        if(mobile)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        else await page.keyboard.up('w');
        const t=end.probe;
        v.motion={from:initial.position,to:t.position};
        if(Math.hypot(...t.position.map((x,i)=>x-initial.position[i]))<0.01)fail(name,'Student did not move');
        const samples=t.frames;
        const intervals=samples.slice(1).map((s,i)=>s.at-samples[i].at);
        const draw=samples.map(s=>s.drawCalls).filter(num);
        const tris=samples.map(s=>s.triangles).filter(num);
        const mem=t.memory;
        const longTasks=end.probe.longTasks.filter(e=>e.start>=sampleStart.at);
        const avg=intervals.length?intervals.reduce((a,b)=>a+b,0)/intervals.length:null;
        v.performance={
          canvasReadyMs:v.canvasReadyMs,sceneReadyMs:v.sceneReadyMs,
          frames:samples.length,
          fps:avg?+(1000/avg).toFixed(2):U,
          frameMs:{mean:avg?+avg.toFixed(2):U,p50:percentile(intervals,.5),p95:percentile(intervals,.95),max:maxOf(intervals)},
          renderCpuMs:{p50:percentile(samples.map(s=>s.cpuMs),.5),p95:percentile(samples.map(s=>s.cpuMs),.95),max:maxOf(samples.map(s=>s.cpuMs))},
          jankFrames:intervals.filter(x=>x>limits.jankFrameMs).length,
          jankFraction:intervals.length?+(intervals.filter(x=>x>limits.jankFrameMs).length/intervals.length).toFixed(3):U,
          longTasks:longTasks.length,
          drawCalls:maxOf(draw),triangles:maxOf(tris),
          firstFrameDrawCalls:t.firstFrameDrawCalls,
          newShaderOperations:t.shaders-t.readyShaders,
          newShaderOperationTypes:end.probe.shaderEvents.filter(e=>e.at>=t.canvasMs).map(e=>e.name),
          rendererMemoryBytes:num(mem.total)?mem.total:U,
          textureMemoryBytes:num(mem.texture)?mem.texture:U,
          programs:mem.programs??U,
          geometries:num(mem.geometries)?mem.geometries:U,
          textures:num(mem.textures)?mem.textures:U,
          jsHeapBytes:t.jsHeapBytes??U,
          jsHeapDeltaBytes:num(sampleStart.heap)&&num(t.jsHeapBytes)?t.jsHeapBytes-sampleStart.heap:U,
          gpuMemoryBytes:U,
          canvas:t.canvas,pixelRatio:t.pixelRatio,devicePixelRatio:t.devicePixelRatio
        };
        v.gpuErrors=t.gpuErrors||[];
        v.ui=end.ui;
        const p=v.performance;

        const limit=(label,value,maximum)=>{
          if(!num(value))fail('performance',name+' '+label+' is unavailable');
          else if(value>maximum)fail('performance',name+' '+label+' '+value+' exceeds '+maximum);
        };
        limit('scene-ready ms',p.sceneReadyMs,limits.maxSceneReadyMs);
        limit('draw calls',p.drawCalls,limits.maxDrawCalls);
        limit('triangles',p.triangles,limits.maxTriangles);
        limit('renderer memory bytes',p.rendererMemoryBytes,limits.maxRendererMemoryBytes);
        if(num(p.jsHeapBytes))limit('JavaScript heap bytes',p.jsHeapBytes,limits.maxJsHeapBytes);
        limit('pixel ratio',p.pixelRatio,limits.maxPixelRatio);
        limit('canvas pixels',Array.isArray(p.canvas)?p.canvas[0]*p.canvas[1]:U,limits.maxCanvasPixels);
        limit('new shader operations after readiness',p.newShaderOperations,limits.maxNewShaderPrograms);
        if(!p.frames||!num(p.drawCalls)||p.drawCalls<=0)fail(name,'No rendered frames were sampled');
        if(!software){
          limit('p95 frame ms',p.frameMs.p95,limits.maxFrameMs);
          if(!num(p.fps)||p.fps<limits.minFps)fail('performance',name+' frame rate '+p.fps+' is below '+limits.minFps+' FPS');
          if(!num(p.jankFraction)||p.jankFraction>budget.smoothness.hardwareMaxJankFraction)
            fail('performance',name+' jank fraction '+p.jankFraction+' exceeds '+budget.smoothness.hardwareMaxJankFraction);
        }else{
          v.hardwareNote='Software rendering: real-device FPS is not assessed here. Lander requires iPhone Safari and desktop hardware checks.';
        }

        const before=baseline?.view===opts.view?baseline.views?.[name]:null;
        if(before?.performance){
          const comparable=before.backend===v.backend&&before.quality===v.quality;
          v.regression={comparable,failures:[]};
          if(comparable){
            for(const key of ['drawCalls','triangles','rendererMemoryBytes','textureMemoryBytes','jsHeapBytes','sceneReadyMs']){
              const old=before.performance[key],now=p[key];
              if(!num(old))continue;
              if(!num(now)){fail('regression',name+' '+key+' was available in baseline but is now unavailable');continue;}
              const timing=key==='sceneReadyMs';
              const allowed=timing?old*(1+(software?1:.5))+(software?5000:1000):old*(1+budget.smoothness.regressionFraction)+(key.includes('Bytes')?5e6:0);
              if(now>allowed){const msg=name+' '+key+' regressed from '+old+' to '+now+' (allowed '+Math.round(allowed)+')';v.regression.failures.push(msg);fail('regression',msg);}
            }
            const oldFrame=before.performance.frameMs?.p95,nowFrame=p.frameMs.p95;
            if(before.softwareRendering===software&&num(oldFrame)&&num(nowFrame)){
              const allowed=software?oldFrame*(1+budget.smoothness.softwareTimingRegressionFraction)+budget.smoothness.softwareTimingSlackMs:
                oldFrame*(1+budget.smoothness.regressionFraction)+4;
              if(nowFrame>allowed)fail('regression',name+' p95 frame time regressed from '+oldFrame+' to '+nowFrame+' ms');
            }
          }else{
            v.regression.note='Different backend or quality tier; deterministic defaults still enforced. Lander must compare matching backends.';
          }
        }

        if(v.ui.viewport.some((d,i)=>d!==v.viewport[i]))fail(name,'Unexpected CSS viewport '+v.ui.viewport);
        if(!v.ui.loadingHidden||!v.ui.overlay)fail(name,'Game interface is not ready');
        if(mobile){
          if(p.devicePixelRatio!==budget.capture.mobileDeviceScaleFactor)fail(name,'Unexpected device DPR '+p.devicePixelRatio);
          if(v.ui.viewport[1]<=v.ui.viewport[0])fail(name,'Mobile view is not portrait');
          if(!v.ui.stick)fail(name,'Mobile touch stick is not visible');
          if(v.ui.keyboardHints)fail(name,'Mobile view shows desktop keyboard hints');
          if(v.ui.overflow)fail(name,'Mobile page overflows horizontally');
        }


      }catch(e){
        fail(name,String(e?.message||e));
      }finally{
        // Reading remote response bodies can lag behind a software-rendered
        // frame. Freeze the request set at readiness and collect before close.
        if(initialFrozen){
          const localBytes=[...requested].reduce((a,p)=>a+(files.get(p)||0),0);
          try{
            const bodies=await withTimeout(Promise.all(external.values()),10000,'external asset measurement');
            v.initialDownloadBytes=localBytes+bodies.reduce((sum,n)=>sum+n,0);
            if(v.initialDownloadBytes>budget.size.maxInitialDownloadBytes)
              fail('size',name+' initial download is '+v.initialDownloadBytes+' bytes; limit is '+budget.size.maxInitialDownloadBytes);
          }catch(e){fail('size',name+' '+e.message);}
        }
        closing=true;
        if(context)await context.close().catch(()=>{});
        if(v.screenshot){
          try{
            const buffer=fs.readFileSync(path.resolve(ROOT,v.screenshot));
            v.image=await transformImage(buffer,path.join(OUT,name+'.jpg'),1280);
            // The central region excludes the interface around the screen edges.
            v.sceneImage={stddev:v.image.centerStddev,colors:v.image.centerColors,
              blank:v.image.centerStddev<6||v.image.centerColors<30,region:'center 70%'};
            if(v.image.blank||v.sceneImage.blank)fail(name,'Blank screenshot or blank 3D scene');
          }catch(e){fail(name,'Screenshot analysis failed: '+e.message);}
        }
        for(const [key,label] of [['consoleErrors','console errors'],['pageErrors','page errors'],['crashes','crashes'],['httpErrors','HTTP errors'],['failedRequests','failed requests'],['gpuErrors','GPU errors']]){
          if(v[key].length)fail(name,v[key].length+' '+label+': '+v[key].slice(0,5).join(' | '));
        }
        v.seconds=secs(performance.now()-viewStart);
        fs.writeFileSync(path.join(OUT,'progress.json'),JSON.stringify(report,null,2));
        console.log(name+': '+v.seconds+'s, '+(v.backend||'no backend')+', ready '+(v.sceneReadyMs??U)+' ms');
      }
    }

    await stage('referenceImages',async()=>{

      const preferred=process.env.VERIFY_REFERENCE_DIR||budget.capture.referenceDir;
      const dir=path.resolve(ROOT,preferred);
      const refs=fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>/\.(png|jpe?g|webp)$/i.test(f)).sort():[];
      report.references=[];
      for(const f of refs){
        const full=path.join(dir,f);
        const target=path.join(OUT,'reference-'+path.parse(f).name+'.jpg');
        if(opts.noVisual)continue;
        const buf=fs.readFileSync(full);
        if(path.extname(f).toLowerCase()==='.png'){
          await transformImage(buf,target,960);
        }else{
          // Convert JPEG/WebP references through the same browser decoder.
          const mime=MIME[path.extname(f).toLowerCase()];
          if(!analysis.page){analysis.context=await browser.newContext();analysis.page=await analysis.context.newPage();}
          const png=await analysis.page.evaluate(async ({data})=>{
            const i=new Image();i.src=data;await i.decode();
            const s=Math.min(1,960/Math.max(i.naturalWidth,i.naturalHeight));
            const c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*s);c.height=Math.round(i.naturalHeight*s);
            c.getContext('2d').drawImage(i,0,0,c.width,c.height);
            return c.toDataURL('image/jpeg',.84).split(',')[1];
          },{data:'data:'+mime+';base64,'+buf.toString('base64')});
          fs.writeFileSync(target,Buffer.from(png,'base64'));
        }
        report.references.push(target);
      }
      report.referenceSource=dir;
    });
  });

  // The nested reference stage is included in browser time; separate them for reporting.
  if(report.timingsSeconds.referenceImages!==undefined){
    report.timingsSeconds.browser=+(report.timingsSeconds.browser-report.timingsSeconds.referenceImages).toFixed(2);
  }
  await stage('browserCleanup',cleanup);
  fs.writeFileSync(path.join(OUT,'progress.json'),JSON.stringify(report,null,2));

  if(opts.noVisual){
    report.checks.visual={status:'skipped',reason:'--no-visual: cloud precheck only; full Lander verification still required'};
    report.timingsSeconds.visual=0;
  }else{
    await stage('visual',async()=>{
      const incomplete=message=>{report.incomplete.push(message);report.checks.visual={status:'incomplete',reason:message};console.log('INCOMPLETE [visual] '+message);};
      const images=['desktop','mobile'].map(n=>path.join(OUT,n+'.jpg'));
      if(images.some(f=>!fs.existsSync(f)))return incomplete('Cannot grade visuals because a screenshot is missing.');
      if(report.references?.length!==4)return incomplete('Casa Colina reference images are missing.');
      const cats=budget.visual.categories;
      const properties=Object.fromEntries(Object.entries(cats).map(([k,max])=>[k,{type:'number',minimum:0,maximum:max}]));
      const schema={type:'object',properties:{
        scores:{type:'object',properties,required:Object.keys(cats),additionalProperties:false},
        characters:{type:'object',properties:{
          status:{type:'string',enum:['realistic','boxy','not-visible']},
          notes:{type:'string'}
        },required:['status','notes'],additionalProperties:false},
        summary:{type:'string'},issues:{type:'array',items:{type:'string'}}
      },required:['scores','characters','summary','issues'],additionalProperties:false};
      const schemaFile=path.join(OUT,'visual-schema.json');
      fs.writeFileSync(schemaFile,JSON.stringify(schema));
      const model=process.env.VERIFY_GEMINI_MODEL||budget.visual.model;
      if(!/^gemini-4-neon-/.test(model))return incomplete('The visual gate requires Gemini Neon.');
      const prompt=[
        'You are an independent visual art director. Open and inspect every image below. Do not edit files. Return JSON only.',
        'World: SMU Simulator, Southern Methodist University in Dallas. Free Roam faces Dallas Hall. Judge its dome, portico, red-brick Georgian architecture, human scale and Mustang campus life. The phone thumbstick appears on left-thumb contact.',
        'Current desktop 1440x900: '+images[0],
        'Current portrait phone 390x844: '+images[1],
        'Casa Colina gold-standard lighting and material references:',
        ...report.references.map(f=>'- '+f),
        'Studio Bible: https://docs.google.com/document/d/1u7cR64eaYR80Mvv3swjgCO_u1mySAnThmm7Z4UpYHvE/edit',
        'Apply these Studio Bible standards: Casa Colina-quality natural bounced light, realistic scanned PBR surfaces, believable skies and haze, soft contact shadows, film-like color. Portrait phone play, left thumbstick, minimal action controls, readable uncluttered UI, no desktop keyboard hints. Lander blocks any smoothness regression on iPhone (mobile Safari) or desktop. Require tight bundles, DPR caps, memory ceilings, draw-call and geometry discipline, zero shader stutter and zero GC spikes; do not infer real-device FPS from these software-rendered stills.',
        'Rubric (100 points):',
        '- lighting, 0-25: bounced light, sun and lamp shadows, contact shadows.',
        '- surfaces, 0-20: realistic PBR materials, roughness and microscopic detail.',
        '- atmosphere, 0-15: sky, haze, light shafts, natural exposure and film-like colors.',
        '- themeDetail, 0-25: instantly recognizable SMU campus, coherent proportions, intentional detail, and realistic human player and NPC characters.',
        '- portraitMobile, 0-15: vertical composition, touch controls, readable text, uncluttered screen.',
        'Hard character rule: inspect every human player character and NPC in both the desktop and mobile captures. They must have realistic human proportions, anatomy, clothing and silhouettes, matching Hogwarts and Wizard Park: natural head and limb proportions, believable faces, hands and posture, and tailored clothing with realistic folds, materials and equipment. Explicitly reject boxy, blocky, primitive-shaped or Roblox-like characters and deduct from themeDetail. Return characters.status "boxy" if any visible human character fails this standard, "realistic" if all visible human characters meet it, or "not-visible" only if no human characters appear in either image. Explain the assessment in characters.notes.',
        'Penalize flat plastic surfaces, floating objects, repeated textures, mismatched scale, washed-out light, generic architecture and cluttered UI. Be honest and concise. Give at most five specific issues.'
      ].join('\n');
      fs.writeFileSync(path.join(OUT,'visual-prompt.txt'),prompt);
      const timeout=budget.visual.timeoutSeconds;
      const res=await run(process.env.AGY_PATH||'agy',[
        '--no-server','-p',prompt,'--model',model,'--output-format','json','--json-schema',schemaFile,
        '--print-timeout',timeout+'s','--disable-slash-commands','--add-dir',OUT
      ],{cwd:OUT,timeoutMs:timeout*1000,logFile:path.join(OUT,'visual-raw.txt')});
      if(res.code!==0)return incomplete('Gemini Neon failed or timed out ('+res.code+'): '+(res.err||res.out).slice(-1500));
      let envelope=extractJson(res.out);
      let grade=envelope;
      if(envelope&&!envelope.scores){
        grade=extractJson(envelope.structured_output??envelope.structuredOutput??envelope.response??envelope.result);
      }
      if(!grade?.scores)return incomplete('Gemini Neon did not return a valid score. See .verify-out/visual-raw.txt.');
      const characters=grade.characters;
      if(!characters||!['realistic','boxy','not-visible'].includes(characters.status)||typeof characters.notes!=='string')
        return incomplete('Gemini Neon did not return a valid character realism assessment. See .verify-out/visual-raw.txt.');
      let total=0;
      for(const [key,max] of Object.entries(cats)){
        const score=grade.scores[key];
        if(!num(score)||score<0||score>max)return incomplete('Invalid visual score for '+key+': '+score);
        total+=score;
        if(score<max*budget.visual.minCategoryFraction)fail('visual',key+' scored '+score+'/'+max+', below '+budget.visual.minCategoryFraction*100+'%');
      }
      report.checks.visual={status:'graded',model,total,scores:grade.scores,summary:grade.summary,issues:grade.issues||[],characters:{status:characters.status,notes:characters.notes}};
      console.log('Visual score: '+total+'/100');
      console.log('Character realism: '+characters.status+' - '+characters.notes);
      if(characters.status==='boxy')fail('visual','Boxy or Roblox-like human characters rejected: '+characters.notes);
      if(characters.status==='not-visible'){
        report.incomplete.push('Human characters were not visible, so character realism could not be verified.');
        console.log('INCOMPLETE [visual] Human characters were not visible.');
      }
      if(total<budget.visual.minScore)fail('visual','Visual score '+total+'/100 is below '+budget.visual.minScore);
      const prior = baseline?.visual ?? baseline?.checks?.visual;
      if(baseline?.view===opts.view && num(prior?.total) && total<prior.total-budget.visual.maxDrop)
        fail('visual','Visual score dropped from '+prior.total+' to '+total);
    });
  }

  report.timingsSeconds.total=secs(performance.now()-started);
  if(report.timingsSeconds.total>budget.maxRuntimeSeconds)
    report.incomplete.push('Verification took '+report.timingsSeconds.total+'s; limit is '+budget.maxRuntimeSeconds+'s.');
  report.status=report.failures.length?'failed':report.incomplete.length?'incomplete':opts.noVisual?'partial':'passed';
  report.eligibleToLand=report.status==='passed' && num((baseline?.visual ?? baseline?.checks?.visual)?.total)
    && ['desktop','mobile'].every(name=>report.views[name]?.regression?.comparable);
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
  fs.rmSync(path.join(OUT,'progress.json'),{force:true});
  console.log('VERIFY '+report.status.toUpperCase()+' in '+report.timingsSeconds.total+'s');
  console.log(JSON.stringify(report.timingsSeconds));
  console.log('Report: .verify-out/report.json');
  process.exitCode=report.status==='passed'||report.status==='partial'?0:1;
}

function hashesEqualEarlier(hashes,name,hash){
  return hashes.has(hash)&&hashes.get(hash)!==name;
}
const isMain=process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url);
if(isMain)main().catch(e=>{console.error(e);process.exitCode=1;});
