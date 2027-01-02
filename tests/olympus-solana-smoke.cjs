const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const source = require('node:fs').readFileSync(path.resolve('olympus-solana-swap.js'), 'utf8');
  assert.match(source, /new AbortController\(\)/, 'quote requests must be cancellable');
  assert.match(source, /setTimeout\(\(\) => controller\.abort\(\), 12000\)/, 'quote requests must have a 12-second timeout');
  assert.match(source, /functions\.invoke\('olympus-jupiter-quote'/, 'quotes must use the authenticated server proxy');
  assert.doesNotMatch(source, /api\.jup\.ag\/swap\/v2\/(order|execute)/, 'browser must not call Jupiter directly');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<main><div class="layout"><div id="primary"></div></div></main>');
    await page.evaluate(() => {
      window.__walletConnects = 0;
      window.__walletDisconnects = 0;
      window.__walletEvents = {};
      window.__walletListenerAdds = {};
      window.__invokes = [];
      window.solana = {
        isPhantom: true,
        connect: async () => {
          window.__walletConnects++;
          return { publicKey: { toBase58: () => '11111111111111111111111111111111' } };
        },
        disconnect: async () => { window.__walletDisconnects++; },
        on: (name, callback) => {
          window.__walletListenerAdds[name] = (window.__walletListenerAdds[name] || 0) + 1;
          window.__walletEvents[name] = callback;
        }
      };
      window.olympusSession = null;
      window.olympusSupabase = {
        functions: {
          invoke: async (name, options) => {
            if (!window.olympusSession) return {data:null,error:{message:'Unauthorized'}};
            window.__invokes.push({name, amount: options.body.amount});
            const n = window.__invokes.length;
            const quote = n === 1 ? {
              inputMint:'So11111111111111111111111111111111111111112',
              outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
              inAmount:'100000000', outAmount:'5912136', otherAmountThreshold:'5890000',
              priceImpact:0.076, router:'JupiterZ', routePlan:[{swapInfo:{label:'JupiterZ'}}],
              feeBps:4, platformFee:{feeBps:0,amount:'0'}, feeMint:null, transaction:null
            } : n === 2 ? {
              inputMint:'So11111111111111111111111111111111111111112',
              outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
              inAmount:'100000000', outAmount:'5912136', transaction:'unexpected-unsigned-transaction'
            } : {
              inputMint:'So11111111111111111111111111111111111111112',
              outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
              inAmount:'100000000', outAmount:'not-a-number', transaction:null
            };
            return {data:{schemaVersion:1,mode:'quote_only',quote},error:null};
          }
        }
      };
    });

    await page.addScriptTag({ path: path.resolve('olympus-solana-swap.js'), type: 'module' });
    assert.match(await page.locator('#solanaWalletStatus').innerText(), /Wallet not connected/);
    assert.equal(await page.evaluate(() => window.__walletConnects), 0, 'wallet must not connect automatically');

    await page.getByRole('button', { name: /Get live SOL/ }).click();
    await page.waitForFunction(() => document.querySelector('#solanaQuoteStatus')?.textContent.includes('Quote unavailable'));
    assert.match(await page.locator('#solanaQuoteStatus').innerText(), /Sign in with your email magic link/);
    assert.equal(await page.evaluate(() => window.__invokes.length), 0, 'unauthenticated request must not reach the quote function');

    await page.evaluate(() => { window.olympusSession = {access_token:'test-token',user:{id:'test-user'}}; });
    await page.waitForTimeout(2300);
    await page.getByRole('button', { name: /Get live SOL/ }).click();
    await page.waitForFunction(() => { const status = document.querySelector('#solanaQuoteStatus')?.textContent || ''; return status.includes('Live quote · expires in') || status.includes('Quote unavailable:'); });
    assert.match(await page.locator('#solanaQuoteStatus').innerText(), /Live quote · expires in/, 'authenticated quote failed: ' + await page.locator('#solanaQuoteStatus').innerText());
    const first = await page.evaluate(() => window.__invokes[0]);
    assert.equal(first.name, 'olympus-jupiter-quote');
    assert.equal(first.amount, '100000000');
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /5\.912136 USDC/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /Minimum output threshold/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /5\.890000 USDC/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /0\.0760%/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /JupiterZ/);
    assert.match(await page.locator('#solanaQuoteResult').innerText(), /Quote only · no transaction requested/);
    assert.equal(await page.locator('#solanaQuoteResult img').count(), 0, 'remote quote text must not inject HTML');

    await page.waitForTimeout(2300);
    await page.getByRole('button', { name: /Get live SOL/ }).click();
    await page.waitForFunction(() => document.querySelector('#solanaQuoteStatus')?.textContent.includes('Quote unavailable'));
    assert.match(await page.locator('#solanaQuoteStatus').innerText(), /transaction payload was unexpectedly returned/);

    await page.waitForTimeout(2300);
    await page.getByRole('button', { name: /Get live SOL/ }).click();
    await page.waitForFunction(() => document.querySelector('#solanaQuoteStatus')?.textContent.includes('Quote unavailable'));
    assert.match(await page.locator('#solanaQuoteStatus').innerText(), /valid positive output amount/);

    await page.getByRole('button', { name: 'Connect wallet' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('11111111111111111111111111111111'));
    assert.equal(await page.evaluate(() => window.__walletConnects), 1);
    assert.equal(await page.evaluate(() => typeof window.__walletEvents.accountChanged), 'function');
    assert.equal(await page.evaluate(() => typeof window.__walletEvents.disconnect), 'function');

    await page.evaluate(() => window.__walletEvents.accountChanged({toBase58:()=>'22222222222222222222222222222222'}));
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('2222…2222'));
    assert.match(await page.locator('#solanaWalletStatus').innerText(), /public address only/);

    await page.evaluate(() => window.__walletEvents.accountChanged('invalid-address'));
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('Reconnect to continue'));
    assert.equal(await page.locator('#solanaWalletDisconnect').isDisabled(), true, 'invalid account must clear the connected wallet');

    await page.getByRole('button', { name: 'Connect wallet' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('11111111111111111111111111111111'));
    assert.equal(await page.evaluate(() => window.__walletListenerAdds.accountChanged), 1, 'lifecycle listeners must not be duplicated on reconnect');
    assert.equal(await page.evaluate(() => window.__walletListenerAdds.disconnect), 1, 'disconnect listener must not be duplicated on reconnect');

    await page.evaluate(() => window.__walletEvents.disconnect());
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('Wallet disconnected'));
    assert.equal(await page.locator('#solanaWalletDisconnect').isDisabled(), true, 'disconnect event must clear wallet state');
    await page.evaluate(() => window.__walletEvents.accountChanged({toBase58:()=>'33333333333333333333333333333333'}));
    assert.match(await page.locator('#solanaWalletStatus').innerText(), /Wallet disconnected/, 'stale provider event must not restore a disconnected wallet');

    await page.getByRole('button', { name: 'Connect wallet' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('11111111111111111111111111111111'));

    await page.getByRole('button', { name: 'Disconnect' }).click();
    await page.waitForFunction(() => document.querySelector('#solanaWalletStatus')?.textContent.includes('Wallet not connected'));
    assert.equal(await page.evaluate(() => window.__walletDisconnects), 1);

    await page.waitForTimeout(2300);
    await page.locator('#solanaQuoteAmount').fill('101');
    await page.getByRole('button', { name: /Get live SOL/ }).click();
    assert.match(await page.locator('#solanaQuoteStatus').innerText(), /between 0\.001 and 100 SOL/);

    console.log('PASS: authenticated proxy only, auth gate, quote/minimum output/fees display, rejection of transaction payloads and malformed outputs, opt-in wallet connect/disconnect, amount bounds, and no remote HTML injection.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
