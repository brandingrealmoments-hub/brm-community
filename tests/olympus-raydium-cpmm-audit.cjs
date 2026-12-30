'use strict';
const assert=require('node:assert/strict');
const {decodeRaydiumCpmmSwapInstruction, RAYDIUM_CPMM_PROGRAM_ID}=require('../olympus-raydium-cpmm-audit');
const token='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const keys=Array.from({length:13},(_,i)=>'account_'+i);
function details(){return keys.map((address,i)=>({address:i===8||i===9?token:address,isSigner:i===0,isWritable:[3,4,5,6,7,12].includes(i)}));}
function b58(buffer){
 const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
 let n=BigInt('0x'+buffer.toString('hex')),out='';
 while(n>0n){const r=Number(n%58n);out=alphabet[r]+out;n/=58n;}
 for(let i=0;i<buffer.length&&buffer[i]===0;i++)out='1'+out;
 return out||'1';
}
function encoded(discriminator,a,b){
 const d=Buffer.alloc(24);Buffer.from(discriminator,'hex').copy(d);d.writeBigUInt64LE(BigInt(a),8);d.writeBigUInt64LE(BigInt(b),16);return d.toString('base64');
}
const base={programId:RAYDIUM_CPMM_PROGRAM_ID,accountDetails:details()};
let r=decodeRaydiumCpmmSwapInstruction({...base,dataBase64:encoded('8fbe5adac41e33de',1000,900)});
assert.equal(r.ok,true);assert.equal(r.kind,'swapBaseInput');assert.equal(r.amounts.amountIn,'1000');
assert.equal(r.amounts.minimumAmountOut,'900');assert.equal(r.executionAuthorized,false);
r=decodeRaydiumCpmmSwapInstruction({...base,dataBase64:encoded('37d96256a34ab4ad',2000,1800)});
assert.equal(r.ok,true);assert.equal(r.kind,'swapBaseOutput');assert.equal(r.amounts.maximumAmountIn,'2000');
assert.equal(r.amounts.amountOut,'1800');
assert.equal(decodeRaydiumCpmmSwapInstruction({...base,dataBase64:encoded('8fbe5adac41e33de',0,1)}).reason,'raydium_cpmm_zero_swap_bound');
assert.equal(decodeRaydiumCpmmSwapInstruction({...base,accountDetails:details().slice(0,12),dataBase64:encoded('8fbe5adac41e33de',1,1)}).reason,'raydium_cpmm_swap_account_count_mismatch');
const writable=details();writable[8].isWritable=true;
assert.equal(decodeRaydiumCpmmSwapInstruction({...base,accountDetails:writable,dataBase64:encoded('8fbe5adac41e33de',1,1)}).reason,'raydium_cpmm_account_role_privileges_invalid');
const token22=details();token22[8].address='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
assert.equal(decodeRaydiumCpmmSwapInstruction({...base,accountDetails:token22,dataBase64:encoded('8fbe5adac41e33de',1,1)}).reason,'raydium_cpmm_token_2022_or_unknown_program_unsupported');
const duplicate=details();duplicate[5].address=duplicate[4].address;
assert.equal(decodeRaydiumCpmmSwapInstruction({...base,accountDetails:duplicate,dataBase64:encoded('8fbe5adac41e33de',1,1)}).reason,'raydium_cpmm_duplicate_swap_role');
assert.equal(decodeRaydiumCpmmSwapInstruction({...base,dataBase64:encoded('ffffffffffffffff',1,1)}).reason,'raydium_cpmm_instruction_variant_unsupported');
console.log('Raydium CPMM structural decoder adversarial tests passed; no wallet execution is authorized.');
