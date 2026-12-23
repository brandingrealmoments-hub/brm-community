const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const source = require('node:fs').readFileSync(path.resolve('olympus-solana-swap.js'), 'utf8');
  assert.match(source, /new AbortController\(\)/, 'Jupiter requests must be cancellable');
  assert.match(source, /setTimeout\(\(\) => controller\.abort\(\), 12000\)/, 'Jupiter quote requests must have a 12-second timeout');
  assert.match(source, /accountChanged/, 'wallet account changes must be observed');
  assert.match(source, /handleWalletDisconnected/, 'wallet disconnect events must clear stale connection state');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<main><div class="layout"><div id="primary"></div></div></main>');
    await page.evaluate(() => {
      window.__walletConnects = 0;
      window.__walletDisconnects = 0;
      window.__walletEvents = {};
      window.solana = {
        isPhantom: true,
        connect: async () => {
          window.__walletConnects++;
          return { publicKey: { toBase58: () => '11111111111111111111111111111111' } };
        },
        disconnect: async () => { window.__walletDisconnects++; },
        on: (name, callback) => { window.__walletEvents[name] = callback; }
      };
    });

    let requestedUrl = '';
    let quoteAttempt = 0;
    await page.route('https://api.jup.ag/swap/v2/order**', async route => {
      requestedUrl = route.request().url();
      quoteAttempt++;
      const payload = quoteAttempt === 1 ? {
        inputMint: 'So11111111111111111111111111111111111111112',
        outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        inAmount: '100000000',
        outAmount: '5912136',
        priceImpactPct: '0.00076',
        router: 'JupiterZ',
        transaction: null
      } : quoteAttempt === 2 ? {
        inAmount: '100000000', outAmount: '5912136', transaction: 'unexpected-unsigned-transaction'
      } : {
        inAmount: '100000000', outAmount: 'not-a-number', transaction: null
      };
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload)});
    });

    await page.addScriptTag({ path: path.resolve('olympus-solana-swap.js'), type: 'module' });
    assert.match(await page.locator('#solanaWalletStatus').innerText(), /Wallet not connected/);
    assert.equal(await page.evaluate(() => window.__walletConnects), 0, 'wallet must not connect automatically');

    await page.getByRole('button', { name: 'Connect wallet' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('11111111111111111111111111111111'));
    assert.equal(await page.evaluate(() => window.__walletConnects), 1);
    assert.equal(await page.evaluate(() => typeof window.__walletEvents.accountChanged), 'function');
    assert.equal(await page.evaluate(() => typeof window.__walletEvents.disconnect), 'function');

    await page.evaluate(() => window.__walletEvents.accountChanged({toBase58:()=> '22222222222222222222222222222222'}));
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('2222…2222'));
    assert.match(await page.locator('#solanaWalletStatus').innerText(), /public address only/);

    await page.evaluate(() => window.__walletEvents.accountChanged('not-a-valid-address'));
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('Reconnect to continue'));
    assert.equal(await page.locator('#solanaWalletDisconnect').isDisabled(), true, 'invalid wallet addresses must not remain connected');
    await page.getByRole('button', { name: 'Connect wallet' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('11111111111111111111111111111111'));

    await page.getByRole('button', { name: /Get live SOL/ }).click();
    await page.waitForFunction(() => document.querySelector('#solanaQuoteStatus')?.textContent.includes('Live quote received'));
    assert.match(requestedUrl, /amount=100000000/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /5\.912136 USDC/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /0\.0760%/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /transaction: not requested/);
    assert.equal(await page.locator('#solanaQuoteResult img').count(), 0, 'remote quote text must not inject HTML');

    await page.waitForTimeout(2300);
    await page.getByRole('button', { name: /Get live SOL/ }).click();
    await page.waitForFunction(() => document.querySelector('#solanaQuoteStatus')?.textContent.includes('Quote unavailable'));
    assert.match(await page.locator('#solanaQuoteStatus').innerText(), /transaction payload was unexpectedly returned/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /No funds were accessed/);

    await page.waitForTimeout(2300);
    await page.getByRole('button', { name: /Get live SOL/ }).click();
    await page.waitForFunction(() => document.querySelector('#solanaQuoteStatus')?.textContent.includes('Quote unavailable'));
    assert.match(await page.locator('#solanaQuoteStatus').innerText(), /valid positive output amount/);

    await page.evaluate(() => window.__walletEvents.accountChanged(null));
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('Reconnect to continue'));
    assert.equal(await page.locator('#solanaWalletDisconnect').isDisabled(), true);
    assert.equal(await page.locator('#solanaWalletConnect').isDisabled(), false);

    await page.getByRole('button', { name: 'Connect wallet' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('11111111111111111111111111111111'));
    await page.evaluate(() => window.__walletEvents.disconnect());
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('No transaction was submitted'));
    assert.equal(await page.locator('#solanaWalletDisconnect').isDisabled(), true);
    assert.equal(await page.locator('#solanaWalletConnect').isDisabled(), false);

    await page.getByRole('button', { name: 'Connect wallet' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('11111111111111111111111111111111'));
    await page.getByRole('button', { name: 'Disconnect' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('No transaction was submitted'));
    assert.equal(await page.evaluate(() => window.__walletDisconnects), 1);

    await page.waitForTimeout(2300);
    await page.locator('#solanaQuoteAmount').fill('101');
    await page.getByRole('button', { name: /Get live SOL/ }).click();
    assert.match(await page.locator('#solanaQuoteStatus').innerText(), /between 0\.001 and 100 SOL/);

    console.log('PASS: wallet opt-in, account-change/disconnect lifecycle, public address only, quote validation, rejection of transaction payloads, amount bounds, and no remote HTML injection.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
