const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const {randomUUID} = require('node:crypto');
const market = {id:randomUUID(), status:'approved', manager_user_id:randomUUID()};
const member = {id:randomUUID(), farmer_id:randomUUID(), market_id:market.id,
  agreed_fee_cents:3500, agreement_accepted_at:'2026-01-01', status:'active'};
const invoices = [];
const db = {
  auth:{getUser:async id => ({data:{user:{id}}})},
  from(table) {
    const rows = {farmers_markets:[market], market_vendor_memberships:[member],
      farmers:[{id:member.farmer_id,auth_user_id:'farmer'}], market_vendor_invoices:invoices};
    let data = rows[table], payload;
    return {
      select(){return this}, order(){return this},
      eq(k,v){data=data.filter(r=>r[k]===v);return this},
      neq(k,v){data=data.filter(r=>r[k]!==v);return this},
      limit(){return {data}},
      maybeSingle(){return {data:data[0]}},
      insert(row){payload=row;return this},
      single(){
        if (payload.status==='sent' && invoices.some(i=>i.status==='sent' && i.service_month===payload.service_month))
          return {error:{code:'23505'}};
        invoices.push(payload);
        return {data:payload};
      }
    };
  }
};
test('market invoicing through authenticated Express routes',async t=>{
  const key = require.resolve('@supabase/supabase-js');
  const cached = require.cache[key];
  require.cache[key]={exports:{createClient:()=>db}};
  const app=express();
  app.use(express.json(),require('./routes/vendor_manager_stage1'));
  if (cached) require.cache[key]=cached; else delete require.cache[key];
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port;
  const post=(body={},user=market.manager_user_id)=>fetch(url+'/markets/'+market.id+'/invoices',{
    method:'POST',headers:{Authorization:'Bearer '+user,'Content-Type':'application/json'},
    body:JSON.stringify({membership_id:member.id,amount:'35.00',service_month:'2026-02',
      due_date:'2026-02-28',send:true,...body})});
  const inbox=async user=>(await (await fetch(url+'/farmer/invoices',{
    headers:{Authorization:'Bearer '+user}})).json());
  assert.equal((await post({},'stranger')).status,404);
  assert.equal((await post({amount:36})).status,403);
  assert.equal((await post({due_date:'2026-02-30'})).status,400);
  assert.equal((await post({service_month:'2026-13'})).status,400);
  member.status='declined';
  assert.equal((await post()).status,403);
  member.status='active';
  assert.equal((await post({send:false})).status,201);
  assert.deepEqual((await inbox('farmer')).invoices,[]);
  assert.equal((await post()).status,201);
  assert.equal((await post()).status,409);
  assert.equal((await inbox('stranger')).success,false);
  const received=(await inbox('farmer')).invoices;
  assert.equal(received.length,1);
  assert.equal(received[0].amount_cents,3500);
  assert.equal(received[0].status,'sent');
  assert.equal(received[0].service_month,'2026-02-01');
});
