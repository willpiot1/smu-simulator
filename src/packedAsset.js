import { restoreMesh } from './packedLayout.js';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

// Decode each pack as bytes arrive so loading the second mesh doesn't
// have to wait for JavaScript to inflate the first. Preserve the same
// byte layout on older WebKit and on the standalone data URL.
async function decompress(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Unable to load game data (' + response.status + ')');
  if (response.body && typeof DecompressionStream !== 'undefined') {
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const raw = gunzipSync(new Uint8Array(await response.arrayBuffer()));
  return raw.byteOffset ? raw.slice().buffer : raw.buffer;
}

export async function loadPack(url) {
  const buffer = await decompress(url);
  return import.meta.env.PROD ? restoreMesh(buffer) : buffer;
}

export async function loadSurvey(url) {
  if (import.meta.env.DEV) return (await fetch(url)).json();
  return JSON.parse(new TextDecoder().decode(await decompress(url)));
}
