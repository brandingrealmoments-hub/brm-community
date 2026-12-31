'use strict';
/* Verify a signed v0 transaction against the exact reviewed unsigned message.
 * This verifies bytes/signature only; never authorizes approval, broadcast, or settlement.
 */
const crypto=require('node:crypto');
const {VersionedTransaction,PublicKey}=require('@solana/web3.js');
const issued=new WeakSet();
const ED25519_SPKI_PREFIX=Buffer.from('302a300506032b6570032100','hex');
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function encodeBase58(input){
 const bytes=Buffer.from(input);let zeros=0;while(zeros<bytes.length&&bytes[zeros]===0)zeros++;
 const digits=[];
 for(let i=zeros;i<bytes.length;i++){let carry=bytes[i];for(let j=0;j<digits.length;j++){carry+=digits[j]*256;digits[j]=carry%58;carry=Math.floor(carry/58);}while(carry){digits.push(carry%58);carry=Math.floor(carry/58);}}
 return '1'.repeat(zeros)+digits.reverse().map(d=>ALPHABET[d]).join('');
}
function fail(reason){return Object.freeze({ok:false,reason,signingAuthorized:false,submissionAuthorized:false,settlementAuthorized:false});}
function decode(value){
 if(typeof value!=='string'||!value||value.length>20000||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))return null;
 const bytes=Buffer.from(value,'base64');if(!bytes.length||bytes.length>1232||bytes.toString('base64')!==value)return null;
 try{return VersionedTransaction.deserialize(bytes);}catch{return null;}
}
function verifySignedTransactionAgainstReviewedMessage({signedTransactionBase64,reviewedUnsignedTransactionBase64,expectedWalletAddress}={}){
 if(typeof expectedWalletAddress!=='string'||!expectedWalletAddress)return fail('expected_wallet_required');
 let wallet;try{wallet=new PublicKey(expectedWalletAddress);}catch{return fail('expected_wallet_invalid');}
 const signed=decode(signedTransactionBase64);if(!signed)return fail('signed_transaction_decode_failed');
 const reviewed=decode(reviewedUnsignedTransactionBase64);if(!reviewed)return fail('reviewed_unsigned_transaction_decode_failed');
 if(signed.message.version!==0||reviewed.message.version!==0)return fail('version_0_transaction_required');
 if(signed.message.header.numRequiredSignatures!==1||reviewed.message.header.numRequiredSignatures!==1)return fail('single_wallet_signer_required');
 if(!signed.message.staticAccountKeys[0]?.equals(wallet)||!reviewed.message.staticAccountKeys[0]?.equals(wallet))return fail('fee_payer_wallet_mismatch');
 const messageBytes=Buffer.from(signed.message.serialize());
 if(!messageBytes.equals(Buffer.from(reviewed.message.serialize())))return fail('signed_message_differs_from_reviewed_message');
 if(signed.signatures.length!==1||reviewed.signatures.length!==1)return fail('unexpected_signature_count');
 const signature=signed.signatures[0];if(!signature||signature.length!==64||Array.from(signature).every(b=>b===0))return fail('wallet_signature_missing');
 if(reviewed.signatures[0].some(b=>b!==0))return fail('reviewed_transaction_must_be_unsigned');
 const key=crypto.createPublicKey({key:Buffer.concat([ED25519_SPKI_PREFIX,wallet.toBuffer()]),format:'der',type:'spki'});
 if(!crypto.verify(null,messageBytes,key,Buffer.from(signature)))return fail('wallet_ed25519_signature_invalid');
 const result=Object.freeze({ok:true,mode:'signed_transaction_cryptographic_verification_only',
  walletAddress:wallet.toBase58(),signatureBase58:encodeBase58(signature),recentBlockhash:signed.message.recentBlockhash,
  messageDigestSha256:crypto.createHash('sha256').update(messageBytes).digest('hex'),
  signedTransactionDigestSha256:crypto.createHash('sha256').update(Buffer.from(signedTransactionBase64,'base64')).digest('hex'),
  signedMessageMatchesReviewedMessage:true,walletSignatureCryptographicallyValid:true,
  customerApprovalVerified:false,transactionSemanticsVerified:false,rpcSubmissionVerified:false,settlementVerified:false,
  signingAuthorized:false,submissionAuthorized:false,settlementAuthorized:false,
  warning:'Valid signature over exact reviewed bytes; customer approval, transaction safety, RPC submission and settlement remain unverified.'});
 issued.add(result);return result;
}
function isIssuedVerifiedSignedTransaction(value){return !!value&&typeof value==='object'&&issued.has(value)&&Object.isFrozen(value);}
module.exports={verifySignedTransactionAgainstReviewedMessage,isIssuedVerifiedSignedTransaction,encodeBase58};
