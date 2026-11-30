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
  assert.equal(payout(1000,rounds[4][1],false),1538.62);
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
  assert.ok(investments.every(i=>i.done));assert.equal(investments.at(-1).finalSettlement,true);rooms.clear();
});
test('timer resolves even when players do not submit',()=>{
  const h=action({action:'create'});action({action:'join',code:h.code,name:'Idle'});
  action({...h,action:'next'});rooms.get(h.code).deadline=Date.now()-1;
  assert.equal(action({...h,action:'next',expectedPhase:'round',round:0}).phase,'results');rooms.clear();
});
