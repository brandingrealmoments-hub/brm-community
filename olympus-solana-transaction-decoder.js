/* Olympus Exchange · Solana v0 transaction decoder
 * Offline/audit-only foundation. Parses unsigned v0 messages with a pinned
 * Solana SDK and resolves supplied lookup-table accounts. It does NOT decode
 * program semantics, verify chain state, authorize swaps, sign, or submit.
 */
'use strict';
const crypto = require('node:crypto');
const { VersionedTransaction } = require('@solana/web3.js');
function fail(reason) { return { ok: false, reason }; }

function decodeUnsignedV0Transaction(serializedBase64, lookupTableAccounts = []) {
  if (typeof serializedBase64 !== 'string' || !serializedBase64 ||
      serializedBase64.length > 20000 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(serializedBase64)) {
    return fail('invalid_base64_transaction');
  }
  if (!Array.isArray(lookupTableAccounts)) return fail('invalid_lookup_table_accounts');
  const bytes = Buffer.from(serializedBase64, 'base64');
  if (bytes.length === 0 || bytes.length > 1232 || bytes.toString('base64') !== serializedBase64) {
    return fail('invalid_transaction_size_or_encoding');
  }
  let transaction;
  try { transaction = VersionedTransaction.deserialize(bytes); }
  catch { return fail('transaction_deserialization_failed'); }

  const message = transaction.message;
  if (message.version !== 0) return fail('unsupported_transaction_version');
  if (!Array.isArray(message.addressTableLookups)) return fail('invalid_lookup_table_metadata');
  if (transaction.signatures.some(signature => signature.some(byte => byte !== 0))) {
    return fail('signed_transaction_not_accepted_by_audit_decoder');
  }

  const expectedLookupKeys = message.addressTableLookups.map(item => item.accountKey.toBase58()).sort();
  const suppliedLookupKeys = lookupTableAccounts.map(item => item?.key?.toBase58?.()).sort();
  if (expectedLookupKeys.length !== suppliedLookupKeys.length ||
      expectedLookupKeys.some((key, index) => key !== suppliedLookupKeys[index])) {
    return fail('lookup_table_set_mismatch');
  }
  let accountKeys;
  try { accountKeys = message.getAccountKeys({ addressLookupTableAccounts: lookupTableAccounts }); }
  catch { return fail('lookup_table_resolution_failed'); }

  const instructions = [];
  for (const compiled of message.compiledInstructions) {
    const program = accountKeys.get(compiled.programIdIndex);
    if (!program) return fail('program_account_index_out_of_range');
    const accounts = [];
    for (const index of compiled.accountKeyIndexes) {
      const key = accountKeys.get(index);
      if (!key) return fail('instruction_account_index_out_of_range');
      accounts.push({
        address: key.toBase58(),
        isSigner: message.isAccountSigner(index),
        isWritable: message.isAccountWritable(index),
        semanticRole: 'undecoded'
      });
    }
    instructions.push({
      programId: program.toBase58(),
      dataBase64: Buffer.from(compiled.data).toString('base64'),
      accounts,
      semanticKind: 'undecoded'
    });
  }
  return {
    ok: true,
    mode: 'unsigned_v0_decode_only',
    messageVersion: 0,
    recentBlockhash: message.recentBlockhash,
    staticAccountKeys: message.staticAccountKeys.map(key => key.toBase58()),
    totalAccountKeyCount: accountKeys.length,
    addressLookupTableAddresses: expectedLookupKeys,
    requiredSignerCount: message.header.numRequiredSignatures,
    instructions,
    messageDigestSha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    warning: 'Decoded structure only. Instruction semantics and chain state are unverified; this output must never authorize signing or submission.'
  };
}
module.exports = { decodeUnsignedV0Transaction };
