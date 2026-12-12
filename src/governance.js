// Royal governance layer. Off-chain operational hierarchy; NOT consensus, NOT legal governance.
// KAT = blockchain. Guardians = operational systems. Katordi = unified guardian form.
// King = Project Owner, ultimate authority, never merged into Katordi. Princess = reserved.
import {GUARDIANS} from './state.js';
export const GOVERNANCE=Object.freeze({
  chain:Object.freeze({id:'kat',name:'KAT',kind:'blockchain',renamedToKatordi:false}),
  king:Object.freeze({id:'king',title:'King',role:'Supreme Project Authority',person:'DeWayn',
    authority:'ultimate',isGuardian:false,isKatordi:false,canBeOverriddenBy:['princess','guardian','ai-agent','investor','automated-system'].reduce((o,k)=>(o[k]=false,o),{})}),
  princess:Object.freeze({id:'princess',title:'Princess',role:'Reserved Royal Governance Position',
    status:'RESERVED',assigned:false,active:false,person:null,tokensIssued:0,financialRights:null,
    decisionAuthority:null,adminAccount:null,isGuardian:false,isSixthGuardian:false,canOverrideKing:false,
    configurableLater:true,appointmentBy:'Project Owner only'}),
  coordinator:Object.freeze({id:'sovereign',isGuardian:true,replacesKing:false,scope:'coordination within the Five Guardians'}),
  katordi:Object.freeze({id:'katordi',kind:'unified guardian operational state',isChain:false,isKing:false,
    members:Object.freeze(GUARDIANS.map(g=>g.id))}),
  guardians:Object.freeze(GUARDIANS.map(g=>g.id)),
  reportingChain:Object.freeze(['five-guardians','sovereign-coordination','king-command-view']),
  enforcement:'off-chain operational process; not blockchain consensus'});
export function governanceInvariants(){
  const g=GOVERNANCE,p=g.princess;
  return{
    kingUltimate:g.king.authority==='ultimate'&&!Object.values(g.king.canBeOverriddenBy).some(Boolean),
    princessReservedInactive:p.status==='RESERVED'&&!p.assigned&&!p.active&&p.person===null,
    princessNoRights:p.tokensIssued===0&&p.financialRights===null&&p.decisionAuthority===null&&p.adminAccount===null,
    princessNotGuardian:!p.isGuardian&&!p.isSixthGuardian&&!g.guardians.includes('princess'),
    princessCannotOverrideKing:p.canOverrideKing===false,
    sovereignNotKing:g.coordinator.isGuardian&&g.coordinator.replacesKing===false&&g.coordinator.id!=='king',
    katordiNotKing:!g.katordi.isKing&&g.katordi.id!=='king',
    katNotRenamed:g.chain.name==='KAT'&&g.chain.renamedToKatordi===false&&!g.katordi.isChain,
    fiveGuardians:g.guardians.length===5,
    offChainNotConsensus:/not blockchain consensus/.test(g.enforcement)};}
export function allInvariantsHold(){return Object.values(governanceInvariants()).every(Boolean);}
// Future Princess configuration is a proposal object only; applying it requires Project Owner authorization
// outside this module. This function never assigns, issues, or activates anything.
export function princessConfigProposal(cfg={}){
  return{status:'PROPOSAL_ONLY',requiresAuthorization:'Project Owner',applied:false,
    proposed:{responsibilities:cfg.responsibilities??null,permissions:cfg.permissions??null,reward:cfg.reward??null},
    current:{...GOVERNANCE.princess}};}
