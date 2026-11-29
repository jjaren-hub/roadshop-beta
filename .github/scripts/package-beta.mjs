// Materialize only the tested public beta shell into a new output directory.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';

const output=process.argv[2];
assert(output,'Pass a new output directory');
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const worker=await readFile('sw.js','utf8');
const assets=JSON.parse(worker.match(/const files = (\[[^\n]+\]);/)[1].replaceAll("'",'"'));
const paths=[...new Set(['sw.js','data/eia-diesel.json',...assets.map(asset=>asset.slice(2).split('?')[0]||'index.html')])].sort();
assert((await readFile('cloud/config.js','utf8')).includes('rwwaejqsgtrmpzwcrfpb.supabase.co'),'Expected dedicated beta configuration');
execFileSync('git',['diff','--quiet','HEAD','--',...paths]);
await mkdir(output);
const hashes={};
for(const path of paths){
  assert(/^[\w./-]+$/.test(path)&&!path.startsWith('/')&&!path.includes('..'));
  let bytes=await readFile(path);
  if(['sw.js','quote-update.js'].includes(path)){
    const original=bytes.toString();
    const stamped=path==='sw.js'?original.replace(/const CACHE = 'roadshop-earnkeep-beta-[^']+';/,"const CACHE = 'roadshop-earnkeep-beta-"+revision+"';"):
      original.replace(/const build='[^']+';/,"const build='"+revision+"';");
    assert(stamped!==original,'Missing beta build marker in '+path);
    bytes=Buffer.from(stamped);
  }
  const destination=join(output,path);
  await mkdir(dirname(destination),{recursive:true});
  await writeFile(destination,bytes);
  hashes[path]=createHash('sha256').update(bytes).digest('hex');
}
await writeFile(join(output,'release.json'),JSON.stringify({environment:'beta',revision,sha256:hashes},null,2)+'\n');
console.log('Packaged '+paths.length+' beta assets at '+revision);
