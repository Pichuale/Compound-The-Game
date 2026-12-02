const {test}=require('node:test');
const assert=require('node:assert/strict');
const {action,rooms,rounds,payout,fails}=require('./server');
test('exact configured probabilities and payout formulas',()=>{
  for(const option of rounds.flat()){
    let failures=0;
    for(let draw=0;draw<10000;draw++)if(fails(option,draw))failures++;
    assert.equal(failures,option.risk*100,option.name);
    assert.equal(payout(1000,option,true),Math.round(1000*(1-option.loss/100)*100)/100);
  }
  assert.equal(payout(1000,rounds[0][0],false),1610.51);
  assert.equal(payout(1000,rounds[0][0],true),700);
  assert.equal(payout(1000,rounds[4][0],false),1500);
  assert.equal(payout(1000,rounds[4][1],false),1610.51);
});
test('every investment matures by the last round and risk has a meaningful tradeoff',()=>{
  const expected=o=>payout(1000,o,false)*(1-o.risk/100)+payout(1000,o,true)*o.risk/100;
  rounds.forEach((options,index)=>{
    for(const o of options)assert.ok(o.lock>=0&&index+1+o.lock<=rounds.length,o.name);
    const [safer,riskier]=[...options].sort((a,b)=>a.risk-b.risk);
    if(safer.risk===riskier.risk)return;
    assert.ok(expected(riskier)<=expected(safer)*1.25,riskier.name+' expected return premium');
    assert.ok(riskier.loss>safer.loss,riskier.name+' downside');
  });
  assert.ok(rounds.at(-1).every(o=>o.lock===0));
  assert.ok(Math.abs(expected(rounds.at(-1)[0])-expected(rounds.at(-1)[1]))<30);
  // Expected terminal wealth for all-in strategies, accounting for missed rounds
  // while money is locked. This is an exact expectation, not a random simulation.
  function strategy(mode){
    const values=Array(rounds.length+1).fill(1);
    for(let i=rounds.length-1;i>=0;i--){
      const choices=[...rounds[i]].sort((a,b)=>a.risk-b.risk);
      const returns=choices.map(o=>expected(o)/1000*values[i+1+o.lock]);
      values[i]=mode==='mixed'?Math.max(values[i+1],...returns):returns[mode==='safe'?0:1];
    }
    return values[0]*1000;
  }
  assert.ok(strategy('safe')>strategy('risky'));
  assert.ok(strategy('mixed')>strategy('safe'));
});
test('full game, live submissions and delayed settlement',()=>{
  const h=action({action:'create'}),p=action({action:'join',code:h.code,name:'Test'}),q=action({action:'join',code:h.code,name:'Test 2'});
  const call=(s,actionName,extra={})=>action({...s,action:actionName,...extra});
  const skip=(s,round)=>call(s,'invest',{round,amount:0});
  assert.equal(call(h,'state').count,2);
  assert.throws(()=>call(p,'next'));call(h,'next');
  assert.throws(()=>call(p,'invest',{round:0,amount:1001,option:0}));
  assert.equal(call(p,'invest',{round:0,amount:600,option:0}).me.cash,400);
  assert.throws(()=>call(p,'invest',{round:0,amount:1,option:0}));
  assert.equal(call(h,'state').answered,1);
  assert.throws(()=>call(h,'next'),/Wait for every player/);
  skip(q,0);assert.equal(call(h,'state').answered,2);
  call(h,'next');assert.equal(call(p,'state').me.cash,400);
  assert.equal(call(h,'next',{expectedPhase:'round',round:0}).phase,'results');
  call(h,'next');call(p,'invest',{round:1,amount:100,option:0});skip(q,1);call(h,'next');
  const first=call(p,'state').me.investments[0];
  assert.equal(first.done,true);assert.equal(first.settledAt,2);assert.equal(first.finalSettlement,false);
  assert.equal(first.profit,Math.round((first.payout-first.amount)*100)/100);
  assert.equal(call(p,'state').me.investments[1].done,false);
  for(let i=2;i<8;i++){call(h,'next');if(i===7)call(p,'invest',{round:i,amount:50,option:1});else skip(p,i);skip(q,i);call(h,'next')}
  const s=call(h,'next');assert.equal(s.phase,'final');assert.equal(s.leaderboard[0].locked,0);
  const investments=call(p,'state').me.investments;
  assert.ok(investments.every(i=>i.done));assert.equal(investments.at(-1).settledAt,8);assert.equal(investments.at(-1).finalSettlement,false);rooms.clear();
});
test('timer resolves even when players do not submit',()=>{
  const h=action({action:'create'});action({action:'join',code:h.code,name:'Idle'});
  action({...h,action:'next'});rooms.get(h.code).deadline=Date.now()-1;
  assert.equal(action({...h,action:'next',expectedPhase:'round',round:0}).phase,'results');rooms.clear();
});
test('cashless players auto-pass until their investments mature',()=>{
  const h=action({action:'create'}),p=action({action:'join',code:h.code,name:'All in'});
  const call=(s,actionName,extra={})=>action({...s,action:actionName,...extra});
  call(h,'next');call(p,'invest',{round:0,amount:1000,option:1});call(h,'next');
  for(let round=1;round<=2;round++){
    const state=call(h,'next');assert.equal(state.answered,1);assert.equal(state.autoPassed,1);
    assert.equal(call(p,'state').me.choice.auto,true);
    assert.throws(()=>call(p,'invest',{round,amount:0}),/Already submitted/);
    call(h,'next');
  }
  assert.ok(call(p,'state').me.cash>0);assert.equal(call(h,'next').answered,0);
  assert.equal(call(p,'state').me.choice,null);rooms.clear();
});
test('late joins work during rounds and results; three missed rounds remove only inactive players',()=>{
  const h=action({action:'create'}),idle=action({action:'join',code:h.code,name:'Idle'});
  const call=(s,actionName,extra={})=>action({...s,action:actionName,...extra});
  const expire=()=>{rooms.get(h.code).deadline=Date.now()-1;return call(h,'state')};
  call(h,'next');
  const active=action({action:'join',code:h.code,name:'Active'});
  assert.equal(call(h,'state').count,2);assert.equal(call(active,'state').me.cash,1000);
  call(active,'invest',{round:0,amount:0});expire();
  const late=action({action:'join',code:h.code,name:'Late'});
  assert.equal(call(late,'state').phase,'results');
  call(h,'next');call(active,'invest',{round:1,amount:0});expire();
  call(h,'next');call(active,'invest',{round:2,amount:0});
  const result=expire();assert.equal(result.count,2);assert.deepEqual(result.removed,['Idle']);
  assert.throws(()=>call(idle,'state'),/Removed after 3 inactive rounds/);
  assert.equal(call(active,'state').me.name,'Active');assert.equal(call(late,'state').me.name,'Late');
  call(h,'next');call(active,'invest',{round:3,amount:0});call(late,'invest',{round:3,amount:0});call(h,'next');
  for(let i=4;i<8;i++){call(h,'next');call(active,'invest',{round:i,amount:0});call(late,'invest',{round:i,amount:0});call(h,'next')}
  assert.throws(()=>action({action:'join',code:h.code,name:'Too late'}),/Game has ended/);
  call(h,'next');assert.throws(()=>action({action:'join',code:h.code,name:'Too late'}),/Game has ended/);rooms.clear();
});
