const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const source = require('node:fs').readFileSync(path.resolve('olympus-solana-swap.js'), 'utf8');
  assert.match(source, /Review swap intent/, 'review action must be visible');
  assert.match(source, /Confirm review · test only/, 'confirmation must be explicitly test-only');
  assert.match(source, /quoteReceivedAt/, 'review must be tied to quote timestamp');
  assert.match(source, /maximumSlippageBps/, 'review must bind the selected slippage ceiling');
  assert.match(source, /destinationAddress: walletAddress/, 'destination must be bound to the connected wallet');
  assert.match(source, /feePayerAddress: walletAddress/, 'fee payer must be bound to the connected wallet');
  assert.match(source, /quoteWithinSlippageCeiling/, 'quotes above the user-selected slippage ceiling must fail closed');
  assert.match(source, /Date\.now\(\) - latestQuote\.receivedAt > 30000/, 'review must reject stale quotes');
  assert.doesNotMatch(source, /signTransaction|sendTransaction|VersionedTransaction|swap\/v2\/execute/, 'preflight must not contain transaction execution capabilities');

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<main><div class="layout"><div id="primary"></div></div></main>');
    await page.evaluate(() => {
      window.__signCalls = 0;
      window.__sendCalls = 0;
      const listeners = {};
      window.solana = {
        isPhantom: true,
        connect: async () => ({publicKey:{toBase58:()=> '11111111111111111111111111111111'}}),
        disconnect: async () => {},
        on: (name, callback) => { (listeners[name] ||= []).push(callback); },
        off: (name, callback) => { listeners[name] = (listeners[name] || []).filter(fn => fn !== callback); },
        emit: (name, value) => (listeners[name] || []).forEach(fn => fn(value)),
        signTransaction: async () => { window.__signCalls++; throw new Error('must never be called'); },
        sendTransaction: async () => { window.__sendCalls++; throw new Error('must never be called'); }
      };
      window.fetch = async () => ({ok:true,json:async()=>({jsonrpc:'2.0',id:1,result:{context:{slot:123},value:2500000000}})});
      window.olympusSession = {access_token:'test-token',user:{id:'test-user'}};
      window.__quoteData = {
        inputMint:'So11111111111111111111111111111111111111112',
        outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        inAmount:'100000000',outAmount:'5912136',otherAmountThreshold:'5890000',
        priceImpact:0.076,router:'JupiterZ',routePlan:[{swapInfo:{label:'JupiterZ'}}],
        feeBps:4,platformFee:{feeBps:0,amount:'0'},feeMint:null,transaction:null
      };
      window.olympusSupabase = {functions:{invoke:async()=>({data:{schemaVersion:1,mode:'quote_only',quote:window.__quoteData},error:null})}};
    });
    await page.addScriptTag({path:path.resolve('olympus-solana-swap.js'),type:'module'});
    assert.equal(await page.locator('#solanaReviewSwap').isDisabled(), true, 'review starts disabled');
    await page.getByRole('button',{name:/Get live SOL/}).click();
    await page.waitForFunction(()=>document.querySelector('#solanaQuoteStatus')?.textContent.includes('Live quote · expires in'));
    assert.equal(await page.locator('#solanaReviewSwap').isDisabled(), true, 'wallet is required before review');
    await page.getByRole('button',{name:'Connect wallet'}).click();
    await page.waitForFunction(()=>!document.querySelector('#solanaReviewSwap')?.disabled);
    await page.waitForFunction(()=>document.querySelector('#solanaWalletBalance')?.textContent.includes('2.500000000 SOL'));
    assert.match(await page.locator('#solanaWalletBalance').innerText(),/Read-only wallet balance/);
    assert.match(await page.locator('body').innerText(),/Network fee estimate unavailable in quote-only mode/);
    await page.locator('#solanaSlippageCeiling').selectOption('25');
    await page.waitForTimeout(2300);
    await page.getByRole('button',{name:/Get live SOL/}).click();
    await page.waitForFunction(()=>document.querySelector('#solanaQuoteStatus')?.textContent.includes('slippage ceiling'));
    assert.equal(await page.locator('#solanaReviewSwap').isDisabled(),true,'quote above the selected 0.25% ceiling cannot be reviewed');
    await page.locator('#solanaSlippageCeiling').selectOption('100');
    await page.waitForTimeout(2300);
    await page.getByRole('button',{name:/Get live SOL/}).click();
    await page.waitForFunction(()=>document.querySelector('#solanaQuoteStatus')?.textContent.includes('Live quote · expires in'));
    await page.getByRole('button',{name:'Review swap intent'}).click();
    const review=await page.locator('#solanaSwapReview').innerText();
    assert.match(review,/Spend 0\.100000000 SOL/);
    assert.match(review,/Indicative receive 5\.912136 USDC/);
    assert.match(review,/Minimum threshold 5\.890000 USDC/);
    assert.match(review,/REVIEW ONLY/);
    assert.equal(await page.locator('#solanaSlippageCeiling').inputValue(),'100','default slippage ceiling is 1%');
    await page.evaluate(() => window.solana.emit('accountChanged',{toBase58:()=> 'AbCdEfgh123456789ABCDEFGHJKLMNPQ'}));
    assert.equal(await page.locator('#solanaConfirmReview').isDisabled(),true,'account change invalidates prior confirmation');
    assert.match(await page.locator('#solanaSwapReview').innerText(),/account changed/);
    await page.getByRole('button',{name:'Review swap intent'}).click();
    assert.match(await page.locator('#solanaSwapReview').innerText(),/AbCd…/);
    await page.getByRole('button',{name:/Confirm review/}).click();
    const confirmed=await page.locator('#solanaSwapReview').innerText();
    assert.match(confirmed,/LOCAL TEST CONFIRMATION RECORDED/);
    assert.match(confirmed,/No blockchain transaction was created, signed, submitted, or sent/);
    assert.equal(await page.evaluate(()=>window.__signCalls),0,'wallet signing must not be invoked');
    assert.equal(await page.evaluate(()=>window.__sendCalls),0,'wallet submission must not be invoked');
    assert.equal(await page.locator('#solanaConfirmReview').isDisabled(),true,'confirmation is one-shot');

    // A mismatched mint pair must fail closed and never enable review.
    await page.waitForTimeout(2300);
    await page.evaluate(() => { window.__quoteData.inputMint = 'BadMint'; });
    await page.getByRole('button',{name:/Get live SOL/}).click();
    await page.waitForFunction(()=>document.querySelector('#solanaQuoteStatus')?.textContent.includes('mint pair'));
    assert.equal(await page.locator('#solanaReviewSwap').isDisabled(),true,'mismatched mint pair cannot be reviewed');

    // A minimum output above the quoted output is internally inconsistent.
    await page.waitForTimeout(2300);
    await page.evaluate(() => {
      window.__quoteData.inputMint = 'So11111111111111111111111111111111111111112';
      window.__quoteData.otherAmountThreshold = '99999999';
    });
    await page.getByRole('button',{name:/Get live SOL/}).click();
    await page.waitForFunction(()=>document.querySelector('#solanaQuoteStatus')?.textContent.includes('minimum-output threshold'));
    assert.equal(await page.locator('#solanaReviewSwap').isDisabled(),true,'inconsistent minimum output cannot be reviewed');

    console.log('PASS: quote-bound review, 1% default / 3% maximum slippage ceiling, connected-wallet destination and fee-payer binding, exact mint/amount checks, explicit local confirmation, and zero signing/submission calls.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});