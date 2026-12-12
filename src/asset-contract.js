// Replaceable lion asset contract. Placeholder procedural lions now; DeWayn's models swap in later.
export const ASSET_CONTRACT={version:1,format:'glTF/GLB (portal) or procedural (inscription)',
  requiredParts:['head','jaw','mane','legs','paws','tail','armor','signature'],
  attachmentPoints:{forge:'right-arm',sentinel:'left-arm',pulse:'torso',nexus:'hips-legs',sovereign:'head'},
  fields:['guardianId','modelRef','origin','scale','orientation','emissiveChannels','animations','fusionAttachment']};
export function validateAsset(a){
  const errors=[];if(!a||typeof a!=='object')return{valid:false,errors:['not an object']};
  for(const f of ASSET_CONTRACT.fields)if(!(f in a))errors.push('missing '+f);
  if(a.guardianId&&!ASSET_CONTRACT.attachmentPoints[a.guardianId])errors.push('unknown guardianId');
  if(a.fusionAttachment&&a.guardianId&&a.fusionAttachment!==ASSET_CONTRACT.attachmentPoints[a.guardianId])
    errors.push('fusionAttachment mismatch for '+a.guardianId);
  return{valid:errors.length===0,errors};}
export const placeholderAssets=Object.keys(ASSET_CONTRACT.attachmentPoints).map(id=>({
  guardianId:id,modelRef:'procedural-placeholder',origin:[0,0,0],scale:1,orientation:[0,0,0],
  emissiveChannels:['eyes','core'],animations:['idle','fusion-prep'],
  fusionAttachment:ASSET_CONTRACT.attachmentPoints[id],placeholder:true}));
