const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  const source = fs.readFileSync('olympus-devnet-wallet-signing-test.js', 'utf8');
  assert.match(source, /api\.devnet\.solana\.com/, 'test must use Devnet');
  assert.match(source, /MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr/, 'only the Memo program is allowed');
  assert.match(source, /provider\.signTransaction\(unsignedTransaction\)/, 'wallet signature must be explicit');
  assert.match(source, /verifySignatures\(\)/, 'wallet signature must be verified locally');
  assert.doesNotMatch(source, /(?:provider|connection|rpc)\\.(?:sendTransaction|sendRawTransaction|sendAndConfirmTransaction)\\s*\\(|swap\\/v2\\/execute|api\\.mainnet/, 'test must never submit or use Mainnet');

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.route('https://esm.sh/**', async route => {
      const url = route.request().url();
      if (url.includes('@solana/web3.js')) {
        return route.fulfill({status:200,contentType:'application/javascript',body:`
          class PublicKey { constructor(value){this.value=typeof value==='string'?value:value.toBase58()} toBase58(){return this.value} }
          class TransactionInstruction { constructor(args){Object.assign(this,args)} }
          class Transaction {
            constructor(args){this.feePayer=args.feePayer;this.recentBlockhash=args.recentBlockhash;this.instructions=[];this.signatures=[]}
            add(ix){this.instructions.push(ix);return this}
            serializeMessage(){return new TextEncoder().encode(JSON.stringify({payer:this.feePayer.toBase58(),blockhash:this.recentBlockhash,instructions:this.instructions.map(ix=>({program:ix.programId.toBase58(),keys:ix.keys,data:Array.from(ix.data)}))}))}
            verifySignatures(){return this.signatures.some(s=>s.publicKey.toBase58()===this.feePayer.toBase58() && s.signature && s.signature.length>0)}
          }
          class Connection { constructor(url,commitment){if(url!=='https://api.devnet.solana.com')throw new Error('wrong cluster');this.url=url;this.commitment=commitment} async getLatestBlockhash(){return {blockhash:'DevnetBlockhashForTestOnly',lastValidBlockHeight:12345}} }
          export {Connection,PublicKey,Transaction,TransactionInstruction};
        `});
      }
      if (url.includes('buffer@')) {
        return route.fulfill({status:200,contentType:'application/javascript',body:`
          class ByteBuf extends Uint8Array { toString(encoding){return encoding==='hex'?Array.from(this).map(x=>x.toString(16).padStart(2,'0')).join(''):new TextDecoder().decode(this)} }
          const Buffer={from(value,encoding){if(typeof value==='string')return new ByteBuf(new TextEncoder().encode(value));return new ByteBuf(value)}};
          export {Buffer};
        `});
      }
      return route.abort();
    });
    await page.setContent('<main><div class="layout"><div id="primary"></div></div></main>');
    await page.evaluate(() => {
      window.__walletSignCalls = 0;
      window.__broadcastCalls = 0;
      const listeners = {};
      const key = '11111111111111111111111111111111';
      window.solana = {
        isPhantom:true,
        publicKey:{toBase58:()=>key},
        connect:async()=>({publicKey:{toBase58:()=>key}}),
        on:(name,fn)=>{(listeners[name] ||= []).push(fn)},
        signTransaction:async tx=>{window.__walletSignCalls++;tx.signatures=[{publicKey:tx.feePayer,signature:new Uint8Array([1,2,3])}];return tx},
        sendTransaction:async()=>{window.__broadcastCalls++;throw new Error('must never be called')}
      };
    });
    await page.addScriptTag({path:'olympus-devnet-wallet-signing-test.js',type:'module'});
    await page.getByRole('button',{name:'Connect wallet for Devnet test'}).click();
    await page.getByRole('button',{name:'Prepare unsigned Devnet test'}).click();
    await page.waitForFunction(()=>document.querySelector('#devnetReview')?.textContent.includes('UNSIGNED DEVNET TEST'));
    await page.getByRole('button',{name:'Sign test memo in wallet'}).click();
    await page.waitForFunction(()=>document.querySelector('#devnetReview')?.textContent.includes('TEST SIGNATURE VERIFIED LOCALLY'));
    assert.equal(await page.evaluate(()=>window.__walletSignCalls),1,'explicit user action must request one wallet signature');
    assert.equal(await page.evaluate(()=>window.__broadcastCalls),0,'no transaction may be broadcast');
    assert.match(await page.locator('#devnetReview').innerText(),/No transfer · No swap · No broadcast/);
    console.log('PASS: Devnet memo-only preparation, explicit wallet signature, local signature verification, and zero broadcasts.');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
