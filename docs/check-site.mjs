import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const idx=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const staticIdx=idx.replace(/<script>[\s\S]*?<\/script>/g,'');
const pwHtml=existsSync(new URL('./paper-wallet.html',import.meta.url))?readFileSync(new URL('./paper-wallet.html',import.meta.url),'utf8'):'';
/* Native inline lion viewer (tools/build-website.mjs): no iframe,
   no srcdoc, no sibling file — lions must render in the single-file
   mobile preview. Generated blocks are checked in place below. */
const lite=readFileSync(new URL('../../8ie8ie-portal-lite.html',import.meta.url),'utf8');
/* KAT_GATEWAY: operator tunnel URL set 2026-12-16; checks accept
   (one line + rebuild) checks accept that exact https origin and
   require CSP connect-src to match it. */
const gwMatch=idx.match(/var KAT_GATEWAY=(null|"(https:\/\/[a-z0-9.-]+)");/);
const gwOrigin=gwMatch&&gwMatch[2]?gwMatch[2]:null;
const witnessOrigins=gwOrigin==='https://gateway.8ie8ieengine.xyz'?' https://gateway2.8ie8ieengine.xyz https://gateway3.8ie8ieengine.xyz':'';
const connectSrc=gwOrigin?"connect-src 'self' "+gwOrigin+witnessOrigins+';':null;
const gwConfigOk=!!gwMatch&&(!gwOrigin||idx.includes(connectSrc));
const exactConnectSrc=idx.includes("connect-src 'self' https://gateway.8ie8ieengine.xyz https://gateway2.8ie8ieengine.xyz https://gateway3.8ie8ieengine.xyz;");
const guardianEngineStamp=(idx.match(/GUARDIAN ENGINE guardian-engine\/2\.0\.0-phase-b sha256:[a-f0-9]{64}/g)||[]);
const idxNoGuardianEngine=idx.replace(/BEGIN GENERATED GUARDIAN ENGINE JS[\s\S]*?END GENERATED GUARDIAN ENGINE JS/,'');
const tabs=['overview','explorer','mempool','ordinals','runes','forge','marketplace','kingdom','domains'];
/* Gallery lives in More since 2026-12-26 (no top tab): its panel
   inner content must stay byte-identical to the pre-move build. */
