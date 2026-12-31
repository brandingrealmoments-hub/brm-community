'use strict';
const assert=require('node:assert/strict');
const {auditJupiterRouteAmounts}=require('../olympus-jupiter-route-amount-reconciliation');
const base={routeCpiBinding:{ok:true,routeLegs:[{}]},
 transferAttribution:{ok:true,transferAttributionVerified:true,routeLegs:[{routeLegIndex:0,transferEffects:[
 {effect:'input',amountBaseUnits:'100'},{effect:'output',amountBaseUnits:'95'}]}]},
 mintIdentityAudit:{ok:true,mintPairVerified:true,routeLegs:[{routeLegIndex:0,inputMint:'mintA',outputMint:'mintB'}]},
 intentBinding:{ok:true,scalarIntentMatched:true},reviewIntent:{exactIn:true,inputAmountBaseUnits:'100',minimumOutputBaseUnits:'90'}};
let r=auditJupiterRouteAmounts(base);assert.equal(r.ok,true);assert.equal(r.realizedAmountsVerified,true);assert.equal(r.walletEffectsVerified,false);
assert.equal(auditJupiterRouteAmounts({...base,routeCpiBinding:{ok:true,routeLegs:[{},{}]}}).reason,'multi_leg_route_amount_graph_not_reviewed');
assert.equal(auditJupiterRouteAmounts({...base,reviewIntent:{...base.reviewIntent,minimumOutputBaseUnits:'99'}}).reason,'realized_output_below_reviewed_minimum');
console.log('Jupiter single-leg amount constraint tests passed; multi-leg and total wallet effects remain blocked.');
