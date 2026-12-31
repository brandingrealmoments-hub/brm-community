'use strict';
/* Compare independently fetched, issued finalized observations. Agreement is
 * corroboration only: RPC providers may share infrastructure or lie together.
 * This module never authorizes signing, submission, or settlement.
 */
const crypto=require('node:crypto');
const {isIssuedFinalizedObservation}=require('./olympus-trusted-rpc-transaction-observation');
const issuedQuorums=new WeakSet();
function fail(reason){return Object.freeze({ok:false,reason,mode:'independent_finalized_rpc_quorum_audit_only',providerAuthenticityVerified:false,settlementAuthorized:false,broadcastAuthorized:false});}
function stable(value){
 if(value===null||typeof value!=='object')return value;
 if(Array.isArray(value))return value.map(stable);
 const out={};for(const key of Object.keys(value).sort())out[key]=stable(value[key]);return out;
}
function projection(o){
 return {
  signature:o.signature,slot:o.slot,blockTime:o.blockTime,transactionVersion:o.transactionVersion,
  accountKeyCount:o.accountKeyCount,feeLamports:o.feeLamports,
  innerInstructionGroupCount:o.innerInstructionGroupCount,
  observedInnerInstructionCount:o.observedInnerInstructionCount,
  logMessageCount:o.logMessageCount,
  preBalances:o.preBalances,postBalances:o.postBalances,
  preTokenBalances:o.preTokenBalances,postTokenBalances:o.postTokenBalances,
  resolvedInstructions:o.resolvedInstructions,semanticAudit:o.semanticAudit,
  jupiterEventObservation:o.jupiterEventObservation
 };
}
function verifyFinalizedObservationQuorum(observations,{minimumProviders=2}={}){
 if(!Number.isSafeInteger(minimumProviders)||minimumProviders<2||minimumProviders>5)return fail('minimum_provider_count_out_of_range');
 if(!Array.isArray(observations)||observations.length<minimumProviders||observations.length>5)return fail('insufficient_or_excessive_provider_observations');
 if(!observations.every(o=>isIssuedFinalizedObservation(o)&&o.ok===true&&o.mode==='trusted_rpc_transaction_observation_audit_only'&&o.provider?.commitment==='finalized'))return fail('issued_finalized_observations_required');
 const ids=observations.map(o=>o.provider?.id);
 if(ids.some(id=>typeof id!=='string'||!id.trim()||id!==id.trim()||Array.from(id).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)))return fail('canonical_rpc_provider_ids_required');
 if(new Set(ids).size!==ids.length)return fail('distinct_rpc_provider_ids_required');
 const first=JSON.stringify(stable(projection(observations[0])));
 for(let i=1;i<observations.length;i++){
  if(JSON.stringify(stable(projection(observations[i])))!==first)return fail('independent_rpc_observations_disagree');
 }
 const digest=crypto.createHash('sha256').update(first).digest('hex');
 const result=Object.freeze({
  ok:true,mode:'independent_finalized_rpc_quorum_audit_only',
  signature:observations[0].signature,slot:observations[0].slot,
  providerIds:Object.freeze([...ids]),providerCount:ids.length,
  agreedEvidenceDigestSha256:digest,
  primaryObservation:observations[0],
  independentProvidersAgreed:true,providerAuthenticityVerified:false,
  providerIndependenceCryptographicallyVerified:false,
  transactionEffectsFullyReconciled:false,customerApprovalVerified:false,
  settlementAuthorized:false,broadcastAuthorized:false,
  warning:'Independent configured RPC providers agreed on the compared finalized transaction evidence. Provider identity, infrastructure independence, response completeness and honesty are not cryptographically proven. Pass primaryObservation to the existing provenance-bound wallet-effect auditor; quorum agreement does not authorize settlement.'
 });
 issuedQuorums.add(result);
 return result;
}
function isIssuedFinalizedObservationQuorum(value){return !!value&&issuedQuorums.has(value)&&Object.isFrozen(value);}
module.exports={verifyFinalizedObservationQuorum,isIssuedFinalizedObservationQuorum};