const galInner=(idx.match(/id="panel-gallery"[^>]*>([\s\S]*?)<\/section>/)||[])[1]||'';
import { createHash } from 'node:crypto';
const galMd5=createHash('md5').update(galInner).digest('hex');
const checks=[
 ['inscribe reveal retry + pay from another wallet (2026-12-29)',idx.includes('Pay from another KAT wallet')&&idx.includes('fgx-other-pay')&&idx.includes('ALREADY FUNDED')&&idx.includes('DO NOT PAY AGAIN')&&idx.includes('RETRY REVEAL ONLY')&&idx.includes('refreshWithBackoff')&&idx.includes('BROADCAST_UNREACHABLE')&&idx.includes('gateway v2.8 CORS fix')&&idx.indexOf('Pay from another KAT wallet')<idx.indexOf('Pay with KAT (testnet')],
 ['index exists',true],
 ['inscription exists',existsSync(new URL('./inscription.html',import.meta.url))],
 ['no innerHTML in portal code',!idx.includes('innerHTML')],
 ['native lion viewer x3 no static iframe/srcdoc (dynamic domain srcdoc sandboxed)',(idx.match(/data-lion-viewer=/g)||[]).length===3
   &&!/<iframe[\s>]/.test(staticIdx)&&!staticIdx.includes('srcdoc=')&&idx.includes('.srcdoc=')
   &&idx.includes('BEGIN GENERATED HOME NATIVE LION VIEWER')
   &&idx.includes('BEGIN GENERATED GUARDIANS NATIVE LION VIEWER')&&idx.includes('id="km-sub-armory"')&&idx.includes('id="armory-viewer"')&&!idx.includes('id="panel-armory"')&&!idx.includes('id="panel-command"')
   &&idx.includes('BEGIN GENERATED NATIVE LION VIEWER JS')],
 ['inscription native status panel honest',idx.includes('BEGIN GENERATED INSCRIPTION NATIVE STATUS PANEL')
   &&idx.includes('insc-native')&&idx.includes('not inscribed')
   &&idx.includes('id="insc-live-count"')&&idx.includes('Live testnet inscriptions indexed')],
 ['no sibling-file viewer src',!idx.includes('src="prototype-v2.1.html"')&&!idx.includes('src="inscription.html"')
   &&idx.includes("frame-src 'self' blob: https://gateway.8ie8ieengine.xyz;")&&!idx.includes('allow-same-origin')],
 ['native viewer lion data from metadata',['"id":"forge"','"id":"sentinel"','"id":"pulse"','"id":"nexus"','"id":"sovereign"',
   '"angle":0','"angle":72','"angle":144','"angle":216','"angle":288',
   '"body":"#9E6633"','"glow":"#FFCC40"','"w0":0.27','"w1":0.83'].every(s=>idx.includes(s))],
 ['index under 1960kb single file (cap raised 2026-12-29 Join Network card+panel + KAT emblem cutout already past 1760kb; was 1760kb cap raised 2026-12-29 Phase B canonical guardian engine + independent probes; was 1696kb cap raised 2026-12-26 KATLAS walk view: fullscreen ground-level visiting, third/first person, person-scale avatars; was 1664kb engine-studio fix wave + bridge-mediated studio exports (SVG 8 KAT paid flow + recovery); was 1632kb KATLAS build generator; was 1600kb KATLAS Guest Ghost; was 1568kb Citizens claim-flow completion + KATLAS build editor; was 1504kb KATLAS full-screen 3D build editor + Citizens claim-flow progress card; was 1440kb KATLAS mega-scope: guided plot claim + citizen names + clothing/headwear/footwear 217,479,168,000 combinations + renderer v2 + Citizens sub-tab + map legibility; was 1376kb KATLAS voxel character generator: trait layers + deterministic voxel model + WebGL2 preview + claim flow + wallet Characters tab; was 1312kb KATLAS sunset city viewer: WebGL2 instanced voxel city; was 1280kb KATLAS validated evidence model: confirmed-only claims, pending state, coverage; was 1264kb KATLAS made real: local claim indexer + Bitmap browse/districts; was 1232kb UniSat KATRUNES table + FORGE mint picker; was 1216kb P6 Explorer rebuild; was 1192kb KATLAS tab (cap raised 2026-12-26 KATLAS tab; was 1168kb Mempool expansion (cap raised 2026-12-25 domain publish clarity + funded-commit retry-reveal recovery; was 956kb UniSat-style Forge order UI; was 912kb .kat publish wizard) (builder cap raised 2026-12-24 KATORDINALS Indexer un-nest + state line; Satflow-style KATRUNES layout; Ivan fixes: live cards/cubes/Show More) (wallet modal+connected pill/dropdown+faucet+nav+inventory+fierce lion icons+composite weapon+relay hardening+downloads+embedded wallet drawer+desktop connect+explorer gateway wiring +FORGE testnet signing+fair fee model+rune etch/mint live)',Buffer.byteLength(idx)<1960000],
 ['katlas guest ghost join/kick/model/counts',idx.includes('id="ka-city-join-ghost"')&&idx.includes('Enter as Guest Ghost')&&idx.includes('id="ka-city-gen-citizen"')&&idx.includes('Generate your Citizen')&&idx.includes('KATLAS PRESENCE GHOST JOIN v1')&&idx.includes('KATLAS VISITING GUEST-KICK v1')&&idx.includes('/katlas/presence/ghostjoin')&&idx.includes('/katlas/presence/kickguest')&&idx.includes('function ghostModel()')&&idx.includes("you'll walk as a Guest Ghost")&&idx.includes('guestsHere')&&idx.includes('Guest Ghost')],
 ['katlas walk view fullscreen third/first person ground-level person-scale',idx.includes('id="ka-walk-sec"')&&idx.includes('id="ka-city-walk"')&&idx.includes('Walk the city — ground level')&&idx.includes('id="ka-walk-fs"')&&idx.includes('Go fullscreen')&&idx.includes('Exit fullscreen')&&idx.includes('id="ka-walk-cam"')&&idx.includes('Camera: Third person')&&idx.includes('Camera: First person')&&idx.includes('function walkOpen()')&&idx.includes('function walkClose()')&&idx.includes('function walkToggleFs()')&&idx.includes('WALK_AVATAR_BLOCKS = 1.6')&&idx.includes('requestFullscreen')&&idx.includes('function walkServerPos')&&idx.includes('walk.open ? walk.x')],
 ['katlas walk wave 2: collision jump gait no-foot-brackets (2026-12-27)',idx.includes('id="ka-walk-jump"')&&idx.includes('function walkSubstep')&&idx.includes('function walkVertical')&&idx.includes('function walkBodyGround')&&idx.includes('function walkCitizenModel')&&idx.includes('You stand 1.6 blocks tall')&&idx.includes('WALK_JUMP_V = 7.75')&&idx.includes('WALK_STRIDE = 2.4')],
 ['katlas build generator families/panel/draft',idx.includes('id="ka-ed-gen"')&&idx.includes('id="ka-ed-genpanel"')&&idx.includes('id="ka-ed-gen-families"')&&idx.includes('id="ka-ed-gen-reroll"')&&idx.includes('Generate another')&&idx.includes('Build it on my plot')&&idx.includes('function katlasGenerateBuild')&&idx.includes('possible variations')&&idx.includes('genVariantCount')],
 ['full views close top+bottom and return to place (DeWayn 2026-12-26 22:55)',idx.includes('id="ka-view-close-top"')&&idx.includes('id="ka-view-close"')&&idx.includes('function closeViewer()')&&idx.includes('viewerReturnY')&&idx.includes('ka-eng-viewer-close-bottom')&&idx.includes('function closeEngViewer()')&&idx.includes('ov.style.display = "none"')&&idx.includes('ov.style.display = "flex"')&&idx.includes('id="ka-char-back"')&&idx.includes('id="ka-char-back-row"')&&idx.includes('function charGoBack()')&&idx.includes('function noteCharReturn()')&&idx.includes('window.__katOpenInsc(insc)')&&idx.includes('id="detail-back-2"')&&idx.includes('id="detail-full-back-2"')&&idx.includes('detailGoBack')&&idx.includes('savedY')&&idx.includes('backTarget')&&idx.includes('trackY')],
 ['wallet cards compact two-column (DeWayn 2026-12-26 22:55)',idx.includes('.kwd-plot-grid{display:grid;grid-template-columns:1fr 1fr')&&idx.includes('.kwd-dom-grid{display:grid;grid-template-columns:1fr 1fr')&&idx.includes('.kwd-plot-thumb{width:100%;height:92px;object-fit:contain')&&idx.includes('.kwd-dom-pv{height:60px')],
 ['kat domains tab search claim my-domains honest testnet',idx.includes('["domains","Domains"]')&&idx.includes('data-more-nav="domains"')&&idx.includes('id="panel-domains"')&&idx.includes('__katDomains')&&idx.includes('/domain/')&&idx.includes('"/domains"')&&idx.includes('/domains"')&&idx.includes('kat-domain')&&idx.includes('first confirmed claim inscription wins')&&idx.includes('Reserved names are blocked')&&idx.includes('inscription fee only')&&idx.includes("DeWayn's domain pricing is still open")&&idx.includes('My Domains')&&idx.includes('text/plain')&&idx.includes('kd-drop')&&idx.includes('kd-site-code')&&idx.includes('DOMAIN_SITE_FEE_KAT=8')&&idx.includes('Domain site fee: 8 KAT')&&idx.includes('ON-CHAIN PERMANENT')&&idx.includes('kd-view-mobile')&&idx.includes('kd-site-version')&&idx.includes('kd-site-update')&&idx.includes('siteHistory')&&idx.includes('allow-scripts')&&!idx.includes('allow-same-origin')&&idx.includes('id="kd-claim">Click to claim')&&!idx.includes('id="kd-claim" disabled')&&idx.includes('function domainState')&&idx.includes('x.available===true')&&idx.includes('WALLET NOT CONNECTED')&&idx.includes('Checking availability before claim')&&idx.includes('id="kd-detail"')&&idx.includes('#domain/')&&idx.includes('Copy Open Website link')&&idx.includes('Back to My Domains')&&idx.includes('SITE_PARSER_NOT_DEPLOYED')&&idx.includes('function siteSupport')&&idx.includes('function parseRoute')&&idx.includes('openDomain')&&idx.includes('data-kw-drawer-tab="domains"')&&idx.includes('DOMAINS OWNED')&&idx.includes('CLAIMED — NO WEBSITE YET')&&idx.includes('AVAILABLE — NOT CLAIMED / NOT INDEXED')],
 ['forge with-logo inscription chain + gateway read-back',idx.includes('LOGO_LINKED_CONFIRMED')&&idx.includes('logo-file-tag5')&&idx.includes('metadataBase64')],
 ['web wallet rune send approve/sign panel',idx.includes('kw-drawer-rune-send')&&idx.includes('signWebRuneSend')&&idx.includes('version:5')],
 ['composite weapon right-hand measured alert only',idx.includes('Jaguar Blaze Blade')&&idx.includes('katordi.right_hand')&&!idx.includes('data-lv="alert"')&&idx.includes('__katWeapon')&&idx.includes('NOT MINTED')&&idx.includes('counter-sweep')],
 ['armory modules per guardian rig shield passive',idx.includes('vision:resonance-sensors')&&idx.includes('interceptor:plasma-blasters')&&idx.includes('heavy-ordnance:micro-missiles')&&idx.includes('command:kinetic-shield-passive')&&idx.includes('Resonance Sensors')&&idx.includes('Kinetic Shield Projector')&&idx.includes('shield passive')&&idx.includes('drawModules')],
 ['armory kingdom subtab read-only listener tight CSP',!idx.includes('["armory","Armory"]')&&!idx.includes('data-more-nav="armory"')&&idx.includes('data-km-sub="armory"')&&idx.includes('data-km-sub="command"')&&!idx.includes('["command","Command"]')&&!idx.includes('data-more-nav="command"')&&!idx.includes('id="armory-alert"')&&!idx.includes('Test node alert')&&idx.includes('__katArmory')&&idx.includes('beacon-flare')&&idx.includes('RATE_LIMITED')&&idx.includes('EVENT_SCHEMA')&&exactConnectSrc&&!/connect-src 'self' https:(?:\s|;)/.test(idx)&&idx.includes('No RPC, no secrets')&&idx.includes('LIVE GATEWAY WATCH')],
 ['katordi kingdom subtab top tab removed hash alias',!idx.includes('["katordi","Katordi"]')&&!idx.includes('data-more-nav="katordi"')&&!idx.includes('id="panel-katordi"')&&idx.includes('data-km-sub="katordi"')&&idx.includes('id="km-sub-katordi"')&&idx.includes('id="fusion-reason"')&&idx.includes('id==="katordi"){kmSub="katordi"')&&idx.includes('"ministries","guardians","katordi","command"')],
 ['rtbnxh gallery six chains 32 links honest',idx.includes('data-more-nav="gallery"')&&idx.includes('id="panel-gallery"')&&idx.includes('__katGallery')&&(idx.match(/\["F","/g)||[]).length===17&&(idx.match(/\["B","/g)||[]).length===3&&(idx.match(/\["L","/g)||[]).length===7&&(idx.match(/\["Z","/g)||[]).length===5&&idx.includes('Doginals')&&idx.includes('exploration only, not deployed')&&idx.includes('Ethereum/EVM')&&idx.includes('Buy / Open on-chain')&&idx.includes('Listing/price: UNKNOWN')&&idx.includes('Not a marketplace')&&!idx.includes('gallery-detail-open" href="http')],
 ['armory live gateway threat watch CRITICAL/DEFENSIVE PREVIEW banner',idx.includes('__katGatewayPoll')&&idx.includes('id="armory-relay"')&&idx.includes('id="armory-threat-banner"')&&idx.includes('DEFENSIVE PREVIEW — NOT EARNED')&&idx.includes('CRITICAL — DEFENSIVE PREVIEW — NOT EARNED')&&idx.includes('REORG detected')&&idx.includes('/api/mempool')&&!idx.includes('SIMULATION')&&!idx.includes('simulateAlert')&&idx.includes('measuredAlert')&&!idx.includes('non-consensus visualizer')&&!idx.includes('visual only, no authority')&&idx.includes('finality locked design, not yet active')&&!idx.includes('relay.invalid')&&idx.includes('Gateway watch')&&exactConnectSrc&&!idx.includes("connect-src 'self' wss:")&&!/localStorage[^;]*token|sessionStorage[^;]*token/i.test(idx)],
 ['guardian state keys finality locked design not yet active UNKNOWN offline',['guardian.forge','guardian.sentinel','guardian.pulse','guardian.nexus','guardian.sovereign'].every(k=>idx.includes('Guardian state key: '+k+'; finality signer in locked design, NOT YET ACTIVE')&&idx.includes('"'+k+'"'))&&idx.includes('__katGuardianState')&&idx.includes('authority:"LOCKED_DESIGN_NOT_YET_ACTIVE"')&&idx.includes('Armory listener: UNKNOWN — connecting')&&idx.includes('Gateway watch: UNKNOWN — gateway unreachable, no alert invented')&&exactConnectSrc&&idx.includes('LIVE · READ-ONLY HTTPS')],
 ['canonical guardian engine generated once + preview honesty',(idx.match(/BEGIN GENERATED GUARDIAN ENGINE JS/g)||[]).length===1&&guardianEngineStamp.length===1&&idx.includes('window.__katGuardianEngine')&&!idx.includes('function setGuardianState')&&idx.includes('VISUAL PREVIEW — NOT EARNED')&&idx.includes('pulse:chain-tip')&&idx.includes('sentinel:mempool')&&idx.includes('forge:creation')&&idx.includes('nexus:indexer-gateways')&&idx.includes('sovereign:presentation')&&exactConnectSrc],
 ['guardian consensus finality locked design honest not active',idx.includes('Guardian consensus finality')&&idx.includes('4-of-5 checkpoints every 50 blocks, 50-deep')&&idx.includes('NEVER mint, seize, censor, or halt')&&idx.includes('fail-open')&&idx.includes('SINGLE-OPERATOR TESTNET')&&idx.includes('NOT YET ACTIVE')&&idx.includes("activation is pending the key ceremony and DeWayn's go")&&!idx.includes('non-consensus visualizer')&&!idx.includes('visual only, no authority')&&!idx.includes('consensus untouched')],
 ['telemetry exporter read-only allowlist',idx.includes('__katTelemetry')&&idx.includes('kat-telemetry/1')&&idx.includes('Telemetry exporter')&&idx.includes('ALLOWLIST JSON')&&idx.includes('heavy-ordnance:micro-missile-pods')&&idx.includes('command:kinetic-shield-projector')],
 ['testnet faucet main in More + home strip, github secondary, real gateway claim honest',!idx.includes('id="dev-footer"')&&idx.includes('id="more-menu"')&&idx.includes('Testnet Faucet (KAT Testnet only) — main option')&&idx.indexOf('id="more-menu"')<idx.indexOf('id="faucet-link"')&&idx.indexOf('id="faucet-link"')<idx.indexOf('id="faucet"')&&idx.includes('data-more-nav="kingdom"')&&idx.includes('aria-haspopup')&&idx.includes('real claim broadcasts on KAT testnet via the stable gateway')&&idx.includes('FAUCET OFFLINE')&&idx.indexOf('id="faucet-link"')<idx.indexOf('id="downloads-link"')&&idx.includes('class="faucet-main"')&&idx.includes('GitHub repo (secondary option)')&&idx.includes('Claim 10 KAT testnet')&&idx.includes('data-open-faucet')&&idx.indexOf('HOME FAUCET GALLERY STRIP')<idx.indexOf('<div class="hm-hero">')],
 ['downloads section More release page checksums warnings',idx.includes('id="downloads"')&&idx.includes('id="downloads-link"')&&idx.includes('https://github.com/RTBNXH/KATORDINALS-WALLET/releases/download/v0.4.3/katordinals-wallet-0.4.3-windows.zip')&&idx.includes('releases/download/v0.4.3/katordinals-wallet-extension-v0.4.2.zip')&&idx.includes('releases/download/v0.4.3/katordinals-wallet-0.4.0-debug.apk')&&idx.includes('d4d2d0b7')&&idx.includes('26958374')&&idx.includes('fcf59708')&&idx.includes('Pre-audit, KAT testnet only')],
 ['join network card+panel tiers seed safety honest',idx.includes('id="join-link"')&&idx.includes('JOIN')&&idx.includes('id="join-network"')&&idx.includes('Join Network')&&idx.includes('Light - KATINET wallet')&&idx.includes('Full node - trusted katd')&&idx.includes('Witness gateway - Pi / Linux')&&idx.includes('addnode=testnet-seed.8ie8ieengine.xyz:19333')&&idx.includes('rpcbind=127.0.0.1')&&idx.includes('Mining is opt-in only')&&idx.includes('testnet coins have no value')&&idx.includes('Mainnet is')&&idx.includes('NO-GO')&&idx.includes('__katJoinNetwork')&&idx.includes('https://gateway.8ie8ieengine.xyz/status')&&idx.indexOf('id="more-menu"')<idx.indexOf('id="join-link"')&&idx.indexOf('id="join-link"')<idx.indexOf('id="faucet-link"')],
 ['kat emblem token icon + live evaluation + .exchange 24 namespaces + marketplace not full DEX',idx.includes('class="bx-logo" role="img" aria-label="KAT emblem"')&&idx.includes('.bx-logo{display:block')&&idx.includes('var(--kat-emblem) center/cover')&&!idx.includes('background:#f7931a;color:#111')&&idx.includes('gateway2.8ie8ieengine.xyz')&&idx.includes('networkHashrate')&&idx.includes('bx-ev-supply')&&idx.includes('bx-ev-source')&&idx.includes('penny reference only')&&idx.includes('data-kd-ns="exchange"')&&idx.includes('24 total, incl. .exchange')&&idx.includes('not an ICANN TLD')&&idx.includes('Marketplace — not a full DEX')&&idx.includes('Not a full DEX · signed listings')],
 ['kat emblem boot sequence',idx.includes('id="kat-boot"')&&idx.includes('TAP THE EMBLEM TO ENTER')&&idx.includes('8IE8IE <b>ENGINE</b>')&&idx.includes('kat-boot-emblem')&&idx.includes('kat-boot-enter')&&idx.includes('data:image/webp;base64,')&&(idx.match(/--kat-emblem:url\("data:image\/webp;base64,/g)||[]).length===1&&(idx.match(/data:image\/webp;base64,/g)||[]).length===6],
 ['kat boot effects and access',idx.includes('@keyframes kat-glitch-main')&&idx.includes('@keyframes kat-shake')&&idx.includes('kat-rgb-a')&&idx.includes('kat-scanline')&&idx.includes('prefers-reduced-motion')&&idx.includes('e.key==="Enter"')&&idx.includes('TAP THE EMBLEM')],
 ['red black emblem theme',idx.includes('--bg:#030203')&&idx.includes('--red:#e10618')&&idx.includes('--kat-emblem:url("data:image/webp;base64,')&&idx.includes('.bottomnav button[aria-current=true]{color:#fff;background:#4a060d;text-shadow:none}')&&idx.includes('[role=tab]{color:#f3e3e5;background:#1a070a')&&idx.includes('[role=tab][aria-selected=true]{background:#4a060d;color:#fff')],
 ['kat emblem asset exists',existsSync(new URL('./kat-emblem.webp',import.meta.url))],
 ['lite copy identical to index',lite===idx],
 ['connect wallet dual-option modal window.cat + web wallet',idx.includes('id="kw-modal"')&&idx.includes('data-kw-choice="ext"')&&idx.includes('data-kw-choice="web"')&&idx.includes('window.cat')&&idx.includes('Built-in web wallet')&&idx.includes('createWebWalletFromMnemonic')&&idx.includes('encryptWebVault')&&idx.includes('kw-web-create')&&idx.includes('kw-web-import')&&idx.includes('kw-web-unlock')&&idx.includes('signWebForge')&&idx.includes('never transmitted')&&idx.includes('Wallet Portfolio')&&idx.includes('SPOOFED_PROVIDER')],
 ['wallet connect persistent header all tabs',idx.indexOf('<header')<idx.indexOf('id="hm-connect"')&&idx.indexOf('id="hm-connect"')<idx.indexOf('</header>')&&idx.indexOf('id="hm-connect"')<idx.indexOf('<main')&&(idx.match(/id="hm-connect"/g)||[]).length===1&&idx.indexOf('</main>')<idx.indexOf('id="kw-modal"')&&idx.indexOf('id="kw-modal"')<idx.indexOf('class="bottomnav"')&&idx.includes('Unlock wallet')&&idx.includes('header .hm-connect')],
 ['live height peers persistent header',idx.indexOf('<header')<idx.indexOf('id="hm-netstat"')&&idx.indexOf('id="hm-netstat"')<idx.indexOf('id="hm-connect"')&&(idx.match(/id="hm-netstat"/g)||[]).length===1&&idx.includes('connected via anchor')&&idx.includes('offline')&&idx.includes('gateway UNKNOWN')],
 ['mobile connect tap fallback layering',idx.includes('MOBILE CONNECT FALLBACK')&&idx.includes('__katConnectFallback')&&idx.includes('touchend')&&idx.includes('#kw-modal{position:fixed;inset:0;z-index:9500')&&idx.includes('header{position:relative;z-index:8700}')&&idx.includes('flex:0 0 auto;min-width:96px;min-height:48px')&&idx.includes('92dvh')&&idx.includes('-webkit-overflow-scrolling:touch')&&idx.includes('web-create-start":"kw-web-create')&&idx.includes('WEB_INSECURE_CONTEXT')&&idx.includes('scrollIntoView')],
 ['no stale REGTEST PROOF banner (dated proof records stay labelled)',!idx.includes('REGTEST PROOF')&&idx.includes('TESTNET · MAINNET NOT LIVE')],
 ['all inline scripts parse (no dead wallet script)',[...idx.matchAll(/<script>([\s\S]*?)<\/script>/g)].every(m=>{try{new vm.Script(m[1]);return true;}catch(e){return false;}})],
 ['CSP meta script-src self+unsafe-inline (KAT-2026-069: self required or gateway-failover.js blocked)',idx.includes("script-src 'self' 'unsafe-inline';")&&!idx.includes("script-src 'unsafe-inline';")],
 ['KAT-2026-069 failover cache-bust + no stale single-gateway strings/mode',idx.includes('<script src="gateway-failover.js?v=2026-12-29-retry1"></script>')&&!/single[- ]gateway/i.test(idx)&&!idx.includes('single-source')&&idx.includes('CROSS-CHECKED/PARTIAL/DEGRADED')],
 ['gateway null default or exact https origin in CSP',gwConfigOk],
 ['princess reserved',idx.includes('RESERVED')],
 ['no mainnet claim',idx.includes('Mainnet not live')],
 ['coin unification primary1 legacy3001 dual scan no silent switch',idx.includes('Legacy 3001')&&idx.includes("m/86'/1'/0'/0/0")&&idx.includes('scanDualAddresses')&&idx.includes('resolveWebWalletMnemonic')],
 ['paper wallet MORE entry offline generator',idx.includes('id="paper-wallet-link"')&&idx.includes('href="paper-wallet.html"')&&existsSync(new URL('./paper-wallet.html',import.meta.url))],
 ['paper wallet style A/B/C picker nav orange classic basic fold-half same-key print-selected transparent logos offline',pwHtml.includes('id="pw-style-a"')&&pwHtml.includes('id="pw-style-b"')&&pwHtml.includes('id="pw-style-c"')&&pwHtml.includes('Style B · Classic Bifold')&&pwHtml.includes('Style C · Basic Fold-Half')&&pwHtml.includes('#f7931a')&&pwHtml.includes('pw-b-address')&&pwHtml.includes('pw-c-address')&&pwHtml.includes('pw-c-wif')&&pwHtml.includes('HOW TO USE — BASIC FOLD-HALF')&&pwHtml.includes('body[data-pw-style="b"] #pw-sheet-a-wrap')&&pwHtml.includes('body[data-pw-style="c"] #pw-sheet-a-wrap')&&(pwHtml.match(/Back to 8IE8IE Engine/g)||[]).length===2&&(pwHtml.match(/data-pw-leave="close"/g)||[]).length===2&&pwHtml.includes('href="https://8ie8ieengine.xyz/"')&&pwHtml.includes('id="pw-wordmark"')&&pwHtml.includes('pw-b-wordmark')&&(pwHtml.match(/data:image\/webp;base64,/g)||[]).length===2&&pwHtml.includes("connect-src 'none'")&&!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(pwHtml)],
 ['inscription full-screen link retained',idx.includes('href="inscription.html"')],
 ['external refs only github (+svg xmlns, exact portal/gateway origins, loopback callback)',[...idx.matchAll(/https?:\/\/[^"' ]+/g)].every(m=>m[0].startsWith('https://github.com/RTBNXH')||['https://fractal-static.unisat.space/preview/','https://static.unisat.space/preview/','https://ord.chikun.market/content/','https://objkt.com/','https://uniscan.cc/inscription/','https://mempool.space/','https://mempool.fractalbitcoin.io/','https://mempool-testnet.fractalbitcoin.io/'].some(h=>m[0].startsWith(h))||['https://mempool.space','https://mempool.fractalbitcoin.io','https://mempool-testnet.fractalbitcoin.io'].includes(m[0])||m[0]==='http://www.w3.org/2000/svg'||m[0].startsWith('https://mempool.space/testnet4')||m[0]==='https://8ie8ieengine.xyz'||m[0]==='https://rtbnxh.github.io'||m[0]==='http://127.0.0.1:17331/callback?nonce='||(gwOrigin&&(m[0]===gwOrigin||m[0]===gwOrigin+';'||m[0]==='https://gateway2.8ie8ieengine.xyz'||m[0]==='https://gateway2.8ie8ieengine.xyz;'||m[0]==='https://gateway3.8ie8ieengine.xyz'||m[0]==='https://gateway3.8ie8ieengine.xyz;'||m[0]==='https://gateway2.8ie8ieengine.xyz/status'||m[0]==='https://gateway3.8ie8ieengine.xyz/status')))],
 ['tablist role',idx.includes('role="tablist"')],
 ['all tabs defined',tabs.every(t=>idx.includes('"'+t+'"'))],
 ['no LIVE-UNVERIFIED wording anywhere (guardian trust = shared genesis verdict)',!idx.includes('LIVE-UNVERIFIED')&&idx.includes('__katTrustLabel')&&idx.includes('gateway VERIFIED — genesis matched')&&idx.includes('NOT VERIFIED — genesis mismatch')],
 ['display reference $0.01 per KAT with not-a-market-price + NOT LISTED label',idx.includes('Display reference: $0.01 per KAT')&&idx.includes('reference evaluation, not a market price')&&idx.includes('KAT is NOT LISTED')&&idx.includes('KAT_DISPLAY_REFERENCE_USD_PER_KAT')],
 ['mempool panel dollar wording is penny target only ($0.01/KAT, not market/no guarantee)',(()=>{const s=idx.indexOf('id="panel-mempool"');if(s<0)return false;const e=idx.indexOf('id="panel-',s+10);const sl=idx.slice(s,e>s?e:undefined);const d=sl.match(/\$\s?\d+(?:\.\d+)?/g)||[];return d.length>0&&d.every(x=>x==='$0.01')&&sl.includes('target/reference only, not a market price and no guarantee')&&!sl.includes('No dollar values');})()],
 ['unknowns audit live fills: explorer difficulty id, DigiShield vs 10, presence light, seeds, 144/24h',idx.includes('explorer-difficulty')&&idx.includes('gateway2 status')&&idx.includes('DigiShield change vs 10 blocks ago')&&idx.includes('mp-diff-change-sub')&&idx.includes('mp-net-light-sub')&&idx.includes('/api/presence')&&idx.includes('mp-net-seed-note')&&idx.includes('seed in/out UNKNOWN')&&idx.includes('144-block + 24h')&&idx.includes('bounded /blocks pagination')&&idx.includes('guardians ')],
 ['gallery not a top tab, lives in More',!idx.includes('["gallery","Gallery"]')&&idx.includes('data-more-nav="gallery"')&&idx.includes('id="panel-gallery"')],
 ['gallery select alias wired (#gallery + data-goto)',idx.includes('id!=="gallery"')&&idx.includes('gp.hidden=id!=="gallery"')&&idx.includes('data-goto="gallery"')],
 ['gallery panel content unchanged (md5)',galMd5==='8a08d4ced0a88dd34bd5320ea5d958fd'],
 ['all panels present',tabs.every(t=>idx.includes('id="panel-'+t+'"'))],
 ['panels are tabpanels',tabs.every(t=>idx.includes('role="tabpanel" id="panel-'+t+'"'))],
 ['hash routing',idx.includes('hashchange')&&idx.includes('location.hash')],
 ['keyboard tabs',idx.includes('ArrowRight')&&idx.includes('ArrowLeft')],
 ['forge testnet signing + marketplace live',idx.includes('Testnet signing authorized 2026-12-17')&&idx.includes('data-live-action="list"')&&!idxNoGuardianEngine.includes('NOT_AUTHORIZED')
   &&!idx.includes('Signing: NOT_AUTHORIZED until')&&!idx.includes('signing stays NOT_AUTHORIZED')
   &&!idx.includes('signing NOT_AUTHORIZED')&&!idx.includes('REVEAL_NOT_IMPLEMENTED')],
 ['forge signing workflow wired',idx.includes('BEGIN GENERATED FORGE SIGNING JS')&&idx.includes('/api/tx/broadcast')&&idx.includes('kat_signPsbt')&&idx.includes('MAINNET_REJECTED')&&idx.includes('WALLET_NO_SIGNED_TX')&&idx.includes('CONFIRMATION_PENDING')&&idx.includes('INSCRIBED_CONFIRMED')&&idx.includes('COMMIT_UNCONFIRMED_REVEAL_PENDING')&&idx.includes('payloadBase64')&&idx.includes('ETCH_CONFIRMED')&&idx.includes('MINT_CONFIRMED')&&idx.includes('RUNE_NAME_TAKEN')&&idx.includes('MINT_NOT_OPEN')&&idx.includes('name="divisibility"')&&idx.includes('name="offsetStart"')&&idx.includes('name="offsetEnd"')&&!idx.includes('RUNESTONE_NOT_IMPLEMENTED')&&!idx.includes('MINT_NOT_IMPLEMENTED')&&!idx.includes('NOT IMPLEMENTED')&&idx.includes('version:2')&&idx.includes('txHex')&&!idx.includes('REVEAL_NOT_IMPLEMENTED')&&!idx.includes('signedTxs')],
 ['forge fair size-based fees',idx.includes('id="fg-fee-ui"')&&idx.includes('fg-tier-economy')&&idx.includes('live estimates from the actual mempool')&&idx.includes('forgeSetLiveFeeTiers')&&!idx.includes('Economy 1 Katoshi/vB')&&idx.includes('1 KAT = 100,000,000 Katoshi')&&idx.includes('id="fg-fee-custom"')&&idx.includes('0.05 KAT/KB')&&idx.includes('etch 0.001 KAT flat')&&!idx.toLowerCase().includes('etch 25')&&idx.includes('no USD price')&&idx.includes('forgeEstimateInscribe')&&idx.includes('forgeEstimateEtch')&&!idx.includes('Math.max(500')],
 ['forge order history live activity',idx.includes('data-live-action="orders"')],
 ['forge allocation choice',idx.includes('value="fair"')&&idx.includes('value="premine"')],
 ['live lookup wired, UNKNOWN offline only',idx.includes('__katLiveSearch')&&idx.includes('UNKNOWN — gateway offline')&&!idx.includes('lookup: UNAVAILABLE')],
 ['runes live index, no regtest proof',idx.includes('id="hm-rune-name"')&&!idx.includes('regtest proof')&&!idx.includes('RTBNXH•GENESIS')],
 ['mempool search bar',idx.includes('Explore the KAT ecosystem')],
 ['mempool block cubes',idx.includes('mp-cubes')&&idx.includes('class="cube proj"')&&idx.includes('class="cube conf"')&&idx.includes('id="mp-proj-cubes"')&&idx.includes('id="mp-conf-cubes"')],
 ['mempool live values, no proof totals',idx.includes('id="mp-recent-txs"')&&!idx.includes('130,321')],
 ['mempool fees card',idx.includes('TRANSACTION FEES')&&idx.includes('Low Priority')&&idx.includes('High Priority')],
 ['mempool difficulty digishield',idx.includes('Difficulty — DigiShield')&&idx.includes('DigiShield')&&idx.includes('id="mp-diff-bar"')&&idx.includes('id="mp-diff-change"')],
 ['mempool goggles fee bands live',idx.includes('mp-treemap')&&idx.includes('data-mp-band="low"')&&idx.includes('5+ Katoshi/vB')],
 ['mempool stats',idx.includes('Minimum fee')&&idx.includes('Unconfirmed')&&idx.includes('Memory Usage')&&idx.includes('mp-incoming')],
 ['mempool tables live',idx.includes('FEE BANDS (LIVE)')&&idx.includes('RECENT TRANSACTIONS (LIVE)')&&idx.includes('id="mp-fee-bands"')],
 ['mempool sentinel strip',idx.includes('sentinel-strip')&&idx.includes('SENTINEL')],
 ['mempool expansion tabs fee mining network graphs blocks about',idx.includes('data-mp-section="dashboard"')&&idx.includes('data-mp-section="fee"')&&idx.includes('data-mp-section="mining"')&&idx.includes('data-mp-section="network"')&&idx.includes('data-mp-section="graphs"')&&idx.includes('data-mp-section="blocks"')&&idx.includes('data-mp-section="about"')&&idx.includes('data-mp-tab="mining"')&&idx.includes('Fee Priority (RBF)')&&idx.includes('no accelerator service')&&idx.includes('KAT runs no Lightning Network')&&idx.includes('id="mp-mine-donut"')&&idx.includes('id="mp-net-graph"')&&idx.includes('id="mp-graph-area"')&&idx.includes('2H (LIVE)')&&idx.includes('24H chain stats below')&&idx.includes('29/Nov/2026 — Next Hustle since 1997, one man built his own chain, no permission asked.')&&idx.includes('Phase 2 NO-GO')&&idx.includes('19332')&&idx.includes('19333')],
 ['mempool network switcher six networks locked kat mainnet own key',idx.includes('id="mp-net-btn"')&&idx.includes('id="mp-net-menu"')&&idx.includes('kat-explorer-network')&&idx.includes('__katSelectNetwork')&&idx.includes('NOT LIVE — Phase 2 gate')&&idx.includes('Explorer view — wallet signing NOT LIVE')&&idx.includes('https://mempool.space/testnet4/api')&&idx.includes('https://mempool-testnet.fractalbitcoin.io/api')&&idx.includes('https://mempool.fractalbitcoin.io/api')&&idx.includes('normalizeExternal')],
 ['mempool redesign 2026-12-26 cubes fees goggles replacements recent',idx.includes('BEGIN GENERATED MEMPOOL UI JS')&&idx.includes('__katMempoolUI')&&idx.includes('Mempool Goggles: All')&&idx.includes('id="mp-goggles-title"')&&idx.includes('No Priority')&&idx.includes('id="mp-fees"')&&idx.includes('RECENT REPLACEMENTS')&&idx.includes('id="mp-replacements"')&&idx.includes('No recent replacements')&&idx.includes('id="mp-recent-more"')&&idx.includes('Show more transactions')&&idx.includes('id="mp-drill"')&&idx.includes('session window')&&idx.includes('In ~2.5 min')&&!idx.includes('300 MB')],
 ['mempool.space only in labelled switcher/wallet provider contexts',(()=>{const ms=[...idx.matchAll(/mempool\.space/g)].map(m=>m.index);return ms.length>0&&ms.every(i=>{const r=idx.slice(i+13,i+23);return r.startsWith('/')||r.startsWith(' API')||r.startsWith(' testnet4')||r.startsWith("'");});})()],
 ['explorer search pill',idx.includes('ex-search')&&idx.includes('ex-round')],
 ['explorer title',idx.includes('KAT <span class="gray">explorer</span>')],
 ['explorer price not listed',idx.includes('KAT PRICE')&&idx.includes('NOT LISTED')&&idx.includes('NO MARKET DATA')],
 ['explorer no fake price line',idx.includes('No price line is drawn')&&idx.includes('ex-chart')],
 ['explorer latest block live',idx.includes('LATEST BLOCK')&&idx.includes('id="ex-height">UNKNOWN')&&idx.includes('live testnet')&&!idx.includes('<b>121</b>')&&idx.includes('ex-arrow')],
 ['explorer avg block time live',idx.includes('AVERAGE TIME BETWEEN BLOCKS')&&idx.includes('id="ex-avg-block"')],
 ['explorer stat cards live testnet',idx.includes('20,999,987.541 KAT')&&!idx.includes('21,000,000 KAT')&&idx.includes('12.375 KAT')&&idx.includes('840,000 blocks')&&idx.includes('ENVIRONMENT</div><div class="v">TESTNET')&&idx.includes('id="ex-mempool">UNKNOWN')&&idx.includes('id="ex-insc">UNKNOWN')&&idx.includes('id="ex-runes">UNKNOWN')&&idx.includes('id="hm-eco-h">UNKNOWN')],
 ['explorer sovereign strip',idx.includes('sovereign-strip')&&idx.includes('reports to the King')],
 ['explorer no copied brand refs',!idx.toLowerCase().includes('blockchair')],
 ['home top bar connect honest',idx.includes('hm-connect')&&!idxNoGuardianEngine.includes('NOT_AUTHORIZED')&&idx.includes('seed/private key stays in this browser')],
 ['home gold hero',idx.includes('8IE8IE Engine')&&!idx.includes('A.I.E.')&&idx.includes('Home for your KAT assets')],
 ['home checkmarks',idx.includes('KATORDINALS, KATRUNES &amp; Inscriptions support')&&idx.includes('Five Guardians watching the chain')],
 ['home live gateway stats honest UNKNOWN',idx.includes('id="hm-h">UNKNOWN')&&idx.includes('id="hm-m">UNKNOWN')&&idx.includes('id="hm-r">UNKNOWN')&&!idx.includes('>121</div><div class="l">Block Height')],
 ['home big buttons route tabs',idx.includes('Open KATORDINALS Indexer')&&idx.includes('Open Forge')],
 ['home ecosystem cards',idx.includes('Explore the KAT Ecosystem')&&idx.includes('KAT Explorer')&&idx.includes('KAT Markets')&&idx.includes('UTXO Management')],
 ['home markets live listings count',idx.includes('data-live-volume')&&idx.includes('Active listings (live testnet)')&&idx.includes('NOT LISTED')],
 ['home runes markets honest',idx.includes('KatRune Markets')&&idx.includes('Search by name')&&idx.includes('View All')],
 ['home bottom nav',idx.includes('bottomnav')&&idx.includes('data-nav="forge"')&&idx.includes('nav-more')],
 ['home no copied brand refs',!idx.toLowerCase().replace(/unisat\.space/g,'').includes('unisat')],
 ['forge banner activate honest',idx.includes('FORGE testnet signing is live in this tab')&&idx.includes('Activate Now')],
 ['forge subtabs', ['ordinals','runes','audio','multi'].every(m=>idx.includes('data-fgmode="'+m+'"'))],
 ['forge ordinal chips', ['text','files','names','delegate','gallery'].every(m=>idx.includes('data-ordmode="'+m+'"'))],
 ['forge text single bulk',idx.includes('If single, we will inscribe exactly')&&idx.includes('any text here')],
 ['forge files drop 65kb',idx.includes('Drag and drop your files here')&&idx.includes('65,536')&&idx.includes('.wav')],
 ['forge names cards live availability',idx.includes('fg-names')&&idx.includes('"katordi"')&&idx.includes('data-rune-name')&&idx.includes('fg-names-note')],
 ['forge delegate slider',idx.includes('Set Inscription ID')&&idx.includes('Repeat Mint')&&idx.includes('data-slider')],
 ['forge gallery steps',idx.includes('Add Gallery Data')&&idx.includes('Continue to Review')&&idx.includes('Paste Inscription IDs')],
 ['forge runes mint etch',idx.includes('data-runesmode="mint"')&&idx.includes('data-runesmode="etch"')&&idx.includes('Max supply')],
 ['forge etch fields',idx.includes('Premine (optional)')&&idx.includes('Mintable')&&idx.includes('With Logo')],
 ['forge runes list honest',idx.includes('Live testnet KatRunes')&&idx.includes('UNKNOWN until the gateway answers')],
 ['forge mint rune picker compact no wall',idx.includes('id="fg-rune-dd"')&&idx.includes('id="fg-mint-note"')&&idx.includes('Progress shows here once a KatRune is selected')&&idx.includes('id="fg-rune-browse"')&&idx.includes('Browse all KatRunes')&&!idx.includes('id="fg-rune-search"')&&!idx.includes('id="live-runes-forge"')&&!idx.includes('data-rfilter')&&idx.includes('fgSelect')&&idx.includes('__katForgePick')],
 ['runes tab unisat table + filters',(()=>{const r=idx.slice(idx.indexOf('id="panel-runes"'),idx.indexOf('id="panel-forge"'));return r.includes('id="rt-bar"')&&r.includes('id="rt-q"')&&r.includes('data-rstatus="mintable"')&&r.includes('data-rwindow="6"')&&r.includes('<span>Progress</span>')&&r.includes('6h Mints')&&r.includes('Holders')&&r.includes('Transactions')&&r.includes('id="rt-more"')&&r.includes('Show more runes')&&idx.includes('runeProgress')&&idx.includes('showRune');})()],
 ['forge audio svg',idx.includes('Audio SVG session file')],
 ['forge multi mint',idx.includes('KATRUNES + Inscriptions')&&idx.includes('Multi-Mint')],
 ['forge order history live',idx.includes('Order History')&&idx.includes('data-live-action="orders"')],
 ['forge order ui unisat-style honest',idx.includes('BEGIN GENERATED FORGE ORDER UI JS')&&idx.includes('Inscribing Order')&&idx.includes('Payment Result')&&idx.includes('Start Inscribing')&&idx.includes('Pay with Wallet')&&idx.includes('Local Orders')&&idx.includes('kat-forge-orders-v1')&&idx.includes('data-fgx-ns')&&idx.includes('katordinals')&&idx.includes('Delegate — NOT LIVE')&&idx.includes('Parent/Child')&&idx.includes('Reinscription')&&idx.includes('To Single Address')&&idx.includes('Submit & Pay invoice')&&idx.includes('Katoshi In Item (postage, wallet-pinned)')&&idx.includes('signAndBroadcast')&&!idx.includes('brc-20')&&!idx.includes('Alkanes')],
 ['forge freshness form fresh after success and on return, recovery preserved',idx.includes('resetForgeForms')&&idx.includes('freshOnce')&&idx.includes('resetForms')],
 ['forge in-browser compression oversized compress-to-fit honest',idx.includes('BEGIN GENERATED FORGE COMPRESS JS')&&idx.includes('__katForgeCompress')&&idx.includes('fgx-over-banner')&&idx.includes('fgx-compress-panel')&&idx.includes('Compress to fit')&&idx.includes('Choose different file')&&idx.includes('Use compressed')&&idx.includes('Try harder')&&idx.includes('Cancel — keep original')&&idx.includes('CANNOT FIT')&&idx.includes('Convert to WebP image')&&idx.includes('VIDEO COMPRESSION NOT AVAILABLE')&&idx.includes('NOT BUILT')],
 ['forge no copied brand refs',!idx.toLowerCase().replace(/unisat\.space/g,'').includes('unisat')],
 ['runes markets layout satflow-style honest',(()=>{const r=idx.slice(idx.indexOf('id="panel-runes"'),idx.indexOf('id="panel-forge"'));return r.includes('KatRune Markets')&&r.includes('List Assets')&&r.includes('id="sf-banner"')&&r.includes('id="sf-stats"')&&r.includes('id="sf-feed"')&&r.includes('6h Mints')&&idx.includes('Activity Feed')&&idx.includes('sfRender')&&idx.includes('NOT LISTED')&&!r.includes('data-mk-range')&&r.includes('id="sf-subtabs"')&&r.includes('data-sfview="markets"')&&r.includes('data-sfview="indexer"')&&r.includes('>Indexer</button>')&&r.includes('id="sf-view-indexer"')&&r.includes('id="sf-ix-state"')&&idx.includes('sfUnnest')&&idx.includes('mk.contains(ix)');})()],
 ['runes live list rows',idx.includes('live-runes')&&idx.includes('Live testnet KatRunes')&&!idx.includes('RTBNXH•GENESIS')],
 ['runes volume honest',idx.includes('NOT LISTED')&&idx.includes('No prices or volumes are invented')],
 ['marketplace new cards live',idx.includes('mk-newrow')&&idx.includes('Floor: NOT LISTED')&&idx.includes('id="mk-live-new"')&&!idx.includes('placeholder art')],
 ['marketplace rankings subtabs',idx.includes('data-mksub="rankings"')&&idx.includes('data-mksub="new"')&&idx.includes('data-mksub="names"')],
 ['marketplace rankings live listings',idx.includes('id="mk-live-rankings"')&&idx.includes('Live listings connecting')],
 ['kat markets live listings honest',idx.includes('id="kmkt"')&&idx.includes('/markets/listings?status=active')&&idx.includes('1.5% buyer side')&&idx.includes('testnet coins have no value')],
 ['katlas trading plots citizens categories + list surfaces + warnings (2026-12-26)',idx.includes('["plot","Plots"]')&&idx.includes('["citizen","Citizens"]')&&idx.includes('KATLAS Plots collection')&&idx.includes('KATLAS Citizens collection')&&idx.includes('classifyKatlasContent')&&idx.includes('Everything built on this plot goes with it')&&idx.includes('Citizens are avatars')&&idx.includes('gotoMarketList')&&idx.includes('List form prefilled with the character claim inscription')&&idx.includes('List form prefilled with the claim inscription for Plot')],
 ['kat markets declutter sticky tabs grid show-more',idx.includes('.kmkt-cards{display:grid')&&idx.includes('.kmkt-chips{display:flex')&&idx.includes('position:sticky')&&idx.includes('kmkt-tab')&&idx.includes('role","tablist')&&idx.includes('Show more listings')&&idx.includes('Showing ')&&idx.includes('PAGE_SIZE=24')&&idx.includes('more.id="kmkt-more"')],
 ['kat markets signMarketPsbt reconciled',idx.includes('signMarketPsbt')&&idx.includes('dummy-placeholder')&&idx.includes('sellerSigHex')&&idx.includes('/markets/list')&&idx.includes('/markets/cancel')&&idx.includes('/api/tx/broadcast')&&idx.includes('tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj')],
 ['marketplace fees retained',idx.includes('1.5% buyer side')&&idx.includes('Etch 0.001 KAT')&&idx.includes('live on testnet')],
 ['marketplace no fake data',idx.includes('honest empty')&&!idx.includes('Placeholder rows')],
 ['katordinals rankings honest empty',idx.includes('KATORDINALS Markets')&&idx.includes('live-insc-ord')&&idx.includes('Floor/volume UNKNOWN')],
 ['katordinals merge subtabs no inscriptions tab',(()=>{const o=idx.slice(idx.indexOf('id="panel-ordinals"'),idx.indexOf('id="panel-runes"'));return !idx.includes('id="panel-inscriptions"')&&!idx.includes('["inscriptions","Inscriptions"]')&&!idx.includes('data-more-nav="inscriptions"')&&idx.includes('["ordinals","KATORDINALS"]')&&['market','indexer','create','lookup'].every(v=>o.includes('data-koview="'+v+'"')&&o.includes('id="ko-view-'+v+'"'))&&o.includes('id="ko-banner"')&&o.includes('id="ko-stats"')&&o.includes('live-insc-list')&&o.includes('insc-live-count')&&o.includes('FORGE \u00b7 CREATOR')&&o.includes('NEXUS \u00b7 CONNECTOR')&&idx.includes('__katKoSub')&&idx.includes('koUnnest')&&idx.includes('ko-ix-state')&&idx.includes('KATORDINALS Indexer: ')&&idx.includes('koSub=koSubs.indexOf(lionPart)>=0?lionPart:"indexer"');})()],
 ['market actions live',idx.includes('data-live-action="activity"')&&idx.includes('data-live-action="apply"')&&idx.includes('/markets/trades')],
 ['market 8ie8ie naming',idx.includes('8IE8IE Engine')&&!idx.includes('A.I.E.')],
 ['market no copied brand refs',!idx.toLowerCase().replace(/unisat\.space/g,'').includes('unisat')],
 ['indexer katordinals beta header',idx.includes('KATORDINALS<sup>beta</sup>')&&idx.includes('ix-icons')],
 ['indexer icon row routes tabs',['explorer','ordinals','runes','mempool','marketplace','overview'].every(t=>idx.includes('data-goto="'+t+'"'))],
 ['indexer social github discord',idx.includes('https://github.com/RTBNXH/KAT-Five-Guardians')&&idx.includes('Discord: DeWaynBlaze')],
 ['indexer wide light search',idx.includes('ix-search')&&idx.includes('Search inscription ID, Katoshi, rune, or address')],
 ['indexer latest inscriptions grid',idx.includes('Latest Inscriptions')&&idx.includes('ix-grid')&&idx.includes('grid-template-columns:repeat(4,1fr)')],
 ['indexer local builds section removed',!idx.includes('Local builds &amp; placeholder art')&&idx.includes('live-insc-list')&&idx.includes('Latest Inscriptions')],
 ['indexer no fake size tiles',!idx.includes('16kB')&&idx.includes('65 KB')],
 ['indexer guardian katordi emblem tiles',idx.includes('Five Guardians viewer')&&idx.includes('Katordi fusion')&&idx.includes('KAT emblem')],
 ['indexer live inscriptions honest',idx.includes('"/inscriptions"')&&idx.includes('honest empty')&&idx.includes('Live tiles below come from the gateway indexer')&&(!gwOrigin||idx.includes("img-src 'self' data: blob: "+gwOrigin+';'))],
 ['indexer empty placeholder tiles removed',!idx.includes('ix-tile empty')],
 ['katrunes asset selector + katoshi display',idx.includes('id="kw-asset-selector"')&&idx.includes('data-kw-asset-sel="runes"')&&idx.includes('Domains .kat/.kom/.rom/.8ie')&&idx.includes('["runes","KATRUNES"]')&&!idx.includes('["runes","Runes"]')&&idx.includes('KATRUNES on KAT Testnet')&&idx.includes('KatRune forging (etching)')&&idx.includes('KATRUNES')&&idx.includes('KatRune Markets')&&idx.includes('Katoshi/vB')&&!idx.includes('KAT/vB')&&idx.includes('Ordinals/Runes NOT INDEXED on Bitcoin')&&idx.includes('/runes')&&idx.includes('runeBalances')],
 ['runes latest indexer section',idx.includes('Latest KATRUNES')&&idx.includes('KATRUNES<sup>beta</sup>')&&idx.includes('ix-rune-tile')],
 ['runes indexer live only',!idx.includes('RTBNXH•GENESIS')&&!idx.includes('regtest proof')&&idx.includes('etched live on KAT testnet')],
 ['runes latest live tiles rows sorted fields',idx.includes('id="live-rune-tiles"')&&idx.includes('id="live-runes-note"')&&idx.includes('sortLatest')&&idx.includes('etching txid')&&idx.includes('rune number')&&idx.includes('latest first')],
 ['inscriptions number id detail live',idx.includes('inscriptionNumber')&&idx.includes('inscription number')&&idx.includes('detail-live-id')&&idx.includes('__katLiveDetail')&&idx.includes('Inscription ID: ')],
 ['indexer nexus strip',idx.includes('NEXUS INDEXER')&&idx.includes('not consensus security')],
 ['indexer no copied brand refs',!idx.toLowerCase().includes('ordinals.com')],
 ['lions home hero strip',(()=>{const p=idx.slice(idx.indexOf('id="panel-overview"'),idx.indexOf('id="panel-explorer"'));
   return p.includes('lion-strip')&&['FORGE','SENTINEL','PULSE','NEXUS','SOVEREIGN'].every(n=>p.includes('<b>'+n+'</b>'))
   &&p.includes('data-goto="guardians"')&&p.includes('final 3D pending');})()],
 ['lions metadata colors parts',idx.includes('--lion:#9E6633')&&idx.includes('--glow:#FF801A')
   &&idx.includes('--lion:#212129')&&idx.includes('--glow:#FFCC40')
   &&idx.includes('RIGHT ARM')&&idx.includes('HIPS &amp; LEGS')||idx.includes('HIPS LEGS')],
 ['fierce lion icons embedded once, faces tagged, letters hidden',
   ['forge','sentinel','pulse','nexus','sovereign'].every(id=>
     (idx.match(new RegExp('--lion-icon-'+id+':url\\(data:image/webp;base64,','g'))||[]).length===1
     &&idx.includes('--lion-icon:var(--lion-icon-'+id+')'))
   &&(idx.match(/--lion-icon:var\(--lion-icon-/g)||[]).length>=30
   &&idx.includes('.lion-face{background-image:var(--lion-icon)')
   &&idx.includes('.lion-face .lion-mane,.lion-face .lion-head{display:none}')
   &&idx.includes('fierce generated icons in metadata colors')],
 ['lions presence explorer sovereign',(()=>{const p=idx.slice(idx.indexOf('id="panel-explorer"'),idx.indexOf('id="panel-mempool"'));
   return p.includes('g-presence')&&p.includes('SOVEREIGN');})()],
 ['lions presence mempool sentinel',(()=>{const p=idx.slice(idx.indexOf('id="panel-mempool"'),idx.indexOf('id="panel-ordinals"'));
   return p.includes('g-presence')&&p.includes('SENTINEL');})()],
 ['lions presence indexers nexus',(()=>{const o=idx.slice(idx.indexOf('id="panel-ordinals"'),idx.indexOf('id="panel-runes"'));
   const r=idx.slice(idx.indexOf('id="panel-runes"'),idx.indexOf('id="panel-forge"'));
   return [o,r].every(p=>p.includes('g-presence')&&p.includes('NEXUS'));})()],
 ['lions presence forge inscriptions',(()=>{const f=idx.slice(idx.indexOf('id="panel-forge"'),idx.indexOf('id="panel-marketplace"'));
   const i=idx.slice(idx.indexOf('id="panel-ordinals"'),idx.indexOf('id="panel-runes"'));
   return f.includes('g-presence')&&f.includes('FORGE')&&i.includes('FORGE');})()],
 ['lions presence pulse overview command',(()=>{const o=idx.slice(idx.indexOf('id="panel-overview"'),idx.indexOf('id="panel-explorer"'));
   const c=idx.slice(idx.indexOf('id="km-sub-command"'));
   return o.includes('PULSE')&&c.includes('g-presence')&&c.includes('PULSE');})()],
 ['guardians native viewer + fullscreen prototype link',idx.includes('BEGIN GENERATED GUARDIANS NATIVE LION VIEWER')
   &&idx.includes('id="g-viewer"')&&idx.includes('data-lion-viewer="guardians"')
   &&idx.includes('href="prototype-v2.1.html?focus=forge"')
   &&existsSync(new URL('./prototype-v2.1.html',import.meta.url))],
 ['native viewer controls fuse reverse slider status chips',
   (idx.match(/class="btn hot" data-lv="fuse"/g)||[]).length===3
   &&(idx.match(/class="btn" data-lv="reverse"/g)||[]).length===3
   &&(idx.match(/type="range" data-lv="slider"/g)||[]).length===3
   &&(idx.match(/class="lv-status" data-lv="status"/g)||[]).length===3
   &&(idx.match(/data-lv-lion="/g)||[]).length===15
   &&idx.includes('Fuse into Katordi')&&idx.includes('KATORDI PREVIEW — NOT EARNED')&&idx.includes('KATORDI ACTIVE (EARNED)')
   &&idx.includes('__lionViewerFocus')&&idx.includes('Native 2D viewer')],
 ['guardians selectable lion breakdown',(()=>{const p=idx.slice(idx.indexOf('id="km-sub-guardians"'),idx.indexOf('id="km-sub-command"'));
   return ['forge','sentinel','pulse','nexus','sovereign'].every(id=>p.includes('data-lion-select="'+id+'"'))
   &&p.includes('id="g-detail"')&&p.includes('aria-live="polite"')
   &&p.includes('Tap a lion for its full breakdown');})()],
 ['guardians detail metadata fields',idx.includes('Structure Build')&&idx.includes('Aegis Barrier')
   &&idx.includes('Pulse Wave')&&idx.includes('Link Tether')&&idx.includes('Command Aura')
   &&idx.includes('SHL_R')&&idx.includes('SHL_L')&&idx.includes('DOCK WINDOW')
   &&idx.includes('PROTOCOL IT RUNS')&&idx.includes('Inscription-ready')
   &&idx.includes('NOT inscribed (inscription_id null)')
   &&idx.includes('Pending — final 3D model by DeWayn')],
 ['guardians detail protocol buttons',idx.includes('Open Forge — etch / inscribe')
   &&idx.includes('Open Mempool')&&idx.includes('Open Overview — heartbeat')
   &&idx.includes('Open Command Center')&&idx.includes('Open Indexer — KATORDINALS')
   &&idx.includes('Open Indexer — KATRUNES')&&idx.includes('Open Explorer — command')
   &&idx.includes('Focus in viewer')],
 ['guardians chosen-lion action row',idx.includes('g-actions')&&idx.includes('data-lion-action')
   &&idx.includes('"Marketplace collectible"')&&idx.includes('"Inscription slot"')
   &&idx.includes('protocol:[["forge"')&&idx.includes('protocol:[["mempool"')
   &&idx.includes('protocol:[["overview"')&&idx.includes('["command","Open Command Center"]')
   &&idx.includes('protocol:[["ordinals"')&&idx.includes('["runes","Open Indexer — KATRUNES"]')
   &&idx.includes('protocol:[["explorer"')],
 ['guardians function line prominent',idx.includes('g-function')&&idx.includes('WHAT "+L.name+" IS')
   &&['FORGE creates','SENTINEL protects','PULSE is the heartbeat','NEXUS connects','SOVEREIGN leads'].every(t=>idx.includes(t))],
 ['lion collectible slot deep-link attrs',(()=>{const m=idx.slice(idx.indexOf('id="panel-marketplace"'),idx.indexOf('id="panel-kingdom"'));
   const i=idx.slice(idx.indexOf('id="panel-ordinals"'),idx.indexOf('id="panel-runes"'));
   return ['forge','sentinel','pulse','nexus','sovereign'].every(id=>
     m.includes('data-collectible="'+id+'"')&&i.includes('data-inscription-slot="'+id+'"'));})()],
 ['lion highlight hash routing',idx.includes('lion-highlight')&&idx.includes('__highlightLion')
   &&idx.includes('"#"+panel+"/"+id')&&idx.includes('#(marketplace|ordinals|inscriptions)')
   &&idx.includes('scrollIntoView({block:"center"')&&idx.includes('aria-current')],
 ['lions deep-link preselect',(()=>{const home=idx.slice(idx.indexOf('id="panel-overview"'),idx.indexOf('id="panel-explorer"'));
   return ['forge','sentinel','pulse','nexus','sovereign'].every(id=>home.includes('data-lion="'+id+'"'))
   &&(idx.match(/data-lion="/g)||[]).length>=19
   &&idx.includes('"#guardians/"+id')&&idx.includes('__lionViewerFocus');})()],
 ['guardians viewer touch guidance',(()=>{const p=idx.slice(idx.indexOf('id="km-sub-guardians"'),idx.indexOf('id="km-sub-command"'));
   return p.includes('tap a lion (or its chip) to select it')&&p.includes('drag to rotate the ring')
   &&p.includes('Fuse into Katordi')&&p.includes('highlights it in the viewer')
   &&p.includes('id="g-viewer"')&&p.includes('id="g-viewer-link"')
   &&p.includes('class="lv-canvas"');})()],
['marketplace five lion collectibles',(()=>{const p=idx.slice(idx.indexOf('id="panel-marketplace"'),idx.indexOf('id="panel-kingdom"'));
   return p.includes('Five Lions — collectibles')&&(p.match(/INSCRIPTION-READY/g)||[]).length>=5
   &&(p.match(/NOT INSCRIBED/g)||[]).length>=5&&(p.match(/FLOOR: NOT LISTED/g)||[]).length>=5
   &&(p.match(/FINAL 3D: PENDING/g)||[]).length>=5;})()],
 ['katordinals per-lion slots',(()=>{const p=idx.slice(idx.indexOf('id="panel-ordinals"'),idx.indexOf('id="panel-runes"'));
   return p.includes('Five Lions — inscription')&&['slot: forge','slot: sentinel','slot: pulse','slot: nexus','slot: sovereign'].every(s=>p.includes(s))
   &&p.includes('inscription_id is null');})()],
 ['lions strip mobile neat',idx.includes('container-type:inline-size')
   &&idx.includes('grid-template-columns:repeat(5,minmax(0,1fr))')
   &&idx.includes('white-space:nowrap;font-size:clamp(7.5px,2.6cqw,12px)')
   &&idx.includes('.lion-card::before')],
 ['lions collectible grid neat',idx.includes('.lion-tags{display:grid;grid-template-columns:1fr 1fr')
   &&idx.includes('.lion-collect .lion-card:last-child{grid-column:span 2}')],
 ['home guardians main representation',(()=>{const p=idx.slice(idx.indexOf('id="panel-overview"'),idx.indexOf('id="panel-explorer"'));
   return p.includes('class="home-guardians"')&&p.includes('THE MAIN REPRESENTATION')
   &&p.includes('Five Guardians <span>· Katordi</span>')
   &&p.indexOf('class="lion-strip"')<p.indexOf('class="home-guardians"')
   &&p.indexOf('class="home-guardians"')<p.indexOf('class="hm-stats"');})()],
 ['home guardians native viewer compact',(()=>{const p=idx.slice(idx.indexOf('id="panel-overview"'),idx.indexOf('id="panel-explorer"'));
   return p.includes('data-lion-viewer="home"')&&p.includes('class="lion-viewer lv-home"')
   &&p.includes('BEGIN GENERATED HOME NATIVE LION VIEWER')
   &&idx.includes('.lion-viewer.lv-home .lv-canvas{height:min(46vh,430px)')
   &&existsSync(new URL('./prototype-v2.1.html',import.meta.url));})()],
['home guardians open button hint honest label',(()=>{const p=idx.slice(idx.indexOf('id="panel-overview"'),idx.indexOf('id="panel-explorer"'));
   return p.includes('data-goto="guardians">Open Guardians</button>')
   &&p.includes('tap a lion to select it')&&p.includes('drag to rotate the ring')
   &&p.includes('generated lions until DeWayn')&&p.includes('GENERATED ART · FINAL 3D PENDING');})()],
 ['detail tiles cards clickable',(()=>{const ids=['five-guardians-viewer','katordi-fusion','kat-emblem','lion-forge','lion-sentinel','lion-pulse','lion-nexus','lion-sovereign'];
   return ids.every(id=>idx.includes('data-detail-id="'+id+'"'))&&(idx.match(/data-detail-id=/g)||[]).length>=12;})()],
 ['detail generated overlay routes',idx.includes('BEGIN GENERATED INSCRIPTION RUNE DETAIL')
   &&idx.includes('id="detail-overlay"')&&idx.includes('id="detail-full"')
   &&idx.includes('(ordinals|inscriptions|runes|marketplace)')&&idx.includes('/detail/')
   &&idx.includes('preview|content')&&idx.includes('Back to index')],
 ['detail ordinals layout fields',idx.includes('KATORDINALS')&&idx.includes('detail-title')
   &&['parents','metadata','address','value','Katoshi name','content length','content type','timestamp','height','fee','reveal transaction','location','output','offset'].every(t=>idx.includes('"'+t+'"'))],
 ['detail honest not-inscribed data',idx.includes('NOT INSCRIBED')&&idx.includes('inscription_id')
   &&idx.includes('4,529 bytes')&&!idx.includes('RTBNXH•GENESIS')
   &&!idx.includes('regtest proof')&&idx.includes('__katLiveSearch')],
 ['detail preview content real gateway links',idx.includes('"Preview"')
   &&idx.includes('Content / Raw')&&!idx.includes('recursiveUrl')
   &&!idx.includes('content_url:')&&!idx.includes('"Aa"')
   &&idx.includes('lgUrl.replace("/content/","/preview/")')
   &&!idx.includes('\"button\",\"detail-link\",\"link\"')],
 ['detail preview content fullscreen',idx.includes('detail-full-art')&&idx.includes('detail-content')
   &&idx.includes('rendered artwork preview')&&idx.includes('live content from gateway /content')
   &&idx.includes('ETCHED ON KAT TESTNET')&&idx.includes('INSCRIBED ON KAT TESTNET')
   &&idx.includes('__katOpenRune')&&idx.includes('__katOpenInsc')
   &&idx.includes('image/svg+xml')&&idx.includes('data-detail-view')],
 ['detail safe dom no innerhtml',(()=>{const d=idx.slice(idx.indexOf('BEGIN GENERATED INSCRIPTION RUNE DETAIL JS'));
   return d.includes('createElement')&&d.includes('textContent')&&!d.includes('innerHTML');})()],
 ['security csp lockdown',exactConnectSrc&&!/connect-src 'self' https:(?:\s|;)/.test(idx)&&idx.includes("object-src 'none'")&&idx.includes("form-action 'self'")&&idx.includes("frame-src 'self' blob: https://gateway.8ie8ieengine.xyz;")&&!idx.includes('allow-same-origin')&&idx.includes("base-uri 'none'")],
 ['security gateway private reject + omit',idx.includes('credentials:"omit"')&&idx.includes('referrerPolicy:"no-referrer"')&&idx.includes('192\\.168')],
 ['security no eval/write/trackers',!idx.includes('eval(')&&!idx.includes('document.write')&&!idx.includes('google-analytics')&&!idx.includes('gtag')],
 ['security no secrets',!/ghp_[A-Za-z0-9]|github_pat_|AKIA[0-9A-Z]{16}|-----BEGIN/.test(idx)],
 ['battle state visualizer generated',idx.includes('BEGIN GENERATED KAT BATTLE STATE')
   &&idx.includes('id="kat-battle"')&&idx.includes('KATORDI BATTLE STATE')
   &&idx.includes('data-kb-mode="auto"')&&idx.includes('finality locked design, not yet active')
   &&idx.includes('SENTINEL locked thresholds')&&idx.includes('manual override wins')],
 ['gateway polling stale demotion',idx.includes('/api/mempool?chain=markets')
   &&idx.includes('R.gateway="LIVE"')&&idx.includes('STALE')
   &&gwConfigOk&&idx.includes('credentials:"omit"')],
 ['explorer gateway wiring lookup+status',idx.includes('BEGIN GENERATED EXPLORER GATEWAY JS')
   &&idx.includes('__katGateway')&&idx.includes('"/block/"')&&idx.includes('"/tx/"')
   &&idx.includes('"/address/"')&&idx.includes('"/status"')&&idx.includes('"/block/0"')
   &&idx.includes('NOT FOUND on this chain')&&idx.includes('Indexer syncing')
   &&idx.includes('Gateway unreachable')&&idx.includes('ex-live-status')
   &&gwConfigOk&&!idx.includes('innerHTML')],
 ['audio svg generator forge',idx.includes('Generate audio SVG')
   &&idx.includes('kat-audio-svg/1')&&idx.includes('65 KB cap')
   &&idx.includes('Download .svg')&&idx.includes('Preview play')
   &&idx.includes('testnet signing authorized via FORGE')],
 ['kingdom ministry telemetry view',(()=>{const p=idx.slice(idx.indexOf('id="panel-kingdom"'));
   return idx.includes('BEGIN GENERATED KINGDOM MINISTRY TELEMETRY')
   &&idx.includes('["kingdom","Kingdom"]')
   &&['ARMORER','WARDEN','HERALD','SORCERESS','MONARCH'].every(m=>p.includes(m))
   &&p.includes('Telemetry')&&p.includes('id="km-mesh"')
   &&p.includes('connecting to live KAT testnet gateway')
   &&p.includes('Guardian consensus finality is a locked design, NOT YET ACTIVE')&&p.includes('Never treasury')
   &&p.includes('Princess: reserved, inactive');})()],
 ['guardians moved into kingdom subtab, top tab removed',
   !idx.includes('["guardians","Guardians"]')&&!idx.includes('id="panel-guardians"')
   &&!idx.includes('data-more-nav="guardians"')&&idx.includes('data-km-sub="guardians"')
   &&idx.includes('id="km-sub-guardians"')
   &&idx.indexOf('id="panel-kingdom"')<idx.indexOf('id="km-sub-guardians"')
   &&idx.indexOf('id="km-sub-guardians"')<idx.indexOf('id="km-sub-command"')
   &&idx.includes('id==="guardians"){kmSub="guardians"')],
 ['kingdom live fees treasury + coop formation',(()=>{const p=idx.slice(idx.indexOf('id="panel-kingdom"'));
   return p.includes('FORGE FEE RECIPIENT')&&p.includes('id="km-fee-recipient"')
   &&p.includes('id="km-market-counts"')&&p.includes('id="km-faucet-state"')
   &&p.includes('CO-OP FORMATION')&&p.includes('id="km-sync"')
   &&idx.includes('childhoodConcept:"COOP_FORMATION"')
   &&!p.includes('ARCHIVIST');})()],
 ['nexus sorceress magic mirror live',(()=>{const p=idx.slice(idx.indexOf('id="panel-kingdom"'));
   return p.includes('Magic Mirror')&&p.includes('id="km-mirror"')
   &&p.includes('id="km-proof"')&&p.includes('Indexer state: UNKNOWN')
   &&idx.includes('__katNexusMirror')&&idx.includes('__katCoopSync')
   &&idx.includes('nexus:sorceress');})()],
 ['sovereign gateway link live visual',(()=>{const p=idx.slice(idx.indexOf('id="panel-kingdom"'));
   return p.includes('Gateway Link')&&p.includes('id="km-bridge"')
   &&p.includes('id="km-bridge-status"')&&p.includes('Gateway link: UNKNOWN')
   &&idx.includes('__katLiveState')&&idx.includes('finality locked design, not yet active');})()],
 ['live sweep no stale copy anywhere',idx.includes('BEGIN GENERATED LIVE SWEEP JS')
   &&idx.includes('__katLiveSweep')&&idx.includes('__katLiveSearch')
   &&!idx.includes('regtest proof')&&!idxNoGuardianEngine.includes('NOT_AUTHORIZED')
   &&!idx.includes('relay.invalid')&&!idx.includes('no public gateway')
   &&!idx.includes('Placeholder rows')&&!idx.includes('placeholder art')
   &&!idx.includes('READ-ONLY SIMULATION')&&!idx.includes('SIMULATION — dev only')],
 ['katordinals wallet wiring request-only',idx.includes('BEGIN GENERATED KATORDINALS WALLET')
   &&idx.includes('id="kw"')&&idx.includes('window.cat')&&idx.includes('window.katordinals')
   &&idx.includes('isKatordinalsWallet')&&idx.includes('__katordinalsPresent')
   &&idx.includes('katordinals#initialized')&&idx.includes('Install or sideload')
   &&idx.includes('RELAY_NOT_CONFIGURED')&&idx.includes('MAINNET_REJECTED')
   &&idx.includes('id="kw-testnet-banner"')&&idx.includes('TESTNET · KAT Testnet (kat:testnet) locked')
   &&idx.includes('<option value="kat:testnet" selected>')&&!idx.includes('<option value="kat:regtest"')
   &&!idx.includes('kat:regtest')&&idx.includes('createWebWalletFromMnemonic')&&idx.includes('encryptWebVault')&&idx.includes('kw-web-create')&&idx.includes('kw-web-import')&&idx.includes('kw-web-unlock')&&idx.includes('signWebForge')&&idx.includes('never transmitted')&&idx.includes('Wallet Portfolio')
   &&idx.includes('Kill switch')&&idx.includes('seed/private key stays in this browser')
   &&idx.includes('__katordinalsConnect')&&idx.includes('NEXUS_TREASURY_SYNC_BREAK')
   &&idx.includes('UNAUTHORIZED')
   &&!idx.includes('Wallet connection: UNAVAILABLE / NOT_AUTHORIZED')],
 ['wallet prompt kat_signPsbt only no personal_sign',idx.includes('kat_signPsbt')
   &&idx.includes('Permissions: kat_signPsbt')&&!idx.includes('personal_sign')
   &&!idx.includes('kat_sign'+'Message')&&!idx.includes('kat_sign'+'Transaction')],
 ['more menu routing hotfix layering',/#more-menu\{[^}]*position:fixed[^}]*z-index:8600/.test(idx)
   &&/#faucet\{[^}]*position:fixed[^}]*z-index:8600/.test(idx)
   &&/#more-menu\[hidden\]\{display:none\}/.test(idx)
   &&/#faucet\[hidden\]\{display:none\}/.test(idx)
   &&idx.includes('id="nav-more" aria-haspopup="true" aria-expanded="false" aria-controls="more-menu"')
   &&idx.includes('id="faucet-close"')&&idx.includes('touch-action:manipulation')
   &&/bottom:calc\(76px/.test(idx)],
 ['multichain inventory More full-view read-only',idx.includes('id="inventory"')&&idx.includes('id="inventory-link"')
   &&idx.indexOf('id="more-menu"')<idx.indexOf('id="inventory-link"')
   &&idx.includes('Multi-Chain Inventory')&&idx.includes('READ-ONLY · ZERO SIGNING')
   &&['kat','bitcoin','litecoin','fractal','dogecoin','tezos','robinhood'].every(c=>idx.includes('data-inv-chain="'+c+'"'))
   &&idx.includes('Robinhood Chain (EXPLORATION ONLY)')&&idx.includes('NFT collections · not deployed')
   &&idx.includes('Balance: UNKNOWN')&&idx.includes('worker-src blob:')
   &&/#inventory\{[^}]*position:fixed[^}]*inset:0[^}]*z-index:8700/.test(idx)
   &&/#inventory\[hidden\]\{display:none\}/.test(idx)
   &&idx.includes('__katInventory')&&idx.includes('READ_ONLY_NO_SIGNING')],
 ['gateway trust multi-gateway cross-check label + status',(idx.match(/id="gw-trust"/g)||[]).length===1
   &&idx.indexOf('</header>')<idx.indexOf('id="gw-trust"')
   &&idx.indexOf('id="gw-trust"')<idx.indexOf('<nav class="tabs"')
   &&idx.includes('MULTI-GATEWAY CROSS-CHECK')&&idx.includes('DEGRADED PARITY')
   &&idx.includes('gateway-failover.js')&&idx.includes('assertCanBuyBroadcast')
   &&idx.includes('id="gw-trust-cross"')&&idx.includes('__katGatewayTrust')
   &&idx.includes('id="gw-trust-btn"')&&idx.includes('ⓘ Data Trust · Multi-Gateway Cross-Check')
   &&idx.includes('id="gw-trust-modal"')&&idx.includes('id="gw-trust-close"')
   &&idx.includes('id="gw-trust-status"')&&idx.includes('__katTrustBubble')
   &&idx.includes('independentCrossCheck:!!(fo&&fo.crossChecked)')
   &&!idx.includes('cross-checked and verified')],
 ['browser wallet interaction onboarding sheets send stages',idx.includes('Welcome to KATORDINALS')&&idx.includes('Get Started')&&idx.includes('Create new HD Wallet')&&idx.includes('data-kwo-panel="1"')&&idx.includes('Press and hold to reveal')&&idx.includes('Tap the words in the exact order')&&idx.includes('kw-verify-tray')&&idx.includes('Recommended')&&idx.includes('Not supported in browser wallet yet')&&idx.includes('data-kw-sheet="network"')&&idx.includes('data-kw-sheet="account"')&&idx.includes('data-kw-sheet="address"')&&idx.includes('KAT Mainnet')&&idx.includes('NOT LIVE — Phase 2 gate')&&idx.includes('Bitcoin Testnet')&&idx.includes('NOT CONFIGURED')&&idx.includes('kwd-sheet')&&idx.includes('Address copied')&&idx.includes('data-send-stage="success"')&&idx.includes('kw-send-success')&&idx.includes('prefers-reduced-motion')&&!idx.includes('Copy to clipboard')],
 ['browser wallet HD gold-card redesign + protected info + asset tabs',idx.includes('HD Wallet #1')&&idx.includes('KAT Testnet ▾')&&idx.includes('Account 1')&&idx.includes('TOTAL BALANCE · TESTNET · NO VALUE')&&idx.includes('id="kw-avail"')&&idx.includes('id="kw-unavail"')&&idx.includes('id="kw-protected-open"')&&idx.includes('never silently spend or sweep')&&idx.includes('data-kw-drawer-tab="inscriptions">KATORDINALS')&&idx.includes('data-kw-filter="assets"')&&idx.includes('id="kw-utxo-badge"')&&idx.includes('kw-view-settings')&&idx.includes('kw-nav-explore')&&idx.includes('showView')&&!idx.includes('Wallet Portfolio</h3>')],
 ['send mechanics recipient max fees review pending receive history',idx.includes('placeholder="tkat1p… or name.kat"')&&idx.includes('id="kw-send-paste"')&&idx.includes('id="kw-send-scan"')&&idx.includes('Scan QR unavailable')&&idx.includes('bech32m checksum failed')&&idx.includes('Wrong network — kat1 is KAT mainnet')&&idx.includes('Self-send')&&idx.includes('/domain/')&&idx.includes('id="kw-send-max"')&&idx.includes('MAX recalculates if fee changes')&&idx.includes('data-kw-fee="slow"')&&idx.includes('data-kw-fee="avg"')&&idx.includes('data-kw-fee="fast"')&&idx.includes('data-kw-fee="custom"')&&idx.includes('Custom network fee')&&idx.includes('EXTREME fee')&&idx.includes('estimate, not a guarantee')&&idx.includes('id="kw-send-review-box"')&&idx.includes('Service fee: 0 Katoshi')&&idx.includes('Total debit:')&&idx.includes('Remaining available after send:')&&idx.includes('cannot be reversed or cancelled')&&idx.includes('Broadcast UNCERTAIN')&&idx.includes('Pending — broadcast to mempool, NOT confirmed yet')&&idx.includes('id="kw-receive-qr"')&&idx.includes('id="kw-receive-share"')&&idx.includes('Only send')&&idx.includes('HISTORY · ')&&idx.includes('counterparty UNKNOWN')&&idx.includes('kat_pending_sends')&&!idx.includes('✓ Success — broadcast to mempool')],
 ['kat domains indexer subtab cards fullscreen sandboxed viewer hide',idx.includes('data-kd-sub="claim"')&&idx.includes('data-kd-sub="mine"')&&idx.includes('data-kd-sub="indexer"')&&idx.includes('data-kd-sub="all"')&&idx.includes('data-kd-panel="indexer"')&&idx.includes('id="kd-idx-search"')&&idx.includes('data-kd-filter="websites"')&&idx.includes('data-kd-filter="nosite"')&&idx.includes('id="kd-idx-sort"')&&idx.includes('id="kd-idx-grid"')&&idx.includes('function loadIndexer')&&idx.includes('function renderIndexer')&&idx.includes('function indexerFilter')&&idx.includes('/domains?limit=100')&&idx.includes('domainsTruncated')&&idx.includes('id="kd-viewer"')&&idx.includes('id="kd-v-full"')&&idx.includes('requestFullscreen')&&idx.includes('function openViewer')&&idx.includes('function closeViewer')&&idx.includes("camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; usb 'none'")&&idx.includes('kat_domain_hidden')&&idx.includes('Hide domain')&&idx.includes('NO WEBSITE YET')&&idx.includes('killahaudio.kat is not indexed')&&idx.includes('#domains/indexer')===false&&idx.includes('kd-thumb iframe')&&idx.includes('pointer-events:none')&&!idx.includes('allow-same-origin')&&!idx.includes('allow-popups')&&!idx.includes('allow-forms')&&!idx.includes('allow-downloads')&&!idx.includes('allow-modals')],
 ['kat domains publish wizard detail tabs exact preview QR open draft',idx.includes('id="kd-publish-wizard"')&&idx.includes('Step 1 — Choose your single-file website')&&idx.includes('Step 2 — Preview exact size')&&idx.includes('Step 3 — Fee, permanence, publish')&&idx.includes('id="kd-site-update">PUBLISH WEBSITE')&&!idx.includes('id="kd-site-update" disabled')&&idx.includes('function publishWebsite')&&idx.includes('NO WEBSITE FILE')&&idx.includes('WRONG OWNER')&&idx.includes('kat_domain_site_draft')&&idx.includes('Save draft on this device')&&idx.includes('data-kd-detail-tab')&&idx.includes('Share / QR')&&idx.includes('data-kd-detail-panel')&&idx.includes('1280')&&idx.includes('390')&&idx.includes('844')&&idx.includes('.srcdoc=')&&idx.includes('shareUrl(full,true)')&&idx.includes('/open')&&idx.includes('Copy Open Website link')&&idx.includes('kd-publishbar')&&idx.includes('kd-preview-shell')&&!idx.includes('allow-same-origin')],
 ['kat domain site categories publish picker indexer chips wallet chip (2026-12-26)',idx.includes('id="kd-site-cat"')&&idx.includes('id="kd-idx-cats"')&&idx.includes('kd-dpub-cat')&&idx.includes('function siteCatLabel')&&idx.includes('function siteCat(')&&idx.includes('function categoryOf')&&idx.includes('data-kd-cat')&&idx.includes('All categories')&&idx.includes('Creator / Portfolio')&&idx.includes('Uncategorized')&&idx.includes('cat:siteCat()')&&idx.includes('Site category')&&idx.includes('No domains in this category yet')&&idx.includes('kd-badge cat')&&idx.includes('value="other" selected')],
 ['domain publish clarity guided prompts retry reveal recovery',idx.includes('Wallet prompt 1 of 2 — Commit: reserve website')&&idx.includes('Wallet prompt 2 of 2 — Reveal website')&&idx.includes('Domain website: ')&&!idx.includes('Rune: "+f.name')&&idx.includes('NOT a duplicate charge')&&idx.includes('HOW PUBLISHING WORKS — 2 wallet prompts, one guided flow')&&idx.includes('Commit pending/confirmed')&&idx.includes('Reveal approval (Prompt 2 of 2)')&&idx.includes('Website live')&&idx.includes('RETRY REVEAL ONLY — NO NEW 8 KAT/SIZE CHARGE')&&idx.includes('COMMIT_ALREADY_FUNDED_REVEAL_PENDING')&&idx.includes('kat_forge_recovery_v1')&&idx.includes('scanFundedCommit')&&idx.includes('FUNDED COMMIT FOUND on-chain')&&idx.includes('Abandon funded commit')&&idx.includes('BROADCAST_UNREACHABLE')&&idx.includes('classifyForgeError')&&!idx.includes('text-overflow:ellipsis;white-space:nowrap}.kd-checklist')],
 ['live mempool cubes',idx.includes('pollMempool')&&idx.includes('/api/mempool')&&idx.includes('NEXT BLOCK')&&idx.includes('Mempool empty')&&idx.includes('ancestor-feerate')],
 ['stale tip guard: 15s status poll, STALE label, repoll on return',idx.includes('STALE - last known h')&&idx.includes('schedStatus(15000)')&&idx.includes('pageshow')&&idx.includes('visibilitychange')&&idx.includes('last height stale/cleared')],
 ['no doom scroll layout',idx.includes('overflow:hidden')&&idx.includes('.panel[hidden]')],
 ['wallet KATLAS plots tab cards deep links (2026-12-26)',idx.includes('data-kw-drawer-tab="plots"')&&idx.includes('data-kw-filter="plots"')&&idx.includes('KATLAS PLOTS OWNED')&&idx.includes('function kwParseClaim')&&idx.includes('function ensurePlots')&&idx.includes('#katlas/plot/')&&idx.includes('View on map')&&idx.includes('Enter city here')&&idx.includes('List for sale')&&idx.includes('Claim inscription ')&&idx.includes('PENDING — claim unconfirmed, not owned yet')&&idx.includes('KATLAS plots live on KAT Testnet only')&&idx.includes('deepLink: deepLink')&&idx.includes('drawThumb: drawThumb')],
 ['KATLAS voxel character generator + wallet characters (2026-12-26)',idx.includes('id="ka-char-sec"')&&idx.includes('id="ka-char-gen"')&&idx.includes('id="ka-char-claim"')&&idx.includes('Claim this character')&&idx.includes('id="ka-char-pickers"')&&idx.includes('id="ka-char-view"')&&idx.includes('id="ka-char-portrait"')&&idx.includes('id="ka-br-tab-characters"')&&idx.includes('CHAR_COMBINATIONS')&&idx.includes('buildCharRegistry')&&idx.includes('charSpecStatus')&&idx.includes('katlas_parse_v4')&&idx.includes('data-kw-drawer-tab="characters"')&&idx.includes('data-kw-filter="characters"')&&idx.includes('KATLAS CHARACTERS OWNED')&&idx.includes('function kwParseCharacter')&&idx.includes('function ensureCharacters')&&idx.includes('#katlas/character/')&&idx.includes('View in KATLAS')&&idx.includes('THE GATEKEEPER')&&idx.includes('generator-claimed citizens')&&!idx.includes('gwCharCard')&&!idx.includes('12 game-wave set')&&idx.includes('Protocol fee: NONE')&&idx.includes('avatarInfo')&&idx.includes('drawPortrait: drawCharPortrait')],
 ['KATLAS Citizens sub-tab + names + gear + renderer v2 (2026-12-26)',idx.includes('id="ka-subnav"')&&idx.includes('id="ka-nav-map"')&&idx.includes('id="ka-nav-citizens"')&&idx.includes('id="ka-nav-browse"')&&idx.includes('id="ka-group-map"')&&idx.includes('Generate your Citizen')&&idx.includes('id="ka-char-name"')&&idx.includes('id="ka-char-walk"')&&idx.includes('Walk preview')&&idx.includes('id="ka-citizens"')&&idx.includes('id="ka-citizens-count"')&&idx.includes('My Citizens')&&idx.includes('All Citizens')&&idx.includes('KATLAS Citizen')&&idx.includes('function showKaView')&&idx.includes('function renderCitizens')&&idx.includes('sentinel-visor')&&idx.includes('kat-cap-gold')&&idx.includes('gold-runners')&&idx.includes('genesis-hoodie')&&idx.includes('eclipse-coat')&&idx.includes('CHAR_COMBINATIONS')&&idx.includes('function kwCharName')&&idx.includes('katlas_wallet_chars_v3')],
 ['KATLAS map legibility (2026-12-26)',idx.includes('id="ka-legend"')&&idx.includes('id="ka-legend-counts"')&&idx.includes('id="ka-avail-only"')&&idx.includes('Available only')&&idx.includes('Unlocks from block')&&idx.includes('Next unlock: ring')&&idx.includes('function stateStyle')&&idx.includes('function paintCell')&&idx.includes('function nextRingInfo')&&idx.includes('function legendCounts')&&idx.includes('blue-grey hatch = locked')],
 ['KATLAS loud Citizens claim + bundled FORGE approvals + progress card (2026-12-26)',idx.includes('id="ka-char-out"')&&idx.includes('function charOut')&&idx.includes('WALLET NOT CONNECTED')&&idx.includes('claimWalletBlockReason')&&idx.includes('COMMIT_UNCONFIRMED_REVEAL_PENDING')&&idx.includes('startBundledWatcher')&&idx.includes('signedReveal')&&idx.includes('id="fg-flow-card"')||idx.includes('fg-flow-card')&&idx.includes('COMMIT_UNCONFIRMED_REVEAL_PENDING')&&idx.includes('startBundledWatcher')&&idx.includes('Welcome back')&&idx.includes('already approved')],
 ['KATLAS beginner guided plot claim (2026-12-26)',idx.includes('id="ka-guide-open"')&&idx.includes('id="ka-guide"')&&idx.includes('id="ka-guide-body"')&&idx.includes('Claim a Plot — guided, step by step')&&idx.includes('Pick for me')&&idx.includes('Choose from a list')&&idx.includes('Pick on the map')&&idx.includes('Show me another')&&idx.includes('This one — continue')&&idx.includes('Claim fee: 1 KAT')&&idx.includes('Writing it on the chain: ~')&&idx.includes('Network fee: ~')&&idx.includes('Total: ~')&&idx.includes('approve 2 times')&&idx.includes('Connect wallet')&&idx.includes('Get testnet KAT')&&idx.includes('Step 1 of 2 — reserving your plot…')&&idx.includes('Step 2 of 2 — putting your name on it…')&&idx.includes('Your claim is in line')&&idx.includes('is yours')&&idx.includes('See it in my wallet')&&idx.includes('Build on it')&&idx.includes('Enter the city here')&&idx.includes('Finish my claim')&&idx.includes('was just taken')&&idx.includes('guide: { open: openGuide')&&idx.includes('function guidePool')&&idx.includes('function guideEstimate')],
 ['KATLAS plot sharing: short link + QR + share card (2026-12-27)',idx.includes('.id = "ka-share-btn"')&&idx.includes('Share this plot')&&idx.includes('function plotShortUrl')&&idx.includes('/p/?')&&idx.includes('.id = "ka-share-card"')&&idx.includes('.id = "ka-share-link"')&&idx.includes('.id = "ka-share-qr"')&&idx.includes('.id = "ka-share-copy"')&&idx.includes('function drawPlotShareQr')&&idx.includes('__katQr')&&idx.includes('Copied ✓')&&idx.includes('Share card open for Plot')],
 ['domain short link d/ + Share panel QR carries it (2026-12-27)',idx.includes('function shortDomainUrl')&&idx.includes('/d/?')&&idx.includes('Copy short link')&&idx.includes('drawQr(qrBox,shortUrl)')],
 ['share shims p/ + d/ present in website + docs',existsSync(new URL('./p/index.html',import.meta.url))&&existsSync(new URL('./d/index.html',import.meta.url))&&existsSync(new URL('../docs/p/index.html',import.meta.url))&&existsSync(new URL('../docs/d/index.html',import.meta.url))],
 ['share shim p/ routes to the portal plot view',readFileSync(new URL('./p/index.html',import.meta.url),'utf8').includes('/#katlas/plot/')],
 ['KAT-2026-063 .kom/.rom/.8ie testnet-registry TLDs not ICANN/DNS',idx.includes('data-kd-ns="kom"')&&idx.includes('data-kd-ns="rom"')&&idx.includes('data-kd-ns="8ie"')&&idx.includes('value="kom"')&&idx.includes('value="8ie"')&&idx.includes('data-fgx-ns')&&idx.includes('KAT testnet registry only — not ICANN, not DNS')&&idx.includes('not a KAT testnet-registry namespace')&&(()=>{const d=readFileSync(new URL('./d/index.html',import.meta.url),'utf8');return d.includes('kom|rom|8ie')&&d.includes('not ICANN, not DNS')})()],
 ['share shim d/ routes to the portal domain view + carries the gateway deploy switch',(()=>{const d=readFileSync(new URL('./d/index.html',import.meta.url),'utf8');return d.includes('/#domain/')&&d.includes('/open')&&d.includes('VIA_SHARE_ENDPOINT')&&d.includes('gateway.8ie8ieengine.xyz/s/')})()],
];
let fail=0;for(const[n,ok]of checks){console.log((ok?'ok ':'FAIL ')+n);if(!ok)fail++}
process.exit(fail?1:0);
