const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<main><div class="layout"><div><section class="panel"><div id="feed"></div></section></div></div></main>');

    const searchResponses = [
      { status: 503, body: 'provider unavailable' },
      { status: 200, body: '{not valid json' },
      { abort: true }
    ];
    await page.route('https://api.dexscreener.com/latest/dex/search**', async route => {
      const next = searchResponses.shift();
      if (next.abort) return route.abort('failed');
      await route.fulfill({ status: next.status, contentType: 'application/json', body: next.body });
    });
    await page.route('https://api.dexscreener.com/token-profiles/latest/v1', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{
          chainId: 'solana',
          tokenAddress: '<img src=x onerror=alert(1)>',
          url: 'javascript:alert(2)',
          description: '<svg onload=alert(3)>',
          totalAmount: '<script>alert(4)</script>'
        }])
      });
    });
    await page.route('https://api.dexscreener.com/token-boosts/latest/v1', async route => {
      await route.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"rate limited"}' });
    });

    await page.addScriptTag({ path: path.resolve('olympus-live-tokens.js'), type: 'module' });
    await page.locator('#liveTokenQuery').fill('failure case');

    await page.getByRole('button', { name: 'Search live markets' }).click();
    await page.waitForFunction(() => document.querySelector('#liveTokenStatus')?.textContent.includes('HTTP 503'));
    assert.match(await page.locator('#liveTokenResults').innerText(), /read-only provider request failed/i);

    await page.waitForTimeout(1150);
    await page.getByRole('button', { name: 'Search live markets' }).click();
    await page.waitForFunction(() => document.querySelector('#liveTokenStatus')?.textContent.includes('Could not load live market data'));
    assert.match(await page.locator('#liveTokenResults').innerText(), /read-only provider request failed/i);

    await page.waitForTimeout(1150);
    await page.getByRole('button', { name: 'Search live markets' }).click();
    await page.waitForFunction(() => document.querySelector('#liveTokenStatus')?.textContent.includes('Could not load live market data'));
    assert.match(await page.locator('#liveTokenResults').innerText(), /read-only provider request failed/i);

    await page.waitForTimeout(1150);
    await page.getByRole('button', { name: 'Latest token profiles' }).click();
    await page.waitForFunction(() => document.querySelector('#liveTokenStatus')?.textContent.includes('1 live indexed profiles'));
    assert.equal(await page.locator('#liveTokenResults img, #liveTokenResults svg, #liveTokenResults script').count(), 0,
      'profile fields must not create executable HTML elements');
    assert.equal(await page.locator('#liveTokenResults a').getAttribute('href'), '#',
      'profile links must reject non-HTTPS URLs');
    assert.match(await page.locator('#liveTokenResults').innerText(), /img src=x onerror/);
    assert.match(await page.locator('#liveTokenResults').innerText(), /svg onload/);
    assert.match(await page.locator('#liveTokenResults').innerText(), /script/);

    await page.waitForTimeout(1150);
    await page.getByRole('button', { name: 'Latest boosted tokens' }).click();
    await page.waitForFunction(() => document.querySelector('#liveTokenStatus')?.textContent.includes('HTTP 429'));
    assert.match(await page.locator('#liveTokenResults').innerText(), /read-only discovery request failed/i);

    console.log('PASS: search HTTP, malformed JSON, network failure, profile escaping/link validation, and boost rate-limit handling.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
