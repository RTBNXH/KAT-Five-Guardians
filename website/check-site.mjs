import {readFileSync,existsSync} from 'node:fs';
const idx=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const tabs=['overview','guardians','katordi','explorer','mempool','ordinals','runes','inscriptions','forge','marketplace','command'];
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
 ['tablist role',idx.includes('role="tablist"')],
 ['all tabs defined',tabs.every(t=>idx.includes('"'+t+'"'))],
 ['all panels present',tabs.every(t=>idx.includes('id="panel-'+t+'"'))],
 ['panels are tabpanels',tabs.every(t=>idx.includes('role="tabpanel" id="panel-'+t+'"'))],
 ['hash routing',idx.includes('hashchange')&&idx.includes('location.hash')],
 ['keyboard tabs',idx.includes('ArrowRight')&&idx.includes('ArrowLeft')],
 ['forge not authorized',idx.includes('NOT_AUTHORIZED')],
 ['forge allocation choice',idx.includes('value="fair"')&&idx.includes('value="premine"')],
 ['honest lookup unavailable',idx.includes('UNAVAILABLE')],
 ['runes genesis proof labeled',idx.includes('RTBNXH•GENESIS')&&idx.includes('regtest proof 2026-12-12')],
 ['mempool search bar',idx.includes('Explore the KAT ecosystem')],
 ['mempool block cubes',idx.includes('mp-cubes')&&idx.includes('class="cube"')],
 ['mempool proof values labeled',idx.includes('130,321 sats')&&idx.includes('not a live feed')],
 ['mempool fees card',idx.includes('TRANSACTION FEES')&&idx.includes('Low Priority')&&idx.includes('High Priority')],
 ['mempool difficulty digishield',idx.includes('DIFFICULTY ADJUSTMENT')&&idx.includes('DigiShield')],
 ['mempool goggles treemap',idx.includes('mp-treemap')&&idx.includes('Consolidation')&&idx.includes('Coinjoin')],
 ['mempool stats',idx.includes('Minimum fee')&&idx.includes('Unconfirmed')&&idx.includes('Memory Usage')&&idx.includes('mp-incoming')],
 ['mempool tables honest',idx.includes('RECENT REPLACEMENTS')&&idx.includes('RECENT TRANSACTIONS')&&idx.includes('No txids presented as current')],
 ['mempool sentinel strip',idx.includes('sentinel-strip')&&idx.includes('SENTINEL')],
 ['mempool no fake live',!idx.includes('mempool.space')],
 ['no doom scroll layout',idx.includes('overflow:hidden')&&idx.includes('.panel[hidden]')],
];
let fail=0;for(const[n,ok]of checks){console.log((ok?'ok ':'FAIL ')+n);if(!ok)fail++}
process.exit(fail?1:0);
