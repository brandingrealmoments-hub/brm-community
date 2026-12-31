'use strict';
/* Verify a provider-supplied finalized transaction response against the exact
 * cryptographically verified signed bytes. This is audit evidence only.
 * It does not authenticate the RPC provider, authorize settlement, or broadcast.
 */
const crypto=require('node:crypto');
const {VersionedTransaction}=require('@solana/web3.js');
const {isIssuedVerifiedSignedTransaction}=require('./olympus-signed-transaction-verification');
function fail(reason){return Object.freeze({ok:false,reason,finalizedChainEvidenceVerified:false,providerAuthenticityVerified:false,settlementAuthorized:false,broadcastAuthorized:false});}
function canonicalBase64(value){
 if(typeof value!=='string'||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))return null;
 const bytes=Buffer.from(value,'base64');
 return bytes.length>0&&bytes.length<=1232&&bytes.toString('base64')===value?bytes:null;
}
function verifyFinalizedTransactionObservation({verifiedTransaction,signedTransactionBase64,getTransactionResponse,signatureStatusesResponse,expectedClusterGenesisHash,observedClusterGenesisHash}={}){
 if(!isIssuedVerifiedSignedTransaction(verifiedTransaction))return fail('issued_cryptographic_verification_result_required');
 const expectedBytes=canonicalBase64(signedTransactionBase64);if(!expectedBytes)return fail('canonical_signed_transaction_base64_required');
 if(!expectedClusterGenesisHash||typeof expectedClusterGenesisHash!=='string'||observedClusterGenesisHash!==expectedClusterGenesisHash)return fail('cluster_genesis_hash_mismatch_or_missing');
 const txResult=getTransactionResponse?.result;
 if(!txResult||!Number.isSafeInteger(txResult.slot)||txResult.slot<0)return fail('get_transaction_result_and_slot_required');
 if(txResult.meta?.err!==null)return fail('transaction_execution_error_or_missing_meta');
 const encoded=txResult.transaction;
 if(!Array.isArray(encoded)||encoded.length!==2||encoded[1]!=='base64')return fail('get_transaction_must_use_base64_encoding');
 const returnedBytes=canonicalBase64(encoded[0]);if(!returnedBytes)return fail('rpc_transaction_base64_invalid');
 if(!returnedBytes.equals(expectedBytes))return fail('rpc_transaction_bytes_do_not_match_signed_transaction');
 let parsed;try{parsed=VersionedTransaction.deserialize(returnedBytes);}catch{return fail('rpc_transaction_deserialization_failed');}
 if(parsed.message.version!==0)return fail('version_0_transaction_required');
 if(parsed.signatures.length!==1)return fail('single_wallet_signature_required');
 const signatureStatuses=signatureStatusesResponse?.result?.value;
 if(!Array.isArray(signatureStatuses)||signatureStatuses.length!==1||!signatureStatuses[0])return fail('matching_signature_status_required');
 const status=signatureStatuses[0];
 if(status.confirmationStatus!=='finalized'||status.err!==null)return fail('signature_status_not_finalized_success');
 if(status.signature&&status.signature!==verifiedTransaction.signatureBase58)return fail('signature_status_signature_mismatch');
 if(status.slot!==txResult.slot)return fail('finalized_status_slot_mismatch');
 const digest=crypto.createHash('sha256').update(returnedBytes).digest('hex');
 const evidence=Object.freeze({
  signature:verifiedTransaction.signatureBase58,slot:txResult.slot,
  transactionDigestSha256:digest,messageDigestSha256:verifiedTransaction.messageDigestSha256,
  recentBlockhash:verifiedTransaction.recentBlockhash,executionError:null,
  feeLamports:Number.isSafeInteger(txResult.meta.fee)&&txResult.meta.fee>=0?txResult.meta.fee:null,
  preBalances:Array.isArray(txResult.meta.preBalances)?Object.freeze([...txResult.meta.preBalances]):null,
  postBalances:Array.isArray(txResult.meta.postBalances)?Object.freeze([...txResult.meta.postBalances]):null,
  tokenBalanceEvidencePresent:Array.isArray(txResult.meta.preTokenBalances)&&Array.isArray(txResult.meta.postTokenBalances),
  clusterGenesisHash:expectedClusterGenesisHash
 });
 return Object.freeze({ok:true,mode:'exact_signed_bytes_and_finalized_status_observation',
  evidence,finalizedChainEvidenceVerified:true,providerAuthenticityVerified:false,
  transactionEffectsFullyReconciled:false,customerApprovalVerified:false,
  settlementAuthorized:false,broadcastAuthorized:false,
  warning:'Exact signed bytes and provider-reported finalized success/slot match. RPC provider authenticity, complete wallet-effect reconciliation, customer approval and settlement remain unverified.'});
}
module.exports={verifyFinalizedTransactionObservation};
