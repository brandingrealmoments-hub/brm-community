/* Olympus Exchange · Solana non-custodial swap execution
 * Mainnet transactions are only submitted after an explicit wallet signature.
 * No private keys or seed phrases are requested or handled by this application.
 * Platform/referral fees are intentionally not configured until the Founder
 * establishes and verifies the fee recipient accounts.
 */
import { Connection, PublicKey, VersionedTransaction } from 'https://esm.sh/@solana/web3.js@1.98.4';

const section = document.createElement('section');
section.className = 'panel';
section.id = 'solanaSwapDesk';
section.innerHTML = `
  <div class="row"><h2>Solana live swap desk</h2><span class="pill warn">MAINNET · WALLET SIGNATURE REQUIRED</span></div>
  <p class="muted" style="font-size:12px">Non-custodial swaps routed through Jupiter. Your wallet signs every transaction; Olympus never receives your seed phrase or private key.</p>
  <div class="notice danger"><b>Real-money warning:</b> This desk submits real Solana mainnet transactions. Token prices, liquidity, slippage, network fees and token risks can change quickly. Verify both mint addresses and the quote before signing.</div>
  <div class="row" style="margin:10px 0"><span class="muted" id="solanaWalletState">Wallet not connected</span><button id="solanaConnect">Connect Solana wallet</button></div>
  <div class="field"><label for="swapInputMint">FROM TOKEN MINT ADDRESS</label><input id="swapInputMint" spellcheck="false" autocomplete="off" placeholder="Paste input token mint"></div>
  <div class="field"><label for="swapOutputMint">TO TOKEN MINT ADDRESS</label><input id="swapOutputMint" spellcheck="false" autocomplete="off" placeholder="Paste output token mint"></div>
  <div class="field"><label for="swapAmount">AMOUNT TO SELL (TOKEN UNITS)</label><input id="swapAmount" type="number" min="0" step="any" placeholder="e.g. 0.1"></div>
  <div class="controls"><button id="getSwapQuote">Get live quote</button><button id="executeSwap" class="buy" disabled>Review & sign swap</button></div>
  <div id="swapQuoteResult" class="notice" aria-live="polite">Connect a Solana wallet and enter both token mint addresses to request a live quote.</div>
  <div class="notice">Founder fee collection is not activated yet. Jupiter's own routing fees may apply and will be shown by the quote. Olympus referral fees will remain off until the Founder fee account and token accounts are created and verified.</div>
  <small class="muted">Powered by <a href="https://developers.jup.ag/docs/swap/index" target="_blank" rel="noopener noreferrer">Jupiter Swap API v2</a> · Solana mainnet · No automated bot trading.</small>
`;
const host = document.querySelector('.layout > div');
if (host) host.appendChild(section);

const $ = id => document.getElementById(id);
const connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
const ORDER_URL = 'https://api.jup.ag/swap/v2/order';
const EXECUTE_URL = 'https://api.jup.ag/swap/v2/execute';
let walletProvider = null;
let walletAddress = null;
let latestOrder = null;
let quoteTimestamp = 0;
let busy = false;

