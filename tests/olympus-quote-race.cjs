const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage();
    await page.setContent('<main><div class="layout"><div id="primary"></div></div></main>');
    await page.evaluate(() => {
      window.olympusSession = {access_token:'test-token',user:{id:'test-user'}};
      window.__requests = [];
      window.olympusSupabase = {functions:{invoke:(name,options)=>new Promise(resolve=>{
        const request={name,options,resolve}; window.__requests.push(request);
      })}};
    });
    await page.addScriptTag({path:path.resolve('olympus-solana-swap.js'),type:'module'});
    await page.getByRole('button',{name:/Get live SOL/}).click();
    await page.waitForFunction(()=>window.__requests.length===1);
    await page.waitForTimeout(2300);
    await page.evaluate(()=>{document.querySelector('#solanaGetQuote').disabled=false;});
    await page.getByRole('button',{name:/Get live SOL/}).click();
    await page.waitForFunction(()=>window.__requests.length===2);
    assert.equal(await page.evaluate(()=>window.__requests[0].options.signal.aborted),true,'starting a newer quote must abort the older request');
    const makeQuote=(outAmount)=>({schemaVersion:1,mode:'quote_only',quote:{inputMint:'So11111111111111111111111111111111111111112',outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',inAmount:'100000000',outAmount,otherAmountThreshold:'900000',priceImpact:0,routePlan:[],router:'Test',feeBps:0,platformFee:null,feeMint:null,transaction:null}});
    await page.evaluate(()=>window.__requests[1].resolve({data:window.__raceQuote2,error:null}));
    // Install the second response payload and resolve the newer request.
    await page.evaluate(()=>window.__requests[1].resolve({data:{schemaVersion:1,mode:'quote_only',quote:{inputMint:'So11111111111111111111111111111111111111112',outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',inAmount:'100000000',outAmount:'2000000',otherAmountThreshold:'1900000',priceImpact:0,routePlan:[],router:'Test',feeBps:0,platformFee:null,feeMint:null,transaction:null}},error:null}));
    await page.waitForFunction(()=>document.querySelector('#solanaQuoteResult')?.textContent.includes('2.000000 USDC'));
    await page.evaluate(()=>window.__requests[0].resolve({data:{schemaVersion:1,mode:'quote_only',quote:{inputMint:'So11111111111111111111111111111111111111112',outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',inAmount:'100000000',outAmount:'1000000',otherAmountThreshold:'900000',priceImpact:0,routePlan:[],router:'Late stale response',feeBps:0,platformFee:null,feeMint:null,transaction:null}},error:null}));
    await page.waitForTimeout(100);
    assert.match(await page.locator('#solanaQuoteResult').innerText(),/2\.000000 USDC/,'late older response must not overwrite the latest quote');
    assert.doesNotMatch(await page.locator('#solanaQuoteResult').innerText(),/1\.000000 USDC/);
    console.log('PASS: newer quote aborts prior request and late stale response cannot overwrite current quote.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
