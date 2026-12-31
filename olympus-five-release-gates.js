'use strict';
/* Five fail-closed Solana release-gate foundations. Audit only; never broadcasts. */
const crypto=require('node:crypto');
const {verifyRootAttestedProgramReviewer}=require('./olympus-solana-root-attested-program-review');
const {bindProgramEvidenceToRegistry}=require('./olympus-solana-program-evidence-binding');
const {PublicKey,AddressLookupTableAccount,VersionedTransaction}=require('@solana/web3.js');
const {verifySwapReviewIntent}=require('./olympus-immutable-swap-review-intent');
const U64_MAX=(1n<<64n)-1n;
function fail(reason){return Object.freeze({ok:false,reason,signingAuthorized:false,submissionAuthorized:false,executionAuthorized:false});}
function loadPinnedReviewerRoot({publicKeyPem,expectedSha256}={}){
 const pem=publicKeyPem??process.env.OLYMPUS_PROGRAM_REVIEW_ROOT_PUBLIC_KEY_PEM;
 const expected=expectedSha256??process.env.OLYMPUS_PROGRAM_REVIEW_ROOT_SHA256;
 if(typeof pem!=='string'||!pem.trim()||typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected))return fail('reviewer_root_pin_environment_not_provisioned');
 try{const key=crypto.createPublicKey(pem);if(key.asymmetricKeyType!=='ed25519')return fail('reviewer_root_pin_must_be_ed25519');
 const fingerprint=crypto.createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
 if(fingerprint!==expected)return fail('reviewer_root_pin_fingerprint_mismatch');
 return Object.freeze({ok:true,publicKeyPem:pem,fingerprintSha256:fingerprint,algorithm:'Ed25519'});}catch{return fail('reviewer_root_public_key_malformed');}
}
function verifyJupiterProgramGate({rootPin,cluster,programRegistry,programEvidence,keyset,rootSignature,reviewerSignature,now=Date.now()}={}){
 const pin=loadPinnedReviewerRoot(rootPin||{});if(!pin.ok)return fail(pin.reason);
 if(!['mainnet-beta','devnet'].includes(cluster))return fail('supported_cluster_required');
 if(!Array.isArray(programRegistry?.entries))return fail('program_registry_required');
 const id='JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
 const entry=programRegistry.entries.find(x=>x.programId===id&&x.cluster===cluster);
 if(!entry)return fail('jupiter_program_registry_entry_missing');
 if(entry.decoderId!=='olympus.jupiter-v6.route-args'||entry.decoderVersion!=='1.0.0')return fail('jupiter_decoder_identity_not_approved');
 const reviewer=verifyRootAttestedProgramReviewer({entry,reviewerSignature,keyset,rootSignature,pinnedRootPublicKeyPem:pin.publicKeyPem,now});
 if(!reviewer.ok)return fail('root_attested_program_review_failed:'+reviewer.reason);
 const binding=bindProgramEvidenceToRegistry({programEvidence,programRegistry,programId:id,cluster});
 if(!binding.ok)return fail('finalized_loader_hash_binding_failed:'+binding.reason);
 return Object.freeze({ok:true,programId:id,cluster,decoderId:entry.decoderId,decoderVersion:entry.decoderVersion,
  binarySha256:binding.binarySha256,reviewerKeysetVerified:true,reviewerAttestationVerified:true,
  programIdentityBound:true,semanticDecoderProductionApproved:false,signingAuthorized:false,
  submissionAuthorized:false,executionAuthorized:false,
  warning:'Cryptographic attestations and loader hash binding do not establish source reproducibility, RPC authenticity, semantic correctness, or release authorization.'});
}
function validateLookupTableSnapshots({message,snapshots,minimumContextSlot}={}){
 if(!message||!Array.isArray(message.addressTableLookups))return fail('versioned_message_lookup_metadata_required');
 if(!Array.isArray(snapshots)||snapshots.length!==message.addressTableLookups.length)return fail('lookup_table_snapshot_set_mismatch');
 if(!Number.isSafeInteger(minimumContextSlot)||minimumContextSlot<0)return fail('minimum_finalized_context_slot_required');
 const byKey=new Map();
 for(const s of snapshots){if(!s||typeof s.pubkey!=='string'||byKey.has(s.pubkey)||s.commitment!=='finalized'||
  !Number.isSafeInteger(s.contextSlot)||s.contextSlot<minimumContextSlot||s.owner!=='AddressLookupTab1e1111111111111111111111111'||
  s.executable!==false||typeof s.dataBase64!=='string')return fail('lookup_table_snapshot_invalid_or_stale');
  try{const data=Buffer.from(s.dataBase64,'base64');if(data.toString('base64')!==s.dataBase64)return fail('lookup_table_data_encoding_invalid');
   const state=AddressLookupTableAccount.deserialize(data);
   if(state.deactivationSlot!==U64_MAX||state.lastExtendedSlot>BigInt(s.contextSlot)||state.authority)return fail('lookup_table_not_active_and_immutable');
   byKey.set(s.pubkey,state);}catch{return fail('lookup_table_deserialization_failed');}}
 const accounts=[];
 for(const lookup of message.addressTableLookups){const key=lookup.accountKey.toBase58(),state=byKey.get(key);if(!state)return fail('referenced_lookup_table_snapshot_missing');
  for(const index of [...lookup.writableIndexes,...lookup.readonlyIndexes])if(!Number.isInteger(index)||index<0||index>=state.addresses.length)return fail('lookup_table_index_out_of_bounds');
  accounts.push(new AddressLookupTableAccount({key:new PublicKey(key),state}));}
 return Object.freeze({ok:true,accounts:Object.freeze(accounts),lookupTablesVerified:true,providerAuthenticityVerified:false,
  signingAuthorized:false,submissionAuthorized:false,executionAuthorized:false});
}
function canonical(v){if(v===null||['string','boolean'].includes(typeof v))return JSON.stringify(v);if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';throw Error('unsupported_canonical_value');}
function sha(bytes){return crypto.createHash('sha256').update(bytes).digest('hex');}
function createApprovalEnvelope({reviewIntent,reviewIntentDigestSha256,messageBytesBase64,walletAddress,cluster,feeCapLamports,createdAt,expiresAt,now=Date.now()}={}){
 if(!reviewIntent||!/^[a-f0-9]{64}$/.test(reviewIntentDigestSha256||''))return fail('verified_review_intent_digest_required');
 if(!['mainnet-beta','devnet'].includes(cluster)||walletAddress!==reviewIntent.walletAddress)return fail('wallet_or_cluster_context_invalid');
 const reviewed=verifySwapReviewIntent(reviewIntent,{now,expectedWalletAddress:walletAddress,expectedCluster:cluster});
 if(!reviewed.ok||reviewed.digestSha256!==reviewIntentDigestSha256)return fail('immutable_review_intent_verification_failed');
 if(typeof messageBytesBase64!=='string')return fail('serialized_message_bytes_required');
 let bytes;try{bytes=Buffer.from(messageBytesBase64,'base64');}catch{return fail('serialized_message_bytes_invalid');}
 if(!bytes.length||bytes.length>1232||bytes.toString('base64')!==messageBytesBase64)return fail('serialized_message_size_or_encoding_invalid');
 if(!Number.isSafeInteger(feeCapLamports)||feeCapLamports<0||feeCapLamports>100000000)return fail('network_fee_cap_invalid');
 const created=Date.parse(createdAt),expires=Date.parse(expiresAt);if(!Number.isFinite(now)||!Number.isFinite(created)||!Number.isFinite(expires)||created>now+60000||expires<=now||expires<=created||expires-created>60000)return fail('approval_envelope_window_invalid');
 const payload={schemaVersion:1,reviewIntentDigestSha256,walletAddress,cluster,feeCapLamports,createdAt,expiresAt,messageDigestSha256:sha(bytes)};
 const envelope=Object.freeze({...payload,envelopeDigestSha256:sha(Buffer.from(canonical(payload)))});
 return Object.freeze({ok:true,envelope,customerApprovalRecorded:false,signingAuthorized:false,submissionAuthorized:false,executionAuthorized:false});
}
function verifyApprovalEnvelope(envelope,{messageBytesBase64,reviewIntentDigestSha256,walletAddress,cluster,now=Date.now()}={}){
 if(!envelope||envelope.schemaVersion!==1||!/^[a-f0-9]{64}$/.test(envelope.envelopeDigestSha256||''))return fail('complete_approval_envelope_required');
 const {envelopeDigestSha256,...payload}=envelope;let digest;try{digest=sha(Buffer.from(canonical(payload)));}catch{return fail('approval_envelope_invalid');}
 if(digest!==envelopeDigestSha256)return fail('approval_envelope_digest_mismatch');const expiry=Date.parse(envelope.expiresAt);if(!Number.isFinite(expiry)||!Number.isFinite(now)||expiry<=now)return fail('approval_envelope_expired');
 if(envelope.reviewIntentDigestSha256!==reviewIntentDigestSha256||envelope.walletAddress!==walletAddress||envelope.cluster!==cluster)return fail('approval_envelope_context_mismatch');
 let bytes;try{bytes=Buffer.from(messageBytesBase64,'base64');}catch{return fail('message_bytes_invalid');}
 if(bytes.toString('base64')!==messageBytesBase64||sha(bytes)!==envelope.messageDigestSha256)return fail('transaction_message_digest_mismatch');
 return Object.freeze({ok:true,messageDigestSha256:envelope.messageDigestSha256,customerApprovalRecorded:false,signingAuthorized:false,submissionAuthorized:false,executionAuthorized:false});
}
function verifySignedTransaction({signedTransactionBase64,envelope,reviewIntentDigestSha256,walletAddress,cluster,now=Date.now()}={}){
 if(typeof signedTransactionBase64!=='string')return fail('signed_transaction_base64_required');
 let tx;try{const b=Buffer.from(signedTransactionBase64,'base64');if(!b.length||b.length>1232||b.toString('base64')!==signedTransactionBase64)return fail('signed_transaction_encoding_invalid');tx=VersionedTransaction.deserialize(b);}catch{return fail('signed_transaction_deserialization_failed');}
 if(tx.message.version!==0)return fail('unsupported_signed_transaction_version');
 const signers=tx.message.staticAccountKeys.slice(0,tx.message.header.numRequiredSignatures).map(k=>k.toBase58());
 if(signers.length!==1||signers[0]!==walletAddress)return fail('signed_transaction_signer_set_mismatch');
 let valid=false;try{valid=tx.verifySignatures(true);}catch{}if(!valid)return fail('wallet_signature_verification_failed');
 const msg=Buffer.from(tx.message.serialize()),base64=msg.toString('base64');
 const envelopeCheck=verifyApprovalEnvelope(envelope,{messageBytesBase64:base64,reviewIntentDigestSha256,walletAddress,cluster,now});
 if(!envelopeCheck.ok)return fail('approval_envelope_verification_failed:'+envelopeCheck.reason);
 return Object.freeze({ok:true,signatureVerified:true,signerPublicKeys:Object.freeze(signers),messageDigestSha256:sha(msg),
  submissionAuthorized:false,executionAuthorized:false,warning:'Signature verification is not a safety review or permission to broadcast.'});
}
module.exports={loadPinnedReviewerRoot,verifyJupiterProgramGate,validateLookupTableSnapshots,createApprovalEnvelope,verifyApprovalEnvelope,verifySignedTransaction};