function providerCandidate() {
  return window.phantom?.solana || window.solflare || window.solana || null;
}
function setStatus(message) {
  $('swapQuoteResult').textContent = message;
  $('executeSwap').disabled = true;
  latestOrder = null;
  quoteTimestamp = 0;
  $('executeSwap').textContent = 'Review & sign swap';
}
function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return btoa(binary);
}
function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function parseTokenUnits(value, decimals) {
  const text = String(value).trim();
  if (!/^\\d+(?:\\.\\d*)?$/.test(text)) throw new Error('Enter a positive decimal token amount.');
  const [whole, fraction = ''] = text.split('.');
  if (fraction.length > decimals) throw new Error('This token supports at most ' + decimals + ' decimal places.');
  return BigInt(whole) * (10n ** BigInt(decimals)) + BigInt((fraction.padEnd(decimals, '0') || '0'));
}
function formatTokenUnits(raw, decimals) {
  const amount = BigInt(raw);
  const scale = 10n ** BigInt(decimals);
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(decimals, '0').replace(/0+$/, '');
  return whole.toString() + (fraction ? '.' + fraction : '');
}
async function mintInfo(value) {
  const key = new PublicKey(value.trim());
  const result = await connection.getParsedAccountInfo(key, 'confirmed');
  const info = result.value?.data?.parsed?.info;
  const decimals = Number(info?.decimals);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error('Could not verify token decimals for mint ' + value);
  }
  return {key:key.toBase58(), decimals};
}
async function connectWallet() {
  const provider = providerCandidate();
  if (!provider || typeof provider.connect !== 'function' || typeof provider.signTransaction !== 'function') {
    throw new Error('Install or open a Solana wallet such as Phantom or Solflare, then try again.');
  }
  const response = await provider.connect();
  const key = response?.publicKey || provider.publicKey;
  if (!key) throw new Error('Wallet connection did not return a public address.');
  walletProvider = provider;
  walletAddress = key.toString();
  $('solanaWalletState').textContent = 'Connected: ' + walletAddress.slice(0, 5) + '…' + walletAddress.slice(-5);
  $('solanaConnect').textContent = 'Reconnect wallet';
  setStatus('Wallet connected. Enter token mints and an amount to request a fresh quote.');
}
async function getOrder() {
  if (!walletAddress || !walletProvider) throw new Error('Connect your Solana wallet first.');
  const inputMint = await mintInfo($('swapInputMint').value);
  const outputMint = await mintInfo($('swapOutputMint').value);
  if (inputMint.key === outputMint.key) throw new Error('Choose two different token mints.');
  const amount = Number($('swapAmount').value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new Error('Enter a valid token amount greater than zero.');
  const rawAmount = parseTokenUnits($('swapAmount').value, inputMint.decimals);
  if (rawAmount <= 0n) throw new Error('Amount is too small for this token precision.');
  const params = new URLSearchParams({
    inputMint: inputMint.key,
    outputMint: outputMint.key,
    amount: rawAmount.toString(),
    taker: walletAddress
  });
  const response = await fetch(ORDER_URL + '?' + params.toString(), {headers:{accept:'application/json'}});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || data.message || ('Jupiter quote failed: HTTP ' + response.status));
  if (!data.transaction || !data.requestId) throw new Error(data.error || data.errorMessage || 'No executable route was returned for this pair.');
  return {data,inputMint,outputMint,amount};
}
function renderQuote(order) {
  const d = order.data;
  const out = formatTokenUnits(d.outAmount, order.outputMint.decimals);
  const impact = d.priceImpactPct ?? d.priceImpact ?? 'not provided';
  const fee = d.platformFee?.amount
    ? (d.platformFee.feeBps ?? 0) + ' bps platform fee (' + d.platformFee.amount + ' smallest units of ' + (d.platformFee.feeMint || 'unknown mint') + ')'
    : 'No Olympus referral fee configured';
  $('swapQuoteResult').textContent =
    'LIVE QUOTE — ' + $('swapAmount').value + ' token units in; estimated ' + out +
    ' token units out. Router: ' + (d.router || 'Jupiter') + '. Price impact: ' + impact +
    '. Fee detail: ' + fee + '. Check the mint addresses and wallet popup before signing.';
  latestOrder = order;
  quoteTimestamp = Date.now();
  $('executeSwap').textContent = 'Review & sign swap';
  $('executeSwap').disabled = false;
}
async function quote() {
  if (busy) return;
  busy = true;
  $('getSwapQuote').disabled = true;
  $('executeSwap').disabled = true;
  $('swapQuoteResult').textContent = 'Checking mint addresses, token decimals and live Jupiter routes…';
  try {
    const order = await getOrder();
    renderQuote(order);
  } catch (error) {
    setStatus(error?.message || 'Quote request failed.');
  } finally {
    busy = false;
    $('getSwapQuote').disabled = false;
  }
}
async function executeSwap() {
  if (busy) return;
  if (!latestOrder || !walletProvider || !walletAddress) return setStatus('Get a fresh quote and connect your wallet first.');
  busy = true;
  $('executeSwap').disabled = true;
  $('getSwapQuote').disabled = true;
  try {
    // If the displayed quote is stale, fetch and display a fresh order first.
    // The user must click again to sign that newly displayed quote.
    if (Date.now() - quoteTimestamp > 20000) {
      const refreshed = await getOrder();
      renderQuote(refreshed);
      $('executeSwap').textContent = 'Sign refreshed quote';
      $('swapQuoteResult').textContent += ' The quote was refreshed; review these details, then press “Sign refreshed quote” to continue.';
      return;
    }
    const order = latestOrder;
    const transaction = VersionedTransaction.deserialize(fromBase64(order.data.transaction));
    const signed = await walletProvider.signTransaction(transaction);
    const signedTransaction = toBase64(signed.serialize());
    $('swapQuoteResult').textContent = 'Wallet signature received. Submitting signed transaction to Jupiter for landing…';
    const response = await fetch(EXECUTE_URL, {
      method:'POST',
      headers:{'content-type':'application/json',accept:'application/json'},
      body:JSON.stringify({signedTransaction,requestId:order.data.requestId})
    });
    const result = await response.json();
    if (!response.ok || result.status !== 'Success') {
      throw new Error(result.error || result.errorMessage || result.message || 'Swap was not confirmed by Jupiter.');
    }
    const signature = result.signature || '';
    $('swapQuoteResult').textContent = 'SWAP CONFIRMED on Solana mainnet. Transaction: ' + signature +
      (signature ? ' · https://solscan.io/tx/' + signature : '') +
      '. Input: ' + (result.inputAmountResult || result.totalInputAmount || 'see transaction') +
      '. Output: ' + (result.outputAmountResult || result.totalOutputAmount || 'see transaction') + '.';
    latestOrder = null;
  } catch (error) {
    setStatus('Swap not confirmed: ' + (error?.message || 'Unknown error') + '. Check your wallet and transaction history before retrying.');
  } finally {
    busy = false;
    $('getSwapQuote').disabled = false;
    $('executeSwap').disabled = !latestOrder;
  }
}
$('solanaConnect').addEventListener('click', () => connectWallet().catch(error => setStatus(error.message)));
$('getSwapQuote').addEventListener('click', quote);
$('executeSwap').addEventListener('click', executeSwap);
window.addEventListener('solana#initialized', () => {
  if (walletAddress) $('solanaWalletState').textContent = 'Wallet provider detected · ' + walletAddress.slice(0,5) + '…' + walletAddress.slice(-5);
});
