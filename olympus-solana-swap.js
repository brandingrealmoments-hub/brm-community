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
  <div class="notice good"><b>Solana integration · authenticated quote-only mode.</b> Sign in to request a server-relayed SOL/USDC quote. Wallet connection displays your public address only; no transaction is created, signed, or submitted.</div>
  <div class="row" style="gap:8px;flex-wrap:wrap">
    <div id="solanaWalletStatus" class="muted" style="font-size:12px;overflow-wrap:anywhere;flex:1">Wallet not connected · no wallet permission requested</div>
    <div class="controls"><button id="solanaWalletConnect">Connect wallet</button><button id="solanaWalletDisconnect" class="ghost" disabled>Disconnect</button></div>
  </div>
  <div id="solanaWalletBalance" class="notice">SOL balance · not yet checked. Wallet connection is read-only.</div>
  <div class="notice">Network fee estimate unavailable in quote-only mode. An accurate estimate requires a real transaction message; no transaction is created here.</div>
  <div class="field"><label for="solanaQuoteAmount">QUOTE AMOUNT · SOL</label><input id="solanaQuoteAmount" type="number" min="0.001" max="100" step="0.001" value="0.1"></div>
  <div class="field"><label for="solanaSlippageCeiling">MAXIMUM SLIPPAGE · REVIEW LIMIT</label><select id="solanaSlippageCeiling"><option value="25">0.25%</option><option value="50">0.50%</option><option value="100" selected>1.00% · default</option><option value="200">2.00%</option><option value="300">3.00% · hard maximum</option></select></div>
  <div class="controls"><button id="solanaGetQuote">Get live SOL → USDC quote</button><span id="solanaQuoteStatus" class="muted" aria-live="polite" style="align-self:center;font-size:11px">No quote requested.</span></div>
  <div id="solanaQuoteResult" class="notice" aria-live="polite">Jupiter Swap API v2 · quote-only request · no wallet or transaction required.</div>
  <div class="controls"><button id="solanaReviewSwap" disabled>Review swap intent</button></div>
  <div id="solanaSwapReview" class="notice" aria-live="polite">Preflight only: connect your wallet and request a fresh quote to review a swap intent. No transaction is prepared or signed.</div>
  <div class="controls"><button id="solanaConfirmReview" disabled>Confirm review · test only</button></div>
  <p class="muted" style="font-size:11px">Wallet support: detected Phantom or Solflare browser extension. Wallet connection only shares the public address. Quotes are relayed through an authenticated Olympus server function; output is indicative and may change.</p>
  <div class="notice danger"><b>Live swaps remain locked.</b> No transaction signing, transaction submission, platform fee collection, token minting, or liquidity actions are enabled. Those require separate transaction review and your explicit approval.</div>
