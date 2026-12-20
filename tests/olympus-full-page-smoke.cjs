'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const html = fs.readFileSync('olympus-exchange.html', 'utf8');
  const style = html.match(/<style>([\\s\\S]*?)<\\/style>/)?.[1] || '';
  const body = html.match(/<body>([\\s\\S]*?)<\\/body>/)?.[1];
  const module = html.match(/<script type="module">([\\s\\S]*?)<\\/script>/)?.[1];
  assert.ok(body && module, 'full exchange body and app module must exist');
  const app = module.replace(/^import \\{ createClient \\} from '[^']+';?\\s*/, 'const createClient = () => window.__mockSupabase;\\n');
  assert.notEqual(app, module, 'Supabase CDN import must be replaced with the test double');

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent('<style>' + style + '</style>' + body.replace(/<script[\\s\\S]*?<\\/script>/g, ''));
    await page.evaluate(() => {
      window.__mockSupabase = {
        auth: {
          getSession: async () => ({ data: { session: null }, error: null }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          signInWithOtp: async () => ({ error: null }),
          signOut: async () => ({ error: null })
        }
      };
    });
    await page.addScriptTag({ content: app, type: 'module' });
    await page.addScriptTag({ path: path.resolve('olympus-live-tokens.js'), type: 'module' });
    await page.addScriptTag({ path: path.resolve('olympus-solana-swap.js'), type: 'module' });
    await page.waitForFunction(() => document.querySelector('#botCount')?.textContent === '1,000');
    await page.waitForFunction(() => document.querySelector('#solanaSwapDesk') && document.querySelector('#liveTokenDiscovery'));

    assert.match(await page.locator('#authStatus').innerText(), /Guest sandbox/);
    assert.match(await page.locator('#solanaWalletStatus').innerText(), /Wallet not connected/);
    assert.equal(await page.locator('#solanaWalletConnect').isDisabled(), false);
    assert.equal(await page.locator('#solanaWalletStatus').innerText().includes('Connected'), false,
      'page load must not connect a wallet');
    assert.equal(await page.locator('#chart').count(), 1);
    assert.equal(await page.locator('#leaderboard .botline').count(), 8);

    await page.getByRole('button', { name: 'Pause' }).click();
    assert.equal(await page.locator('#marketState').innerText(), 'PAUSED');
    await page.locator('#size').fill('100');
    await page.getByRole('button', { name: 'Paper buy' }).click();
    assert.match(await page.locator('#cash').innerText(), /9,900/);
    assert.equal(await page.locator('#positions').innerText(), '1');
    await page.getByRole('button', { name: 'Paper sell' }).click();
    assert.match(await page.locator('#cash').innerText(), /10,000/);
    assert.equal(await page.locator('#positions').innerText(), '0');
    assert.match(await page.locator('#tradeMsg').innerText(), /Guest demo only/);

    await page.getByRole('button', { name: 'Connect wallet' }).click();
    assert.match(await page.locator('#solanaWalletStatus').innerText(), /No supported Solana browser wallet found/);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(overflow, false, '390px mobile viewport must not horizontally overflow');

    console.log('PASS: complete exchange DOM, guest auth state, sandbox buy/sell, 1,000 bot UI, wallet opt-in, and 390px mobile layout.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
