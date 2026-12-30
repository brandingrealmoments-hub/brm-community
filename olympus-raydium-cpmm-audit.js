/* Olympus Exchange · Raydium CPMM swap instruction structural audit
 * Pinned to Raydium CPMM IDL release 2026-10-30 (raydium_cp_swap 0.2.0).
 * This decodes only the two user swap variants and their 12 positional roles.
 * It does not verify pool state, token-account mint/owner, Token-2022 extensions,
 * CPI effects, or deployed binary identity, and never authorizes execution.
 */
'use strict';
const PROGRAM_ID='CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C';
const IDL_SOURCE_COMMIT='2d040c47b2a5c8117c030102798c9ed9660b7f22';
const IDL_BLOB_SHA='f0ad907ae611f3cbf181aa171ae574c85a67c4ad';
const TOKEN_PROGRAM='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const SWAP_BASE_INPUT=Buffer.from([143,190,90,218,196,30,51,222]);
const SWAP_BASE_OUTPUT=Buffer.from([55,217,98,86,163,74,180,173]);
const ROLES=['payer','authority','ammConfig','poolState','inputTokenAccount','outputTokenAccount',
 'inputVault','outputVault','inputTokenProgram','outputTokenProgram','inputTokenMint','outputTokenMint','observationState'];
function fail(reason){return {ok:false,reason,executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false};}
function decodeRaydiumCpmmSwapInstruction(input){
 if(!input||input.programId!==PROGRAM_ID)return fail('raydium_cpmm_program_id_mismatch');
 if(!Array.isArray(input.accountDetails)||input.accountDetails.length!==13)return fail('raydium_cpmm_swap_account_count_mismatch');
 if(typeof input.dataBase64!=='string')return fail('raydium_cpmm_instruction_data_required');
 let data;
 try{data=Buffer.from(input.dataBase64,'base64');}catch{return fail('raydium_cpmm_instruction_data_malformed');}
 if(data.length!==24||data.toString('base64')!==input.dataBase64)return fail('raydium_cpmm_swap_data_length_or_encoding_invalid');
 let kind;
 if(data.subarray(0,8).equals(SWAP_BASE_INPUT))kind='swapBaseInput';
 else if(data.subarray(0,8).equals(SWAP_BASE_OUTPUT))kind='swapBaseOutput';
 else return fail('raydium_cpmm_instruction_variant_unsupported');
 const accounts=input.accountDetails;
 for(let i=0;i<accounts.length;i++){
  const a=accounts[i];
  if(!a||typeof a.address!=='string'||!a.address||typeof a.isSigner!=='boolean'||typeof a.isWritable!=='boolean')return fail('raydium_cpmm_account_privileges_unresolved');
 }
 const roles=Object.fromEntries(ROLES.map((role,i)=>[role,accounts[i].address]));
 if(!accounts[0].isSigner||accounts[0].isWritable!==false)return fail('raydium_cpmm_payer_role_privileges_invalid');
 const writable=[3,4,5,6,7,12];
 if(writable.some(i=>!accounts[i].isWritable)||[1,2,8,9,10,11].some(i=>accounts[i].isWritable))return fail('raydium_cpmm_account_role_privileges_invalid');
 if(accounts.slice(1).some(a=>a.isSigner))return fail('raydium_cpmm_unexpected_additional_signer');
 if(roles.inputTokenAccount===roles.outputTokenAccount||roles.inputVault===roles.outputVault||roles.inputTokenMint===roles.outputTokenMint)return fail('raydium_cpmm_duplicate_swap_role');
 if(roles.inputTokenProgram!==TOKEN_PROGRAM||roles.outputTokenProgram!==TOKEN_PROGRAM)return fail('raydium_cpmm_token_2022_or_unknown_program_unsupported');
 const first=data.readBigUInt64LE(8),second=data.readBigUInt64LE(16);
 if(first===0n||second===0n)return fail('raydium_cpmm_zero_swap_bound');
 const amounts=kind==='swapBaseInput'
  ?{amountIn:first.toString(),minimumAmountOut:second.toString()}
  :{maximumAmountIn:first.toString(),amountOut:second.toString()};
 return {ok:true,mode:'raydium_cpmm_swap_instruction_structural_audit',programId:PROGRAM_ID,
  idlRelease:'2026-10-30',idlName:'raydium_cp_swap',idlVersion:'0.2.0',
  idlSourceCommit:IDL_SOURCE_COMMIT,idlGitBlobSha:IDL_BLOB_SHA,
  discriminator:data.subarray(0,8).toString('hex'),kind,roles,amounts,
  accountRoleCount:ROLES.length,tokenProgram:'spl-token-legacy-only',
  semanticCoverageComplete:false,tokenAccountMintOwnershipVerified:false,
  poolStateVerified:false,cpiEffectsVerified:false,executionAuthorized:false,
  signingAuthorized:false,submissionAuthorized:false,
  warning:'Instruction shape only. Account addresses are positional claims from the instruction; pool state, token-account ownership/mints, vault relationships, CPI effects, and deployed program identity are not verified.'};
}
module.exports={RAYDIUM_CPMM_PROGRAM_ID:PROGRAM_ID,decodeRaydiumCpmmSwapInstruction};
