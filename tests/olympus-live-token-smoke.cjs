const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<main><div class="layout"><div><section class="panel"><div id="feed"></div></section></div></div></main>');
    await page.route('https://api.dexscreener.com/latest/dex/search**', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          pairs: [{
            chainId: 'solana',
            dexId: 'test-dex',
            pairAddress: 'Pair123',
            url: 'javascript:alert(1)',
            baseToken: {
              name: '<img src=x onerror=alert(1)>',
              symbol: '<svg onload=alert(2)>',
              address: 'Mint123'
            },
            priceUsd: '0.25',
            priceChange: { h24: 12.5 },
            liquidity: { usd: 10000 },
            volume: { h24: 5000 }
          }]
        })
      });
    });

    await page.addScriptTag({ path: path.resolve('olympus-live-tokens.js'), type: 'module' });
    await page.locator('#liveTokenQuery').fill('test token');
    await page.getByRole('button', { name: 'Search live markets' }).click();
    await page.waitForFunction(() => document.querySelector('#liveTokenResults')?.textContent.includes('Mint123'));

    assert.equal(await page.locator('#liveTokenResults img, #liveTokenResults svg').count(), 0,
      'remote token fields must not create executable HTML elements');
    assert.equal(await page.locator('#liveTokenResults a').getAttribute('href'), '#',
      'non-HTTPS provider links must be rejected');
    assert.match(await page.locator('#liveTokenResults').innerText(), /img src=x onerror/);
    assert.match(await page.locator('#liveTokenResults').innerText(), /svg onload/);
    assert.equal(await page.evaluate(() => window.__xssTestExecuted || false), false);

    console.log('PASS: DexScreener token fields render as text and non-HTTPS links are rejected.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
