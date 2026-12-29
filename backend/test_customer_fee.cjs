const test = require("node:test");
const assert = require("node:assert/strict");
const { customerFee } = require("./customerFee");
const express = require("express");
const fs = require("node:fs");
const vm = require("node:vm");

test("8% of combined merchandise, rounded once to cents, $1.49 minimum and no cap", () => {
  for (const [subtotal, fee] of [[0,0],[0.01,1.49],[10,1.49],[18.62,1.49],[18.68,1.49],[18.69,1.50],[19.99,1.60],[50,4],[250,20],[1000,80]]) {
    assert.equal(customerFee(subtotal), fee);
  }
});

test("marketplace checkout controls the fee and rejects customer subscriptions", async t => {
  const file = require.resolve("./routes/payments");
  let session, saved;
  const stripe = { checkout: { sessions: { create: async data => {
    session = data;
    return { id: "cs_test", url: "https://example.invalid" };
  } } } };
  const sandbox = {
    module: {}, console, process: { env: {STRIPE_SECRET_KEY:"test",SUPABASE_URL:"test",SUPABASE_SERVICE_ROLE_KEY:"test"} },
    require(name) {
      if (name === "express") return express;
      if (name === "stripe") return function Stripe() { return stripe; };
      if (name === "@supabase/supabase-js") return {createClient: () => ({})};
      if (name === "../customerFee") return require("./customerFee");
      throw Error(name);
    }
  };
  vm.runInNewContext(fs.readFileSync(file,"utf8"), sandbox, {filename:file});
  sandbox.safeUpsert = async (table, payload) => {
    assert.equal(table, "orders");
    assert.equal(payload.payment_status, "PENDING_PAYMENT");
    saved = payload;
    return { error: null };
  };
  sandbox.saveMarketplaceOrderItems = sandbox.saveMarketplaceTransfers = async () => {};
  const app = express();
  app.use(sandbox.module.exports);
  const server = app.listen(0,"127.0.0.1");
  t.after(() => server.close());
  await require("node:events").once(server,"listening");
  const post = (route, body) => fetch("http://127.0.0.1:"+server.address().port+"/"+route,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
  });
  for (const route of ["create-customer-subscription-checkout","create-subscription-checkout"]) {
    assert.equal((await post(route,{role:"customer"})).status,410);
  }
  const response = await post("create-marketplace-checkout",{
    customerId:"test",customerEmail:"test@example.com",stripeCustomerId:"cus_test123456789",
    subtotal:999,serviceFee:4.99,service_fee:0,total:1,deliveryFee:5,tip:7,freightHandlingFee:25,
    items:[{id:"a",farmerId:"f1",price:10,quantity:2},{id:"b",farmerId:"f2",price:30,quantity:1}]
  });
  assert.equal(response.status,200,await response.text());
  assert.equal(session.mode,"payment");
  assert.equal(saved.service_fee,4);
  assert.equal(saved.stripe_session_id,"cs_test");
  assert.equal(saved.total,91);
  const fees = session.line_items.filter(line => /Service Fee/.test(line.price_data.product_data.name));
  assert.equal(fees.length,1);
  assert.equal(fees[0].price_data.unit_amount,400);
  assert.equal(session.line_items.reduce((sum,line)=>sum+line.quantity*line.price_data.unit_amount,0),9100);
});
