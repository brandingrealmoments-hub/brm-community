const assert = require('node:assert/strict');
const { validateDecodedSwapCandidate } = require('../olympus-transaction-preflight');

const wallet = 'CustomerWallet111111111111111111111111111111';
const source = 'CustomerSourceAta111111111111111111111111111';
const destination = 'CustomerDestinationAta111111111111111111111111';
const swapProgram = 'AuditedSwapProgram1111111111111111111111111';
const inputMint = 'So11111111111111111111111111111111111111112';
const outputMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const attacker = 'AttackerWallet111111111111111111111111111';
const policy = {
  cluster:'mainnet-beta',walletAddress:wallet,destinationAddress:wallet,inputMint,outputMint,inputAmount:'100000000',outputAmount:'2000000',minimumOutput:'1990000',maximumSlippageBps:100,quoteExpiresAt:2000,
  programs: [{programId:swapProgram,allowedKinds:['swap']}],
  accounts: [
    {address:wallet,allowedRoles:['fee_payer'],isSigner:true,isWritable:true},
    {address:source,allowedRoles:['source_token_account'],isSigner:false,isWritable:true},
    {address:destination,allowedRoles:['destination_token_account'],isSigner:false,isWritable:true}
  ]
};

function validCandidate() {
  return {
    schemaVersion:1,mode:'audit_only',cluster:'mainnet-beta',signatureStatus:'unsigned',
    walletAddress:wallet,feePayer:wallet,requiredSigners:[wallet],destinationAddress:wallet,
    inputMint,outputMint,inputAmount:'100000000',outputAmount:'2000000',minimumOutput:'1990000',
    maximumSlippageBps:100,lookupTables:[],blockhashValid:true,
    quoteExpiresAt:2000,auditTimestamp:1000,messageDigest:'test-digest',
    unexplainedLamportDebit:false,unexplainedTokenDebit:false,hasTokenApproval:false,
    hasAuthorityChange:false,hasAdditionalFeeRecipient:false,
    instructions:[{programId:swapProgram,kind:'swap',accounts:[
      {address:wallet,role:'fee_payer',isSigner:true,isWritable:true},
      {address:source,role:'source_token_account',isSigner:false,isWritable:true},
      {address:destination,role:'destination_token_account',isSigner:false,isWritable:true}
    ]}]
  };
}

assert.equal(validateDecodedSwapCandidate(validCandidate(),policy).ok,true);
for (const [name,mutate,expected] of [
  ['wrong cluster',x=>x.cluster='devnet', 'unsupported_cluster'],
  ['wrong review wallet',x=>x.walletAddress='AttackerWallet', 'wallet_review_mismatch'],
  ['wrong fee payer',x=>x.feePayer='AttackerWallet', 'fee_payer_mismatch'],
  ['extra signer',x=>x.requiredSigners.push('AttackerWallet'), 'unexpected_required_signers'],
  ['wrong destination',x=>x.destinationAddress='AttackerWallet', 'destination_mismatch'],
  ['wrong input mint',x=>x.inputMint='BadMint', 'mint_pair_mismatch'],
  ['wrong output mint',x=>x.outputMint='BadMint', 'mint_pair_mismatch'],
  ['altered input amount',x=>x.inputAmount='100000001', 'input_amount_mismatch'],
  ['zero output',x=>x.outputAmount='0', 'invalid_output_amount'],
  ['altered quoted output',x=>x.outputAmount='2000001', 'output_amount_review_mismatch'],
  ['minimum output above output',x=>x.minimumOutput='2000001', 'invalid_minimum_output'],
  ['altered review minimum',x=>x.minimumOutput='1980000', 'minimum_output_review_mismatch'],
  ['slippage beyond ceiling',x=>x.minimumOutput='1900000', 'minimum_output_review_mismatch'],
  ['changed slippage selection',x=>x.maximumSlippageBps=200, 'invalid_slippage_ceiling'],
  ['unknown program',x=>x.instructions[0].programId='UnreviewedProgram', 'unapproved_program'],
  ['token approval',x=>x.instructions[0].kind='approveChecked', 'unapproved_instruction_kind'],
  ['arbitrary token transfer',x=>x.instructions[0].kind='transferChecked', 'unapproved_instruction_kind'],
  ['unapproved account',x=>x.instructions[0].accounts[1].address='AttackerAccount', 'unapproved_account'],
  ['unknown account role',x=>x.instructions[0].accounts[1].role='unknown', 'unknown_account_role_or_flags'],
  ['spoofed account role',x=>x.instructions[0].accounts[1].role='fee_payer', 'unapproved_account_role_or_flags'],
  ['writable flag escalation',x=>x.instructions[0].accounts[1].isWritable=false, 'unapproved_account_role_or_flags'],
  ['missing fee payer account',x=>x.instructions[0].accounts.shift(), 'fee_payer_account_count_mismatch'],
  ['missing expiry',x=>x.quoteExpiresAt=undefined, 'quote_expired'],
  ['altered quote expiry',x=>x.quoteExpiresAt=3000, 'quote_expired'],
  ['unexpected signer in instruction',x=>x.instructions[0].accounts[1].isSigner=true, 'unexpected_instruction_signer'],
  ['unresolved lookup table',x=>x.lookupTables=[{address:'LookupTable',resolved:false}], 'unresolved_lookup_table'],
  ['unexplained lamport debit',x=>x.unexplainedLamportDebit=true, 'unexplained_debit'],
  ['authority change',x=>x.hasAuthorityChange=true, 'approval_or_authority_change'],
  ['missing debit audit',x=>delete x.unexplainedTokenDebit, 'unexplained_debit'],
  ['fee instruction',x=>x.instructions[0].kind='platformFee', 'unapproved_instruction_kind'],
  ['extra fee recipient',x=>x.hasAdditionalFeeRecipient=true, 'additional_fee_recipient'],
  ['stale blockhash',x=>x.blockhashValid=false, 'stale_or_unverified_blockhash'],
  ['expired quote',x=>x.quoteExpiresAt=1000, 'quote_expired']
]) {
  const candidate=validCandidate(); mutate(candidate);
  assert.equal(validateDecodedSwapCandidate(candidate,policy).reason,expected,name);
}
assert.equal(validateDecodedSwapCandidate(validCandidate(),{...policy,programs:[]}).reason,'unapproved_program');
assert.equal(validateDecodedSwapCandidate({...validCandidate(),signatureStatus:'signed'},policy).reason,'candidate_must_be_unsigned');
console.log('PASS: transaction audit reference gate fails closed for wallet, amount, mint, slippage, instruction, account, lookup-table, debit, and expiry attacks.');
