/* Olympus Exchange · isolated Devnet wallet-signature test
 * Builds a Memo-program-only test transaction on Solana Devnet.
 * The connected wallet may sign it locally after explicit user action.
 * This module never broadcasts, submits, executes, or sends the transaction.
 * It does not build or sign a Jupiter swap.
 */
import { Connection, PublicKey, Transaction, TransactionInstruction } from 'https://esm.sh/@solana/web3.js@1.98.4';
import { Buffer } from 'https://esm.sh/buffer@6.0.3';

const DEVNET_RPC = 'https://api.devnet.solana.com';
const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
const TEST_LABEL = 'OLYMPUS DEVNET SIGNATURE TEST ONLY · NO SWAP · NO TRANSFER · NOT SUBMITTED';
const $ = id => document.getElementById(id);
const section = document.createElement('section');
section.className = 'panel';
section.id = 'olympusDevnetSignatureTest';
section.innerHTML = `
  <div class="row"><h2>Devnet wallet-signature test</h2><span class="pill warn">TEST ONLY · NO BROADCAST</span></div>
  <div class="notice"><b>Isolated test transaction.</b> This creates a Devnet Memo instruction only. It does not call Jupiter, transfer SOL or tokens, submit a transaction, or touch Mainnet.</div>
  <div class="row" style="gap:8px;flex-wrap:wrap">
    <div id="devnetWalletStatus" class="muted" style="font-size:12px;overflow-wrap:anywhere;flex:1">Wallet not connected for this test.</div>
    <button id="devnetWalletConnect">Connect wallet for Devnet test</button>
  </div>
  <div class="controls"><button id="devnetPrepare" disabled>Prepare unsigned Devnet test</button><button id="devnetSign" disabled>Sign test memo in wallet</button></div>
  <div id="devnetReview" class="notice" aria-live="polite">No test transaction prepared. Signing requires a separate click and wallet approval.</div>
  <div class="notice danger"><b>Hard boundary:</b> no sendTransaction, RPC send, Jupiter /execute, or transaction broadcast exists in this test module. A signature is not submitted to the network.</div>
`;
const host = document.querySelector('.layout > div');
if (host) host.appendChild(section);

let provider = null;
let walletAddress = null;
let unsignedTransaction = null;
let expectedMessage = null;
let preparedAt = 0;
let lastValidBlockHeight = null;
let signing = false;

