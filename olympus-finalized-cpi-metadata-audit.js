/* Olympus Exchange · finalized transaction CPI metadata gate
 * Checks the shape and signature/slot/status linkage of standard Solana RPC
 * getTransaction + getSignatureStatuses responses. It does not authenticate
 * the RPC provider or prove that a provider returned untruncated metadata.
 * Audit-only; never authorizes signing or submission.
 */
'use strict';
function fail(reason, details={}) {
 return {ok:false,mode:'finalized_cpi_metadata_gate_audit_only',reason,
   rpcAuthenticityVerified:false,metadataCompletenessEstablished:false,
   walletEffectsVerified:false,executionAuthorized:false,...details};
}
function auditFinalizedCpiMetadata({transactionResponse,signatureStatusResponse,expectedSignature,minimumSlot}) {
 if(typeof expectedSignature!=='string'||expectedSignature.length<64||expectedSignature.length>100) return fail('expected_signature_malformed');
 if(minimumSlot!==undefined&&(!Number.isSafeInteger(minimumSlot)||minimumSlot<0)) return fail('minimum_slot_malformed');
 const tx=transactionResponse;
 if(!tx||typeof tx!=='object'||Array.isArray(tx)) return fail('finalized_transaction_response_required');
 if(!Number.isSafeInteger(tx.slot)||tx.slot<0||(minimumSlot!==undefined&&tx.slot<minimumSlot)) return fail('transaction_slot_invalid_or_stale');
 const transaction=tx.transaction;
 const meta=tx.meta;
 if(!transaction||typeof transaction!=='object'||!Array.isArray(transaction.signatures)||
    !transaction.signatures.includes(expectedSignature)) return fail('transaction_signature_binding_failed');
 if(!transaction.message||typeof transaction.message!=='object'||
    !Array.isArray(transaction.message.instructions)) return fail('transaction_message_incomplete');
 if(!meta||typeof meta!=='object') return fail('transaction_metadata_missing');
 if(meta.err!==null) return fail('transaction_not_successful',{transactionError:meta.err??'missing_error_field'});
 if(!Array.isArray(meta.innerInstructions)) return fail('inner_instruction_metadata_unavailable');
 if(meta.innerInstructions.length>10000) return fail('inner_instruction_group_count_out_of_bounds');
 const seen=new Set();
 for(const group of meta.innerInstructions) {
   if(!group||!Number.isSafeInteger(group.index)||group.index<0||
      group.index>=transaction.message.instructions.length||!Array.isArray(group.instructions)||
      group.instructions.length>10000||seen.has(group.index)) return fail('inner_instruction_group_malformed');
   seen.add(group.index);
   for(const ix of group.instructions) {
     if(!ix||typeof ix!=='object'||typeof ix.programIdIndex!=='number'||
        !Number.isInteger(ix.programIdIndex)||ix.programIdIndex<0||
        !Array.isArray(ix.accounts)||ix.accounts.some(n=>!Number.isInteger(n)||n<0||n>255)||
        typeof ix.data!=='string') return fail('inner_instruction_entry_malformed');
   }
 }
 const statusValues=signatureStatusResponse?.value;
 if(!Array.isArray(statusValues)||statusValues.length!==1||!statusValues[0]) return fail('signature_status_unavailable');
 const status=statusValues[0];
 if(status.err!==null) return fail('signature_status_failed');
 if(status.confirmationStatus!=='finalized') return fail('signature_not_finalized');
 return {
   ok:true,mode:'finalized_cpi_metadata_gate_audit_only',
   signature:expectedSignature,slot:tx.slot,
   outerInstructionCount:transaction.message.instructions.length,
   innerInstructionGroupCount:meta.innerInstructions.length,
   innerInstructionCount:meta.innerInstructions.reduce((sum,g)=>sum+g.instructions.length,0),
   finalizedStatusObserved:true,transactionSucceeded:true,
   innerInstructionMetadataPresent:true,
   providerResponseCompletenessAsserted:false,
   metadataCompletenessEstablished:false,
   rpcAuthenticityVerified:false,
   walletEffectsVerified:false,executionAuthorized:false,
   unresolvedFields:['rpc_provider_identity_and_response_authentication',
     'proof_of_provider_metadata_non_truncation','full_account_key_and_lookup_table_resolution',
     'every_invoked_program_semantic_decoder','token_and_lamport_wallet_effect_reconciliation'],
   warning:'This verifies response structure and finalized status only. RPC data is not independently authenticated and metadata completeness is not proven. Never use this report to sign or submit.'
 };
}
module.exports={auditFinalizedCpiMetadata};
