'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

function between(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  if (start < 0) throw new Error('Missing marker: ' + startMarker);
  const contentStart = start + startMarker.length;
  const end = source.indexOf(endMarker, contentStart);
  if (end < 0) throw new Error('Missing marker: ' + endMarker);
  return source.slice(contentStart, end);
}
function stripScripts(source) {
  let output = '';
  let cursor = 0;
  while (cursor < source.length) {
    const start = source.indexOf('<script', cursor);
    if (start < 0) return output + source.slice(cursor);
    output += source.slice(cursor, start);
    const end = source.indexOf('</script>', start);
    if (end < 0) throw new Error('Unclosed script tag in exchange page');
    cursor = end + '</script>'.length;
  }
  return output;
}

(async () => {
  const html = fs.readFileSync('olympus-exchange.html', 'utf8');
  const style = between(html, '<style>', '</style>');
  const body = between(html, '<body>', '</body>');
  const module = between(html, '<script type="module">', '</script>');
  const importStart = module.indexOf('import { createClient } from ');
  assert.ok(importStart >= 0, 'expected Supabase client import');
  const importEnd = module.indexOf('\n', importStart);
  assert.ok(importEnd >= 0, 'expected the Supabase import to occupy one line');
  const app = module.slice(0, importStart) + 'const createClient = () => window.__mockSupabase;' + module.slice(importEnd + 1);
  assert.notEqual(app, module, 'Supabase CDN import must be replaced with the test double');

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent('<style>' + style + '</style>' + stripScripts(body));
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

    await page.getByRole('button', { name: 'Pause' }).click();
    assert.equal(await page.locator('#marketState').innerText(), 'PAUSED');
    assert.match(await page.locator('#authStatus').innerText(), /Guest sandbox/);
    const initialWalletStatus = await page.locator('#solanaWalletStatus').innerText();
    assert.match(initialWalletStatus, /Wallet not connected/);
    assert.equal(initialWalletStatus.includes('Connected'), false, 'page load must not connect a wallet');
    assert.equal(await page.locator('#solanaWalletConnect').isDisabled(), false);
    assert.equal(await page.locator('#chart').count(), 1);
    assert.equal(await page.locator('#leaderboard .botline').count(), 8);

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
