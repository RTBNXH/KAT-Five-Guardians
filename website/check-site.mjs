import {readFileSync,existsSync} from 'node:fs';
const idx=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const checks=[
 ['index exists',true],
 ['inscription exists',existsSync(new URL('./inscription.html',import.meta.url))],
 ['no innerHTML',!idx.includes('innerHTML')],
 ['CSP meta',idx.includes('Content-Security-Policy')],
 ['gateway null default',idx.includes('KAT_GATEWAY=null')],
 ['princess reserved',idx.includes('RESERVED')],
 ['no mainnet claim',idx.includes('Mainnet not live')],
 ['local iframe',idx.includes('src="inscription.html"')],
 ['external refs only github',[...idx.matchAll(/https?:\/\/[^" ]+/g)].every(m=>m[0].startsWith('https://github.com/RTBNXH'))],
];
let fail=0;for(const[n,ok]of checks){console.log((ok?'ok ':'FAIL ')+n);if(!ok)fail++}
process.exit(fail?1:0);