`;
const host = document.querySelector('.layout > div');
if (host) host.appendChild(section);
const $ = id => document.getElementById(id);
let walletProvider = null;
let walletAddress = null;
let lastQuoteAt = 0;
let latestQuote = null;
let latestReview = null;
let activeQuoteController = null;
let quoteRequestSequence = 0;
let quoteExpiryTimer = null;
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
  updateReviewControls();
}
const lifecycleProviders = new WeakSet();
function readPublicAddress(key) {
  let address;
  try {
    address = typeof key?.toBase58 === 'function' ? key.toBase58() : String(key ?? '');
  } catch {
    return null;
  }
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) ? address : null;
}
function handleWalletAccountChanged(provider, key) {
  if (provider !== walletProvider) return;
  const nextAddress = readPublicAddress(key);
  walletAddress = nextAddress;
  latestReview = null;
  renderWallet();
  if (!nextAddress) {
    walletProvider = null;
    $('solanaWalletBalance').textContent = 'Wallet account unavailable · reconnect to continue.';
    $('solanaSwapReview').textContent = 'Wallet account unavailable. The previous review was invalidated.';
    $('solanaWalletStatus').textContent = 'Wallet account disconnected or unavailable. Reconnect to continue.';
    return;
  }
  $('solanaWalletBalance').textContent = 'Wallet changed · refreshing read-only balance…';
  void refreshWalletBalance();
  $('solanaSwapReview').textContent = 'Wallet account changed. The previous review was invalidated; review the swap again before confirming.';
}
function handleWalletDisconnected(provider) {
  if (provider !== walletProvider) return;
  walletProvider = null;
  walletAddress = null;
  latestReview = null;
  renderWallet();
  $('solanaWalletBalance').textContent = 'Wallet disconnected · no balance request active.';
  $('solanaSwapReview').textContent = 'Wallet disconnected. The previous review was invalidated.';
  $('solanaWalletStatus').textContent = 'Wallet disconnected. No transaction was submitted.';
}
function attachWalletLifecycle(provider) {
  if (typeof provider.on !== 'function' || lifecycleProviders.has(provider)) return;
  lifecycleProviders.add(provider);
  provider.on('accountChanged', key => handleWalletAccountChanged(provider, key));
  provider.on('disconnect', () => handleWalletDisconnected(provider));
}
async function refreshWalletBalance() {
  const address = walletAddress;
  if (!address) return;
  const status = $('solanaWalletBalance');
  status.textContent = 'Checking public SOL balance…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('https://api.mainnet-beta.solana.com', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({jsonrpc:'2.0',id:1,method:'getBalance',params:[address,{commitment:'confirmed'}]}),
      signal: controller.signal
    });
    if (!response.ok) throw new Error('Solana RPC returned HTTP ' + response.status);
    const payload = await response.json();
    if (walletAddress !== address) return;
    if (payload?.error || !Number.isSafeInteger(payload?.result?.value) || payload.result.value < 0) {
      throw new Error('RPC did not return a valid balance.');
    }
    const sol = (payload.result.value / 1e9).toFixed(9);
    status.textContent = 'Read-only wallet balance · ' + sol + ' SOL · confirmed RPC snapshot. This is not a spendable-balance guarantee.';
  } catch (error) {
    if (walletAddress === address) status.textContent =
      'SOL balance unavailable · ' + (error?.name === 'AbortError' ? 'RPC request timed out.' : (error?.message || 'RPC request failed.'));
  } finally {
    clearTimeout(timeout);
  }
}
function handleWalletDisconnect() {
  walletProvider = null;
  walletAddress = null;
  latestReview = null;
  renderWallet();
  $('solanaWalletBalance').textContent = 'Wallet disconnected · no balance request active.';
  $('solanaSwapReview').textContent = 'Wallet disconnected. The previous review was invalidated.';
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
    if (!key) throw new Error('Wallet did not return a public address.');
    const address = readPublicAddress(key);
    if (!address) throw new Error('Wallet did not return a valid public address.');
    walletProvider = provider;
    walletAddress = address;
    attachWalletLifecycle(provider);
    renderWallet();
    void refreshWalletBalance();
    $('solanaWalletStatus').textContent = 'Connected · ' + walletAddress + ' · public address only';
    latestReview = null;
    updateReviewControls();
  } catch (error) {
    $('solanaWalletStatus').textContent = 'Wallet connection was not completed: ' + (error?.message || 'request cancelled');
    $('solanaWalletConnect').disabled = false;
  }
}
async function disconnectWallet() {
  const provider = walletProvider;
  walletProvider = null;
  walletAddress = null;
  latestReview = null;
  renderWallet();
  $('solanaWalletBalance').textContent = 'Wallet disconnected · no balance request active.';
  $('solanaSwapReview').textContent = 'Wallet disconnected. The previous review was invalidated; reconnect and review a fresh quote before continuing.';
  try {
    if (provider && typeof provider.disconnect === 'function') await provider.disconnect();
  } catch {}
}

function clearQuoteExpiryTimer() {
  if (quoteExpiryTimer !== null) clearInterval(quoteExpiryTimer);
  quoteExpiryTimer = null;
}
function expireQuoteIfNeeded() {
  if (!latestQuote || Date.now() - latestQuote.receivedAt < 30000) return false;
  clearQuoteExpiryTimer();
  latestQuote = null;
  latestReview = null;
  updateReviewControls();
  $('solanaQuoteStatus').textContent = 'Quote expired · request a fresh quote to continue.';
  $('solanaQuoteResult').textContent = 'The 30-second quote window has ended. No transaction was created.';
  $('solanaSwapReview').textContent = 'Quote expired. Request a fresh quote before reviewing.';
  return true;
}
function startQuoteExpiryTimer() {
  clearQuoteExpiryTimer();
  const tick = () => {
    if (expireQuoteIfNeeded()) return;
    const remaining = Math.max(0, 30 - Math.floor((Date.now() - latestQuote.receivedAt) / 1000));
    $('solanaQuoteStatus').textContent = 'Live quote · expires in ' + remaining + 's · quote only';
  };
  tick();
  quoteExpiryTimer = setInterval(tick, 1000);
}
function updateReviewControls() {
  const fresh = !!latestQuote && Date.now() - latestQuote.receivedAt < 30000;
  $('solanaReviewSwap').disabled = !walletAddress || !fresh;
  $('solanaConfirmReview').disabled = !latestReview || latestReview.walletAddress !== walletAddress;
}
function selectedSlippageCeilingBps() {
  const value = Number($('solanaSlippageCeiling')?.value);
  return Number.isInteger(value) && value >= 25 && value <= 300 ? value : 100;
}
function quoteWithinSlippageCeiling(data) {
  if (!data || typeof data.outAmount !== 'string' || !/^\d+$/.test(data.outAmount) ||
      typeof data.otherAmountThreshold !== 'string' || !/^\d+$/.test(data.otherAmountThreshold)) return false;
  const output = BigInt(data.outAmount);
  const minimum = BigInt(data.otherAmountThreshold);
  const ceiling = BigInt(selectedSlippageCeilingBps());
  return output > 0n && minimum > 0n && minimum * 10000n >= output * (10000n - ceiling);
}
function beginSwapReview() {
  if (!walletAddress) {
    $('solanaSwapReview').textContent = 'Connect your wallet first. No transaction has been prepared.';
    return;
  }
  if (!latestQuote || Date.now() - latestQuote.receivedAt > 30000) {
    latestQuote = null;
    latestReview = null;
    updateReviewControls();
    $('solanaSwapReview').textContent = 'Quote expired. Request a fresh quote before reviewing. No transaction has been prepared.';
    return;
  }
  const q = latestQuote.data;
  if (!quoteWithinSlippageCeiling(q)) {
    latestReview = null;
    updateReviewControls();
    $('solanaSwapReview').textContent = 'Quote exceeds the selected slippage ceiling. Choose a wider limit or request a new quote. No transaction has been prepared.';
    return;
  }
  if (!q || q.transaction != null || !/^\d+$/.test(String(q.outAmount)) ||
      !/^\d+$/.test(String(q.otherAmountThreshold || ''))) {
    $('solanaSwapReview').textContent = 'Quote is missing required safe-review fields. No transaction has been prepared.';
    return;
  }
  latestReview = Object.freeze({
    schemaVersion: 1,
    mode: 'quote_review_only',
    walletAddress,
    destinationAddress: walletAddress,
    feePayerAddress: walletAddress,
    maximumSlippageBps: selectedSlippageCeilingBps(),
    inputMint: SOL_MINT,
    outputMint: USDC_MINT,
    inputLamports: latestQuote.amount,
    quotedOutputBaseUnits: q.outAmount,
    minimumOutputBaseUnits: q.otherAmountThreshold,
    quoteReceivedAt: latestQuote.receivedAt,
    quoteExpiresAt: latestQuote.receivedAt + 30000
  });
  const input = (BigInt(latestReview.inputLamports) / 1000000000n).toString() + '.' +
    String(BigInt(latestReview.inputLamports) % 1000000000n).padStart(9, '0');
  const output = (BigInt(q.outAmount) / 1000000n).toString() + '.' +
    String(BigInt(q.outAmount) % 1000000n).padStart(6, '0');
  const minimum = (BigInt(q.otherAmountThreshold) / 1000000n).toString() + '.' +
    String(BigInt(q.otherAmountThreshold) % 1000000n).padStart(6, '0');
  $('solanaSwapReview').textContent =
    'REVIEW ONLY · Wallet ' + shortAddress(walletAddress) + ' · Spend ' + input +
    ' SOL · Indicative receive ' + output + ' USDC · Minimum threshold ' + minimum +
    ' USDC · Quote expires in 30 seconds. This is not an executable transaction.';
  $('solanaConfirmReview').disabled = false;
}
function confirmSwapReview() {
  if (!latestReview || latestReview.walletAddress !== walletAddress ||
      latestReview.destinationAddress !== walletAddress || latestReview.feePayerAddress !== walletAddress ||
      latestReview.maximumSlippageBps !== selectedSlippageCeilingBps() ||
      Date.now() - latestReview.quoteReceivedAt > 30000) {
    latestReview = null;
    updateReviewControls();
    $('solanaSwapReview').textContent = 'Review is no longer valid. Request a fresh quote and review again.';
    return;
  }
  $('solanaSwapReview').textContent += ' · LOCAL TEST CONFIRMATION RECORDED. No blockchain transaction was created, signed, submitted, or sent.';
  $('solanaConfirmReview').disabled = true;
  latestReview = null;
  updateReviewControls();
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
  clearQuoteExpiryTimer();
  activeQuoteController?.abort();
  const requestId = ++quoteRequestSequence;
  latestQuote = null;
  latestReview = null;
  updateReviewControls();
  $('solanaGetQuote').disabled = true;
  $('solanaQuoteStatus').textContent = 'Requesting live Jupiter route…';
  $('solanaQuoteResult').textContent = 'Fetching current SOL/USDC route. No transaction is being created.';
  const controller = new AbortController();
  activeQuoteController = controller;
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const session = window.olympusSession;
    const client = window.olympusSupabase;
    if (!client || !session?.access_token || !session?.user?.id) {
      throw new Error('Sign in with your email magic link before requesting a live quote.');
    }
    const {data: quote, error: quoteError} = await client.functions.invoke('olympus-jupiter-quote', {
      body: {amount},
      signal: controller.signal
    });
    if (requestId !== quoteRequestSequence) return;
    if (quoteError) throw new Error(quoteError.message || 'The authenticated quote service is unavailable.');
    if (!quote || typeof quote !== 'object' || Array.isArray(quote) || quote.schemaVersion !== 1 || quote.mode !== 'quote_only') {
      throw new Error('Olympus quote service returned an unsupported response schema.');
    }
    const data = quote.quote;
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Olympus quote service returned an invalid response.');
    if (data.transaction != null) throw new Error('A transaction payload was unexpectedly returned. It was rejected; no signing or submission is available.');
    if (data.inputMint !== SOL_MINT || data.outputMint !== USDC_MINT) {
      throw new Error('Jupiter quote mint pair did not match the approved SOL/USDC market.');
    }
    if (typeof data.inAmount !== 'string' || !/^\d+$/.test(data.inAmount) || data.inAmount !== amount) {
      throw new Error('Jupiter quote input did not exactly match the requested SOL amount.');
    }
    if (typeof data.outAmount !== 'string' || !/^\d+$/.test(data.outAmount) || BigInt(data.outAmount) <= 0n) {
      throw new Error(data.errorMessage || 'Jupiter did not return a valid positive output amount.');
    }
    if (typeof data.otherAmountThreshold !== 'string' || !/^\d+$/.test(data.otherAmountThreshold) ||
        BigInt(data.otherAmountThreshold) <= 0n || BigInt(data.otherAmountThreshold) > BigInt(data.outAmount)) {
      throw new Error('Jupiter quote minimum-output threshold is missing or inconsistent. The quote was rejected.');
    }
    const impactRaw = data.priceImpact != null ? Number(data.priceImpact) :
      data.priceImpactPct != null ? Number(data.priceImpactPct) * 100 : null;
    if (impactRaw !== null && (!Number.isFinite(impactRaw) || impactRaw < 0 || impactRaw > 100)) {
      throw new Error('Jupiter quote price impact is malformed or outside the supported 0–100% range.');
    }
    if (data.routePlan != null && (!Array.isArray(data.routePlan) || data.routePlan.length > 12 ||
        data.routePlan.some(step => !step || typeof step !== 'object' || Array.isArray(step) ||
          !step.swapInfo || typeof step.swapInfo !== 'object' ||
          (step.swapInfo.label != null && (typeof step.swapInfo.label !== 'string' || step.swapInfo.label.length > 80))))) {
      throw new Error('Jupiter quote route plan is malformed or exceeds the supported route limit.');
    }
    const validBps = value => value == null || ((typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 10000);
    if (!validBps(data.feeBps) || (data.platformFee != null &&
        (typeof data.platformFee !== 'object' || Array.isArray(data.platformFee) ||
         !validBps(data.platformFee.feeBps) ||
         (data.platformFee.amount != null && (typeof data.platformFee.amount !== 'string' || !/^\d+$/.test(data.platformFee.amount)))))) {
      throw new Error('Jupiter quote fee metadata is malformed or outside supported bounds.');
    }
    if (data.feeMint != null && (typeof data.feeMint !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(data.feeMint))) {
      throw new Error('Jupiter quote fee mint metadata is malformed.');
    }
    if (!quoteWithinSlippageCeiling(data)) {
      throw new Error('Jupiter quote minimum output exceeds the selected slippage ceiling. Increase the limit only if you accept the additional price risk, or request a new quote.');
    }
    const outputUnits = BigInt(data.outAmount);
    const outputWhole = outputUnits / 1000000n;
    const outputFraction = String(outputUnits % 1000000n).padStart(6, '0');
    const output = Number(outputWhole).toLocaleString() + '.' + outputFraction;
    const minimumRaw = data.otherAmountThreshold;
    const minimumUnits = typeof minimumRaw === 'string' && /^\d+$/.test(minimumRaw) ? BigInt(minimumRaw) : null;
    const minimumOutput = minimumUnits === null ? 'Not supplied' :
      (minimumUnits / 1000000n).toLocaleString() + '.' + String(minimumUnits % 1000000n).padStart(6, '0') + ' USDC';
    // V2 priceImpact is already expressed in percentage points. The deprecated
    // priceImpactPct is a decimal ratio; multiply it by 100 only as a fallback.
    const impactPct = data.priceImpact != null && Number.isFinite(Number(data.priceImpact))
      ? Number(data.priceImpact)
      : data.priceImpactPct != null && Number.isFinite(Number(data.priceImpactPct))
        ? Number(data.priceImpactPct) * 100 : null;
    const impactText = impactPct == null ? 'Not supplied' : impactPct.toFixed(4) + '%';
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[ch]));
    const routeLabels = Array.isArray(data.routePlan)
      ? [...new Set(data.routePlan.map(step => step?.swapInfo?.label).filter(x => typeof x === 'string' && x.length))]
      : [];
    const routeText = routeLabels.length ? routeLabels.map(escapeHtml).join(' → ') : escapeHtml(data.router || 'Jupiter routing');
    const feeBps = data.feeBps != null && Number.isFinite(Number(data.feeBps)) ? Number(data.feeBps) : null;
    const platformFeeBps = data.platformFee?.feeBps != null && Number.isFinite(Number(data.platformFee.feeBps))
      ? Number(data.platformFee.feeBps) : null;
    // Fee amount is denominated in feeMint base units; do not label it USDC
    // or infer decimals without verified mint metadata.
    const platformFeeAmount = typeof data.platformFee?.amount === 'string' && /^\d+$/.test(data.platformFee.amount)
      ? data.platformFee.amount + ' base units'
      : 'Not supplied';
    const feeMint = data.feeMint || data.platformFee?.feeMint || null;
    const feeLines = [
      'Total swap fee rate: ' + (feeBps === null ? 'Not supplied' : feeBps + ' bps'),
      'Jupiter platform fee: ' + (platformFeeBps === null ? 'Not supplied' : platformFeeBps + ' bps'),
      'Jupiter fee amount: ' + platformFeeAmount,
      'Fee token mint: ' + (feeMint ? escapeHtml(feeMint) : 'Not supplied')
    ];
    $('solanaQuoteResult').innerHTML = '<b>Indicative output: ' + output + ' USDC</b>' +
      '<div class="row" style="margin-top:8px"><span>Minimum output threshold</span><b>' + minimumOutput + '</b></div>' +
      '<div class="row"><span>Price impact</span><b>' + impactText + '</b></div>' +
      '<div style="margin-top:8px"><b>Route</b><div class="muted">' + routeText + '</div></div>' +
      '<div style="margin-top:8px"><b>Fee breakdown</b><div class="muted">' + feeLines.map(escapeHtml).join('<br>') + '</div></div>' +
      '<small>Quote only · no transaction requested · ' + new Date().toLocaleTimeString() + '</small>';
    latestQuote = {amount, data, receivedAt: Date.now()};
    updateReviewControls();
    startQuoteExpiryTimer();
  } catch (error) {
    $('solanaQuoteStatus').textContent = error?.name === 'AbortError'
      ? 'Quote timed out after 12 seconds. Try again.'
      : 'Quote unavailable: ' + (error?.message || 'unknown error');
    clearQuoteExpiryTimer();
    latestQuote = null;
    latestReview = null;
    updateReviewControls();
    $('solanaQuoteResult').textContent = 'No funds were accessed. The sandbox remains available.';
  } finally {
    clearTimeout(timeout);
    if (requestId === quoteRequestSequence) {
      activeQuoteController = null;
      $('solanaGetQuote').disabled = false;
    }
  }
}
window.addEventListener('pagehide', () => {
  clearQuoteExpiryTimer();
  quoteRequestSequence++;
  activeQuoteController?.abort();
  activeQuoteController = null;
});
$('solanaWalletConnect').addEventListener('click', connectWallet);
$('solanaWalletDisconnect').addEventListener('click', disconnectWallet);
$('solanaGetQuote').addEventListener('click', getQuote);
$('solanaReviewSwap').addEventListener('click', beginSwapReview);
$('solanaConfirmReview').addEventListener('click', confirmSwapReview);
renderWallet();
