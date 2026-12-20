/* Olympus Exchange · Live token discovery
 * Read-only public market lookup through DexScreener. No wallet, signing, or orders.
 * Search results are indexed trading pairs, not a complete new-launch feed.
 */
const panel = document.createElement('section');
panel.className = 'panel';
panel.id = 'liveTokenDiscovery';
panel.innerHTML = `
  <div class="row"><h2>Live token discovery</h2><span class="pill">READ-ONLY MARKET DATA</span></div>
  <p class="muted" style="font-size:12px">Search indexed tokens by ticker, name, or contract address. Data is separate from the simulated Mayhem bots and sandbox chart.</p>
  <div class="two">
    <div class="field"><label for="liveTokenQuery">TOKEN / TICKER / CONTRACT ADDRESS</label><input id="liveTokenQuery" autocomplete="off" placeholder="e.g. BONK or Solana mint address"></div>
    <div class="field"><label for="liveTokenChain">NETWORK</label><select id="liveTokenChain"><option value="solana">Solana</option><option value="">All networks</option><option value="ethereum">Ethereum</option><option value="base">Base</option><option value="bsc">BNB Chain</option></select></div>
  </div>
  <div class="controls"><button id="liveTokenSearch">Search live markets</button><button class="ghost" id="latestProfiles">Latest token profiles</button><button class="ghost" id="latestBoosts">Latest boosted tokens</button><span class="muted" id="liveTokenStatus" aria-live="polite" style="align-self:center;font-size:11px">No live search has been run.</span></div>
  <div id="liveTokenResults" style="margin-top:10px"></div>
  <div class="notice">Coverage note: Pump.fun and Moonshot tokens appear when DexScreener indexes them. Unpaired pre-graduation launches are not guaranteed. FOMO is not connected. No API keys, wallet permissions, or paid subscriptions are used.</div>
`;
const activity = document.getElementById('feed')?.closest('.panel');
if (activity?.parentElement) activity.parentElement.insertBefore(panel, activity);
else document.querySelector('.layout > div')?.appendChild(panel);

