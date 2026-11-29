import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const [manifestPath] = process.argv.slice(2);
assert(manifestPath,'Pass release.json from the approved artifact');
const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
const roots={production:'https://earnkeep.app/',beta:'https://jjaren-hub.github.io/roadshop-beta/'};
const root=roots[manifest.environment];
assert(root);
assert.match(manifest.revision,/^[a-f0-9]{40}$/);
async function request(path){
  const url=new URL(path,root);
  assert(url.href.startsWith(root));
  url.searchParams.set('qa',manifest.revision);
  const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  assert(response.ok&&response.url.startsWith(root),'Unexpected response for '+path);
  return response;
}
assert.deepEqual(await (await request('release.json')).json(),manifest,'Published artifact manifest differs');
let verified=0;
for(const [path,expected] of Object.entries(manifest.sha256)){
  // Cloudflare consumes this as configuration and applies it to HTTP responses.
  if(path==='_headers')continue;
  const response=await request(path);
  const actual=createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
  assert.equal(actual,expected,'Hosted asset differs: '+path);
  verified++;
}
if(manifest.environment==='production'){
  const { headers }=await request('index.html');
  assert.equal(headers.get('x-content-type-options'),'nosniff');
  assert.equal(headers.get('x-frame-options'),'DENY');
  assert.equal(headers.get('referrer-policy'),'no-referrer');
  const csp=headers.get('content-security-policy')||'';
  assert(csp.includes("frame-ancestors 'none'")&&csp.includes('https://rkxfwkwxdxudzcbufcox.supabase.co'));
  assert.doesNotMatch(csp,/rwwaejqsgtrmpzwcrfpb|unsafe-eval|unsafe-inline/);
}
console.log('Verified '+verified+' hosted asset hashes for '+manifest.revision);
