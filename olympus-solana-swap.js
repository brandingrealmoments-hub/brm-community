/* Olympus Exchange · Solana wallet + live quote desk
 * Stage 1 only: optional public-address connection and Jupiter quote retrieval.
 * No transaction is constructed, signed, submitted, or executed here.
 * Live swaps and fee collection remain disabled pending separate security review
 * and explicit Founder release approval.
 */
const section = document.createElement('section');
section.className = 'panel';
section.id = 'solanaSwapDesk';
section.innerHTML = `
  <div class="row"><h2>Solana live market desk</h2><span class="pill">LIVE QUOTES · READ-ONLY</span></div>
  <div class="notice good"><b>Solana integration restored in read-only mode.</b> Connect a wallet to display its public address, or request a live SOL/USDC quote. This desk cannot move funds or submit transactions.</div>
  <div class="row" style="gap:8px;flex-wrap:wrap">
    <div id="solanaWalletStatus" class="muted" style="font-size:12px;overflow-wrap:anywhere;flex:1">Wallet not connected · no wallet permission requested</div>
    <div class="controls"><button id="solanaWalletConnect">Connect wallet</button><button id="solanaWalletDisconnect" class="ghost" disabled>Disconnect</button></div>
  </div>
  <div class="field"><label for="solanaQuoteAmount">QUOTE AMOUNT · SOL</label><input id="solanaQuoteAmount" type="number" min="0.001" max="100" step="0.001" value="0.1"></div>
  <div class="controls"><button id="solanaGetQuote">Get live SOL → USDC quote</button><span id="solanaQuoteStatus" class="muted" aria-live="polite" style="align-self:center;font-size:11px">No quote requested.</span></div>
  <div id="solanaQuoteResult" class="notice" aria-live="polite">Jupiter Swap API v2 · quote-only request · no wallet or transaction required.</div>
  <p class="muted" style="font-size:11px">Wallet support: detected Phantom or Solflare browser extension. Wallet connection only shares the public address. Quotes use live routing data from Jupiter; output is indicative and may change.</p>
  <div class="notice danger"><b>Live swaps remain locked.</b> No transaction signing, transaction submission, platform fee collection, token minting, or liquidity actions are enabled. Those require separate transaction review and your explicit approval.</div>
`;
const host = document.querySelector('.layout > div');
if (host) host.appendChild(section);
const $ = id => document.getElementById(id);
let walletProvider = null;
let walletAddress = null;
let lastQuoteAt = 0;
const lifecycleProviders = new WeakSet();
const SOL_MINT = 'So11111111111111111111111111111111111111112';
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const shortAddress = value => value ? value.slice(0,4) + '…' + value.slice(-4) : '';
function findWallet() {
  const phantom = window.phantom?.solana || (window.solana?.isPhantom ? window.solana : null);
  if (phantom) return phantom;
  if (window.solflare) return window.solflare;
  return null;
}
function renderWallet() {
  $('solanaWalletStatus').textContent = walletAddress
    ? 'Connected · ' + shortAddress(walletAddress) + ' · public address only'
    : 'Wallet not connected · no wallet permission requested';
  $('solanaWalletConnect').disabled = !!walletAddress;
  $('solanaWalletDisconnect').disabled = !walletAddress;
}
function readPublicAddress(key) {
  if (!key) return null;
  const value = typeof key.toBase58 === 'function' ? key.toBase58() : String(key);
  return typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value) ? value : null;
}
function handleWalletAccountChanged(provider, publicKey) {
  if (provider !== walletProvider) return;
  const nextAddress = readPublicAddress(publicKey);
  walletAddress = nextAddress;
  renderWallet();
  if (!nextAddress) {
    walletProvider = null;
    $('solanaWalletStatus').textContent = 'Wallet account disconnected or unavailable. Reconnect to continue.';
  }
}
function handleWalletDisconnected(provider) {
  if (provider !== walletProvider) return;
  walletProvider = null;
  walletAddress = null;
  renderWallet();
  $('solanaWalletStatus').textContent = 'Wallet disconnected. No transaction was submitted.';
}
function attachWalletLifecycle(provider) {
  if (typeof provider.on !== 'function' || lifecycleProviders.has(provider)) return;
  lifecycleProviders.add(provider);
  provider.on('accountChanged', publicKey => handleWalletAccountChanged(provider, publicKey));
  provider.on('disconnect', () => handleWalletDisconnected(provider));
}
async function connectWallet() {
  const provider = findWallet();
  if (!provider || typeof provider.connect !== 'function') {
    $('solanaWalletStatus').textContent = 'No supported Solana browser wallet found. Install Phantom or Solflare, then reload this page.';
    return;
  }
  $('solanaWalletConnect').disabled = true;
  try {
    const response = await provider.connect();
    const key = response?.publicKey || provider.publicKey;
    const address = readPublicAddress(key);
    if (!address) throw new Error('Wallet did not return a public address.');
    walletProvider = provider;
    walletAddress = address;
    attachWalletLifecycle(provider);
    renderWallet();
    $('solanaWalletStatus').textContent = 'Connected · ' + walletAddress + ' · public address only';
  } catch (error) {
    walletProvider = null;
    walletAddress = null;
    renderWallet();
    $('solanaWalletStatus').textContent = 'Wallet connection was not completed: ' + (error?.message || 'request cancelled');
  }
}
async function disconnectWallet() {
  const provider = walletProvider;
  walletProvider = null;
  walletAddress = null;
  renderWallet();
  try {
    if (provider && typeof provider.disconnect === 'function') await provider.disconnect();
  } catch {}
  $('solanaWalletStatus').textContent = 'Wallet disconnected. No transaction was submitted.';
}
function toBaseUnits(value, decimals) {
  const text = String(value).trim();
  if (!/^\d+(\.\d+)?$/.test(text)) throw new Error('Enter a valid SOL amount.');
  const [whole, fraction = ''] = text.split('.');
  if (fraction.length > decimals) throw new Error('Amount supports up to ' + decimals + ' decimal places.');
  return (BigInt(whole) * (10n ** BigInt(decimals)) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals))).toString();
}
async function getQuote() {
  const now = Date.now();
  if (now - lastQuoteAt < 2200) {
    $('solanaQuoteStatus').textContent = 'Please wait briefly before requesting another quote.';
    return;
  }
  let amount;
  try {
    amount = toBaseUnits($('solanaQuoteAmount').value, 9);
    if (BigInt(amount) < 1000000n || BigInt(amount) > 100000000000n) throw new Error('Quote size must be between 0.001 and 100 SOL.');
  } catch (error) {
    $('solanaQuoteStatus').textContent = error.message;
    return;
  }
  lastQuoteAt = now;
  $('solanaGetQuote').disabled = true;
  $('solanaQuoteStatus').textContent = 'Requesting live Jupiter route…';
  $('solanaQuoteResult').textContent = 'Fetching current SOL/USDC route. No transaction is being created.';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const params = new URLSearchParams({inputMint:SOL_MINT,outputMint:USDC_MINT,amount});
    const response = await fetch('https://api.jup.ag/swap/v2/order?' + params.toString(), {headers:{accept:'application/json'},signal:controller.signal});
    if (!response.ok) throw new Error('Jupiter returned HTTP ' + response.status + '. Try again later.');
    const data = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Jupiter returned an invalid quote response.');
    if (data.transaction != null) throw new Error('A transaction payload was unexpectedly returned. It was rejected; no signing or submission is available.');
    if (data.inAmount != null && String(data.inAmount) !== amount) throw new Error('Jupiter quote input did not match the requested amount.');
    if (typeof data.outAmount !== 'string' || !/^\d+$/.test(data.outAmount) || BigInt(data.outAmount) <= 0n) {
      throw new Error(data.errorMessage || 'Jupiter did not return a valid positive output amount.');
    }
    const outputUnits = BigInt(data.outAmount);
    const outputWhole = outputUnits / 1000000n;
    const outputFraction = String(outputUnits % 1000000n).padStart(6, '0');
    const output = Number(outputWhole).toLocaleString() + '.' + outputFraction;
    const impactRaw = data.priceImpactPct != null ? Number(data.priceImpactPct) * 100 : Number(data.priceImpact);
    const impactPct = Number.isFinite(impactRaw) && Math.abs(impactRaw) <= 100 ? impactRaw : null;
    const impactText = impactPct == null ? 'not supplied' : impactPct.toFixed(4) + '%';
    $('solanaQuoteResult').innerHTML = '<b>Indicative output: ' + output + ' USDC</b><br><span class="muted">Route: ' +
      String(data.router || 'Jupiter routing').replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch])) +
      ' · Price impact: ' + impactText + '</span><br><small>Quote only · transaction: ' +
      (data.transaction === null ? 'not requested' : 'not used') + ' · ' + new Date().toLocaleTimeString() + '</small>';
    $('solanaQuoteStatus').textContent = 'Live quote received · not an executable order';
  } catch (error) {
    $('solanaQuoteStatus').textContent = error?.name === 'AbortError'
      ? 'Quote timed out after 12 seconds. Try again.'
      : 'Quote unavailable: ' + (error?.message || 'unknown error');
    $('solanaQuoteResult').textContent = 'No funds were accessed. The sandbox remains available.';
  } finally {
    clearTimeout(timeout);
    $('solanaGetQuote').disabled = false;
  }
}
$('solanaWalletConnect').addEventListener('click', connectWallet);
$('solanaWalletDisconnect').addEventListener('click', disconnectWallet);
$('solanaGetQuote').addEventListener('click', getQuote);
renderWallet();
