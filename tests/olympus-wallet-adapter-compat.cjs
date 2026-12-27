const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const SOURCE = path.resolve('olympus-solana-swap.js');
const ADDRESS_A = '11111111111111111111111111111111';
const ADDRESS_B = 'Vote111111111111111111111111111111111111111';

async function exerciseProvider(browser, label, installProvider) {
  const page = await browser.newPage();
  try {
    await page.setContent('<main><div class="layout"><div id="primary"></div></div></main>');
    await page.evaluate(({address}) => {
      window.__providerCalls = {connect:0,disconnect:0,sign:0,send:0,handlers:{}};
      window.fetch = async () => ({ok:true,json:async()=>({jsonrpc:'2.0',id:1,result:{context:{slot:1},value:1000000000}})});
      window.__installWallet = (spec) => {
        const provider = {
          publicKey:null,
          connect:async()=>{window.__providerCalls.connect++;provider.publicKey={toBase58:()=>address};return {publicKey:provider.publicKey};},
          disconnect:async()=>{window.__providerCalls.disconnect++;},
          on:(name,fn)=>{(window.__providerCalls.handlers[name] ||= []).push(fn);},
          off:(name,fn)=>{window.__providerCalls.handlers[name]=(window.__providerCalls.handlers[name]||[]).filter(x=>x!==fn);},
          signTransaction:async()=>{window.__providerCalls.sign++;throw new Error('signing must remain unavailable');},
          sendTransaction:async()=>{window.__providerCalls.send++;throw new Error('submission must remain unavailable');}
        };
        if(spec==='phantom-namespaced') window.phantom={solana:provider};
        if(spec==='phantom-legacy') window.solana=Object.assign(provider,{isPhantom:true});
        if(spec==='solflare') window.solflare=provider;
      };
    }, {address:ADDRESS_A});
    await page.evaluate(installProvider);
    await page.addScriptTag({path:SOURCE,type:'module'});
    await page.getByRole('button',{name:'Connect wallet'}).click();
    await page.waitForFunction(()=>document.querySelector('#solanaWalletStatus')?.textContent.includes('Connected'));
    assert.match(await page.locator('#solanaWalletStatus').innerText(),/public address only|Connected/);
    assert.equal(await page.evaluate(()=>window.__providerCalls.connect),1, label+' connects once');
    assert.equal(await page.evaluate(()=>Object.keys(window.__providerCalls.handlers).includes('accountChanged')),true,label+' registers account-change listener');
    await page.evaluate((next)=>window.__providerCalls.handlers.accountChanged[0]({toBase58:()=>next}),ADDRESS_B);
    await page.waitForFunction(()=>document.querySelector('#solanaWalletStatus')?.textContent.includes('Vote…1111'));
    assert.match(await page.locator('#solanaSwapReview').innerText(),/account changed/i);
    await page.getByRole('button',{name:'Disconnect'}).click();
    await page.waitForFunction(()=>document.querySelector('#solanaWalletStatus')?.textContent.includes('Wallet not connected'));
    assert.match(await page.locator('#solanaSwapReview').innerText(),/previous review was invalidated/i,label+' clears stale review after disconnect');
    assert.equal(await page.evaluate(()=>window.__providerCalls.disconnect),1,label+' disconnects once');
    assert.equal(await page.evaluate(()=>window.__providerCalls.sign),0,label+' never signs');
    assert.equal(await page.evaluate(()=>window.__providerCalls.send),0,label+' never submits');
  } finally {
    await page.close();
  }
}

(async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    await exerciseProvider(browser,'Phantom namespaced',()=>window.__installWallet('phantom-namespaced'));
    await exerciseProvider(browser,'Phantom legacy',()=>window.__installWallet('phantom-legacy'));
    await exerciseProvider(browser,'Solflare',()=>window.__installWallet('solflare'));
    const page=await browser.newPage();
    await page.setContent('<main><div class="layout"><div id="primary"></div></div></main>');
    await page.addScriptTag({path:SOURCE,type:'module'});
    await page.getByRole('button',{name:'Connect wallet'}).click();
    assert.match(await page.locator('#solanaWalletStatus').innerText(),/No supported Solana browser wallet found/);
    console.log('PASS: Phantom namespaced, Phantom legacy, and Solflare connect/account-change/disconnect compatibility; no-wallet fallback; zero signing/submission calls.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