function addressOf(value) {
  return value && typeof value.toBase58 === 'function' ? value.toBase58() : String(value || '');
}
function findWallet() {
  return window.phantom?.solana || (window.solana?.isPhantom ? window.solana : null) || window.solflare || null;
}
function invalidate(reason) {
  unsignedTransaction = null;
  expectedMessage = null;
  preparedAt = 0;
  lastValidBlockHeight = null;
  $('devnetSign').disabled = true;
  $('devnetReview').textContent = reason;
}
function onAccountChanged(key) {
  if (!key) {
    onDisconnect();
    return;
  }
  walletAddress = addressOf(key);
  invalidate('Wallet account changed. The prepared test was discarded. Prepare it again.');
  renderWallet();
}
function onDisconnect() {
  provider = null;
  walletAddress = null;
  invalidate('Wallet disconnected. The prepared test was discarded.');
  renderWallet();
}
function renderWallet() {
  $('devnetWalletStatus').textContent = walletAddress
    ? 'Connected for test · ' + walletAddress.slice(0,4) + '…' + walletAddress.slice(-4) + ' · Devnet only'
    : 'Wallet not connected for this test.';
  $('devnetWalletConnect').disabled = !!walletAddress;
  $('devnetPrepare').disabled = !walletAddress || signing;
}
async function connect() {
  const candidate = findWallet();
  if (!candidate || typeof candidate.connect !== 'function') {
    $('devnetWalletStatus').textContent = 'No supported Phantom or Solflare browser wallet was detected.';
    return;
  }
  $('devnetWalletConnect').disabled = true;
  try {
    const result = await candidate.connect();
    const key = result?.publicKey || candidate.publicKey;
    if (!key) throw new Error('Wallet did not return a public key.');
    provider = candidate;
    walletAddress = addressOf(key);
    if (typeof provider.on === 'function') {
      provider.on('accountChanged', onAccountChanged);
      provider.on('disconnect', onDisconnect);
    }
    invalidate('Wallet connected. Prepare the isolated Devnet memo test when ready.');
    renderWallet();
  } catch (error) {
    $('devnetWalletStatus').textContent = 'Wallet connection was not completed: ' + (error?.message || 'request cancelled');
    $('devnetWalletConnect').disabled = false;
  }
}
function assertSafeMemoTransaction(tx, expectedAddress, expectedMemo) {
  if (!tx || addressOf(tx.feePayer) !== expectedAddress) throw new Error('Test transaction fee payer did not match the connected wallet.');
  if (!Array.isArray(tx.instructions) || tx.instructions.length !== 1) throw new Error('Only one instruction is permitted in the test transaction.');
  const instruction = tx.instructions[0];
  if (addressOf(instruction.programId) !== MEMO_PROGRAM_ID) throw new Error('Unexpected program detected. Signing blocked.');
  if (!Array.isArray(instruction.keys) || instruction.keys.length !== 0) throw new Error('Unexpected account access detected. Signing blocked.');
  if (new TextDecoder().decode(instruction.data) !== expectedMemo) throw new Error('Test memo did not match the expected safety label.');
}
async function prepare() {
  if (!provider || !walletAddress) throw new Error('Connect a wallet first.');
  invalidate('Preparing a Devnet-only memo transaction. No funds are moved.');
  $('devnetPrepare').disabled = true;
  $('devnetReview').textContent = 'Fetching a recent Devnet blockhash and preparing a memo-only test. No transaction will be sent.';
  try {
    const connection = new Connection(DEVNET_RPC, 'finalized');
    const latest = await connection.getLatestBlockhash('finalized');
    if (!latest?.blockhash || !Number.isInteger(latest.lastValidBlockHeight)) throw new Error('Devnet did not return a valid recent blockhash.');
    const payer = new PublicKey(walletAddress);
    const memoProgram = new PublicKey(MEMO_PROGRAM_ID);
    const memo = TEST_LABEL + ' · CREATED ' + new Date().toISOString();
    const tx = new Transaction({
      feePayer: payer,
      recentBlockhash: latest.blockhash,
    }).add(new TransactionInstruction({
      programId: memoProgram,
      keys: [],
      data: Buffer.from(memo, 'utf8'),
    }));
    assertSafeMemoTransaction(tx, walletAddress, memo);
    unsignedTransaction = tx;
    expectedMessage = memo;
    preparedAt = Date.now();
    lastValidBlockHeight = latest.lastValidBlockHeight;
    $('devnetReview').textContent =
      'UNSIGNED DEVNET TEST · Network: Solana Devnet · Fee payer: ' + walletAddress +
      ' · Instruction: Memo program only · Message: ' + memo +
      ' · No SOL/token transfer · No swap · Not broadcast. The test signature expires locally after 30 seconds.';
    $('devnetSign').disabled = false;
  } catch (error) {
    invalidate('Preparation failed closed: ' + (error?.message || 'unknown error'));
  } finally {
    renderWallet();
  }
}
async function signTest() {
  if (signing) return;
  if (!provider || !walletAddress || !unsignedTransaction || !expectedMessage) {
    invalidate('No valid prepared test exists. Prepare again before signing.');
    return;
  }
  if (Date.now() - preparedAt > 30000) {
    invalidate('Prepared test expired after 30 seconds. Prepare a fresh Devnet test.');
    return;
  }
  if (typeof provider.signTransaction !== 'function') {
    invalidate('This wallet does not expose signTransaction. No fallback signing method will be attempted.');
    return;
  }
  const originalMessage = Buffer.from(unsignedTransaction.serializeMessage()).toString('hex');
  assertSafeMemoTransaction(unsignedTransaction, walletAddress, expectedMessage);
  signing = true;
  $('devnetSign').disabled = true;
  $('devnetPrepare').disabled = true;
  $('devnetReview').textContent = 'Waiting for your explicit approval in the wallet. Check that this is the Devnet Memo-only test.';
  try {
    const signed = await provider.signTransaction(unsignedTransaction);
    if (!signed) throw new Error('Wallet returned no signed transaction.');
    assertSafeMemoTransaction(signed, walletAddress, expectedMessage);
    const signedMessage = Buffer.from(signed.serializeMessage()).toString('hex');
    if (signedMessage !== originalMessage) throw new Error('Wallet changed the transaction message. Signature rejected.');
    if (typeof signed.verifySignatures !== 'function' || !signed.verifySignatures()) {
      throw new Error('The returned wallet signature could not be independently verified.');
    }
    const payerSignature = signed.signatures?.find(item => addressOf(item.publicKey) === walletAddress)?.signature;
    if (!payerSignature) throw new Error('Wallet signature for the connected account is missing.');
    $('devnetReview').textContent =
      'TEST SIGNATURE VERIFIED LOCALLY · Wallet: ' + walletAddress +
      ' · Devnet Memo-only message · No transfer · No swap · No broadcast · No network submission. ' +
      'This validates wallet signing only; it is not a signed swap order.';
    unsignedTransaction = null;
    expectedMessage = null;
    preparedAt = 0;
  } catch (error) {
    $('devnetReview').textContent = 'Wallet signing was cancelled or rejected: ' + (error?.message || 'unknown error') +
      '. Nothing was submitted to Solana.';
    unsignedTransaction = null;
    expectedMessage = null;
    preparedAt = 0;
  } finally {
    signing = false;
    renderWallet();
    $('devnetSign').disabled = true;
  }
}

$('devnetWalletConnect').addEventListener('click', connect);
$('devnetPrepare').addEventListener('click', prepare);
$('devnetSign').addEventListener('click', signTest);
renderWallet();
