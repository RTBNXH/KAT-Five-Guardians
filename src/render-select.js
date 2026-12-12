// Capability-based renderer selection. Pure logic, testable without a browser.
export function selectRenderer(caps={}){
  if(caps.reducedMotion&&caps.preferStatic)return{tier:'A',reason:'reduced motion static dimensional'};
  if(caps.webgl2&&caps.maxTexture>=4096&&caps.babylonAvailable&&!caps.inscriptionContext)
    return{tier:'C',reason:'WebGL2 + Babylon available (portal)'};
  if(caps.webgl1||caps.webgl2)return{tier:'B',reason:'lightweight WebGL'};
  if(caps.canvas2d)return{tier:'A',reason:'dimensional Canvas fallback'};
  return{tier:'none',reason:'accessible status and controls only'};}
export function qualityFor(caps={}){
  if(caps.dpr>2.5||caps.viewportWidth<400)return'LOW';
  if(caps.webgl2&&caps.maxTexture>=8192)return'HIGH';
  return'BALANCED';}
export function detectCaps(win=globalThis){
  const caps={canvas2d:false,webgl1:false,webgl2:false,maxTexture:0,
    dpr:win.devicePixelRatio||1,viewportWidth:win.innerWidth||0,
    reducedMotion:!!(win.matchMedia&&win.matchMedia('(prefers-reduced-motion: reduce)').matches),
    babylonAvailable:typeof win.BABYLON!=='undefined',inscriptionContext:false};
  try{const c=win.document.createElement('canvas');caps.canvas2d=!!c.getContext('2d');
    const gl2=c.getContext('webgl2');if(gl2){caps.webgl2=true;caps.maxTexture=gl2.getParameter(gl2.MAX_TEXTURE_SIZE);}
    else{const gl=c.getContext('webgl');if(gl){caps.webgl1=true;caps.maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE);}}
  }catch(e){/* honest fallback */}
  return caps;}
