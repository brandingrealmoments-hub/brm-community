/* Olympus Exchange · Live swap desk — DISABLED pending independent security review.
 * This module intentionally contains no wallet connection, transaction signing,
 * Jupiter execution, or mainnet submission. The current product is sandbox-only.
 * Re-enable only after transaction construction/inspection, threat modelling,
 * browser tests, independent review, and explicit Founder release approval.
 */
const section = document.createElement('section');
section.className = 'panel';
section.id = 'solanaSwapDesk';
section.innerHTML = `
  <div class="row"><h2>Solana live swap desk</h2><span class="pill warn">DISABLED · NOT LIVE</span></div>
  <div class="notice danger"><b>Live trading is not available.</b> Wallet connections, quote signing, transaction submission, platform fees, and real-money swaps are disabled while the exchange undergoes security and compliance review.</div>
  <p class="muted" style="font-size:12px">The current exchange supports sandbox paper trading and read-only market discovery only. No wallet permissions are requested and no blockchain transactions can be submitted from this page.</p>
  <ul class="muted" style="font-size:12px;line-height:1.7">
    <li>Independent review of transaction construction and wallet signing is pending.</li>
    <li>Security tests, browser/device tests, and operational monitoring are pending.</li>
    <li>Founder approval is required before any live-trading feature is enabled.</li>
  </ul>
`;
const host = document.querySelector('.layout > div');
if (host) host.appendChild(section);