const $ = id => document.getElementById(id);
let discoveryBusy = false;
let lastDiscoveryRequestAt = 0;
const DISCOVERY_MIN_INTERVAL_MS = 1100;
function startDiscovery(button, message) {
  const now = Date.now();
  if (discoveryBusy) {
    $('liveTokenStatus').textContent = 'A market-data request is already running. Please wait.';
    return false;
  }
  const wait = DISCOVERY_MIN_INTERVAL_MS - (now - lastDiscoveryRequestAt);
  if (wait > 0) {
    $('liveTokenStatus').textContent = 'Please wait ' + (wait / 1000).toFixed(1) + 's before the next provider request.';
    return false;
  }
  discoveryBusy = true;
  lastDiscoveryRequestAt = now;
  ['liveTokenSearch','latestProfiles','latestBoosts'].forEach(id => { $(id).disabled = true; });
  $('liveTokenStatus').textContent = message;
  return true;
}
function finishDiscovery() {
  discoveryBusy = false;
  ['liveTokenSearch','latestProfiles','latestBoosts'].forEach(id => { $(id).disabled = false; });
}
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[ch]));
const money = value => {
  if (value == null || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return n >= 1
    ? '$' + n.toLocaleString(undefined, {maximumFractionDigits:4})
    : '$' + n.toPrecision(4);
};
async function fetchMarketJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {headers:{accept:'application/json'}, signal:controller.signal});
    if (!response.ok) throw new Error('Market data provider returned HTTP ' + response.status);
    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('Market data request timed out after 12 seconds.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
const compact = value => {
  if (value == null || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n)
    ? new Intl.NumberFormat(undefined, {notation:'compact', maximumFractionDigits:2}).format(n)
    : '—';
};
function safeHttps(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' ? url.href : '#';
  } catch {
    return '#';
  }
}
function launchpad(pair) {
  const id = String(pair.dexId || '').toLowerCase();
  const labels = (pair.labels || []).join(' ').toLowerCase();
  if (id.includes('pump') || labels.includes('pump.fun')) return 'Pump.fun';
  if (id.includes('moonshot') || labels.includes('moonshot')) return 'Moonshot';
  return pair.dexId || 'DEX pair';
}
function attachCopyButtons(root) {
  root.querySelectorAll('.copyLiveMint').forEach(button => button.addEventListener('click', async () => {
    const address = button.dataset.address || '';
    if (!address) { button.textContent = 'No address'; return; }
    try {
      await navigator.clipboard.writeText(address);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Copy unavailable';
    }
  }));
}
function renderPairs(pairs) {
  const results = $('liveTokenResults');
  if (!pairs.length) {
    results.innerHTML = '<p class="muted">No indexed trading pairs matched this search and network. Try a contract address or another network.</p>';
    return;
  }
  results.innerHTML = pairs.slice(0,20).map(pair => {
    const base = pair.baseToken || {};
    const change = Number(pair.priceChange?.h24);
    const changeText = Number.isFinite(change) ? (change >= 0 ? '+' : '') + change.toFixed(2) + '%' : '—';
    const changeClass = Number.isFinite(change) && change >= 0 ? 'up' : 'down';
    const chain = escapeHTML(pair.chainId || 'unknown');
    const address = escapeHTML(base.address || '');
    const link = escapeHTML(safeHttps(pair.url));
    return `<div class="coinrow" style="align-items:flex-start">
      <div style="min-width:0;flex:1">
        <div class="coinname">${escapeHTML(base.name || 'Unknown token')} <span class="muted">${escapeHTML(base.symbol || '')}</span></div>
        <small>${chain} · ${escapeHTML(launchpad(pair))} · ${escapeHTML(pair.pairAddress || '').slice(0,12)}…</small>
        <div class="muted" style="font-size:10px;overflow-wrap:anywhere;margin-top:4px">${address}</div>
        <div class="controls" style="margin-top:7px"><a href="${link}" target="_blank" rel="noopener noreferrer">View pair ↗</a><button class="ghost copyLiveMint" data-address="${address}" style="padding:5px 8px;font-size:10px">Copy contract</button></div>
      </div>
      <div style="text-align:right;white-space:nowrap">
        <b>${money(pair.priceUsd)}</b>
        <div class="${changeClass}" style="font-size:11px">${changeText} 24h</div>
        <small>Liquidity ${compact(pair.liquidity?.usd)}</small><br>
        <small>Volume ${compact(pair.volume?.h24)}</small>
      </div>
    </div>`;
  }).join('');
  attachCopyButtons(results);
}
async function fetchDiscovery(kind) {
  const button = kind === 'profiles' ? $('latestProfiles') : $('latestBoosts');
  if (!startDiscovery(button, kind === 'profiles' ? 'Loading latest token profiles…' : 'Loading latest boosted tokens…')) return;
  $('liveTokenResults').innerHTML = '';
  const endpoint = kind === 'profiles'
    ? 'https://api.dexscreener.com/token-profiles/latest/v1'
    : 'https://api.dexscreener.com/token-boosts/latest/v1';
  try {
    const rows = await fetchMarketJson(endpoint);
    const chain = $('liveTokenChain').value;
    const filtered = (Array.isArray(rows) ? rows : []).filter(row => !chain || row.chainId === chain).slice(0,30);
    if (!filtered.length) {
      $('liveTokenResults').innerHTML = '<p class="muted">No results for this network in the current indexed feed.</p>';
    } else {
      $('liveTokenResults').innerHTML = filtered.map(row => {
        const address = escapeHTML(row.tokenAddress || '');
        const url = escapeHTML(safeHttps(row.url));
        const desc = escapeHTML((row.description || '').slice(0,180));
        const boost = row.totalAmount != null ? '<small>Boost total: ' + escapeHTML(row.totalAmount) + '</small>' : '';
        return '<div class="coinrow" style="align-items:flex-start"><div style="min-width:0;flex:1"><b>' +
          escapeHTML(row.chainId || 'unknown') + ' · ' + address.slice(0,12) + '…</b><div class="muted" style="font-size:10px;overflow-wrap:anywhere">' +
          address + '</div><small>' + desc + '</small><div class="controls" style="margin-top:6px"><a href="' +
          url + '" target="_blank" rel="noopener noreferrer">Open token profile ↗</a><button class="ghost copyLiveMint" data-address="' +
          address + '" style="padding:5px 8px;font-size:10px">Copy contract</button></div></div><div style="text-align:right">' +
          boost + '</div></div>';
      }).join('');
      attachCopyButtons($('liveTokenResults'));
    }
    $('liveTokenStatus').textContent = filtered.length + ' live indexed ' + kind + ' · fetched ' + new Date().toLocaleTimeString();
  } catch (error) {
    $('liveTokenStatus').textContent = 'Could not load discovery feed: ' + (error?.message || 'unknown error');
    $('liveTokenResults').innerHTML = '<p class="muted">The read-only discovery request failed. Existing sandbox trading is unaffected.</p>';
  } finally {
    finishDiscovery();
  }
}
async function search() {
  const query = $('liveTokenQuery').value.trim();
  if (query.length < 2) {
    $('liveTokenStatus').textContent = 'Enter at least 2 characters or a token address.';
    return;
  }
  const button = $('liveTokenSearch');
  if (!startDiscovery(button, 'Fetching indexed live market pairs…')) return;
  $('liveTokenResults').innerHTML = '';
  try {
    const endpoint = 'https://api.dexscreener.com/latest/dex/search?q=' + encodeURIComponent(query);
    const payload = await fetchMarketJson(endpoint);
    const chain = $('liveTokenChain').value;
    const pairs = (Array.isArray(payload.pairs) ? payload.pairs : [])
      .filter(pair => !chain || pair.chainId === chain)
      .sort((a,b) => Number(b.liquidity?.usd || 0) - Number(a.liquidity?.usd || 0));
    renderPairs(pairs);
    $('liveTokenStatus').textContent = pairs.length + ' indexed pair(s) · fetched ' + new Date().toLocaleTimeString();
  } catch (error) {
    $('liveTokenStatus').textContent = 'Could not load live market data: ' + (error?.message || 'unknown error');
    $('liveTokenResults').innerHTML = '<p class="muted">The read-only provider request failed. The sandbox exchange and paper trading remain available.</p>';
  } finally {
    finishDiscovery();
  }
}
$('liveTokenSearch').addEventListener('click', search);
$('latestProfiles').addEventListener('click', () => fetchDiscovery('profiles'));
$('latestBoosts').addEventListener('click', () => fetchDiscovery('boosts'));
$('liveTokenQuery').addEventListener('keydown', event => { if (event.key === 'Enter') search(); });
