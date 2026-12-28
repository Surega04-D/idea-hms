const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `stock-${Date.now()}`;
const password = crypto.randomBytes(20).toString("base64") + "!9a";
const fixtures = [],
  contexts = [];
const q = (value) => `'${String(value).replaceAll("'", "''")}'`;
function sql(statement) {
  return execFileSync(
    "docker",
    [
      "compose",
      ...(process.env.IDEA_TEST_PROJECT
        ? ["-p", process.env.IDEA_TEST_PROJECT]
        : []),
      "exec",
      "-T",
      "db",
      "psql",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "idea_hms",
      "-d",
      "idea_hms",
      "-Atc",
      statement,
    ],
    { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
}
const ok = (result) => {
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return result;
};
const denied = (result) => {
  expect(result.ok, JSON.stringify(result)).toBe(false);
  return result;
};
async function client(username, secret = password) {
  const context = await request.newContext({ baseURL });
  contexts.push(context);
  const session = await (await context.get("/session")).json();
  const login = await postWithRateLimit(context, "/login", {
    data: { username, password: secret },
    headers: { "X-CSRF-Token": session.csrf },
  });
  const auth = ok(await login.json());
  return {
    context,
    async state() {
      return (await context.get("/state")).json();
    },
    async action(action, payload, requestKey = crypto.randomUUID()) {
      return (
        await context.post("/action", {
          data: { action, payload, requestKey },
          headers: { "X-CSRF-Token": auth.csrf },
        })
      ).json();
    },
  };
}
async function tenant(suffix, secret = password) {
  const context = await request.newContext({ baseURL });
  contexts.push(context);
  const session = await (await context.get("/session")).json();
  const workspaceCode = `${prefix}-${suffix}`,
    email = `${workspaceCode}@example.com`;
  const signup = ok(
    await (
      await postWithRateLimit(context, "/signup", {
        data: {
          payload: {
            clinicName: `QA catalogue clinic ${suffix}`,
            workspaceCode,
            ownerName: "QA catalogue owner",
            email,
            phone: "0000000000",
            password: secret,
            confirmPassword: secret,
          },
          requestKey: crypto.randomUUID(),
        },
        headers: { "X-CSRF-Token": session.csrf },
      })
    ).json(),
  );
  const org = sql(
    `SELECT organization_party_id FROM tenant WHERE tenant_id=${q(signup.tenantId)}`,
  );
  fixtures.push({ org, tenantId: signup.tenantId });
  return { email, org, api: await client(email, secret) };
}
test.afterAll(async () => {
  for (const context of contexts) await context.dispose();
  for (const fixture of fixtures) {
    const users = sql(
      `SELECT user_id FROM membership WHERE organization_party_id=${q(fixture.org)}`,
    )
      .split("\n")
      .filter(Boolean);
    for (const table of [
      "bill_care_record",
      "medicine_stock_movement",
      "medicine_batch",
      "visit_amendment",
      "allocation",
      "refund",
      "receipt",
      "charge_item",
      "invoice_line",
      "invoice",
      "service_definition",
      "visit",
      "appointment",
      "doctor_schedule",
      "patient",
      "request_key",
      "audit_event",
      "membership",
    ])
      if (sql(`SELECT to_regclass(${q(table)})`)) sql(`DELETE FROM ${table} WHERE organization_party_id=${q(fixture.org)}`);
    sql(
      `DELETE FROM tenant WHERE tenant_id=${q(fixture.tenantId)}; DELETE FROM clinic WHERE organization_party_id=${q(fixture.org)}`,
    );
    for (const id of users)
      sql(
        `DELETE FROM user_login_history WHERE user_id=${q(id)}; DELETE FROM user_password_history WHERE user_id=${q(id)}; DELETE FROM user_account WHERE user_id=${q(id)}`,
      );
  }
});


let clinic, patientId, stockDoctor;
const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const shifted=days=>{const d=new Date(today+"T12:00:00+05:30");d.setUTCDate(d.getUTCDate()+days);return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(d)};
const expiry=shifted(120), earlier=shifted(60), expired=shifted(-1);
const med=async(name,qty=10,batch="QA-A",date=expiry)=>ok(await clinic.api.action("medicine.save",{name,unit:"tablet",unitPrice:30,openingStock:qty,...(qty?{batchNumber:batch,expiryDate:date}:{})})).id;
const stock=async(id)=>Number((await clinic.api.state()).medicines.find(m=>m.serviceId===id).availableStock);
const lines=(serviceId,quantity)=>[{serviceId,quantity}];
const checkout=(serviceId,quantity,extra={})=>clinic.api.action("invoice.checkout",{patientId,lines:lines(serviceId,quantity),...extra});
test.beforeAll(async()=>{
  clinic=await tenant("a");
  ok(await clinic.api.action("clinic.save",{name:"QA pharmacy clinic",pharmacyEnabled:"Y"}));
  stockDoctor=(await clinic.api.state()).user.userId;
  ok(await clinic.api.action("schedule.save",{doctorUserId:stockDoctor,weekday:new Date(shifted(2)+"T12:00:00+05:30").getUTCDay()||7,opensAt:"09:00",closesAt:"17:00",slotMinutes:15}));
  patientId=ok(await clinic.api.action("patient.save",{name:"QA stock patient",phone:"0000000000",birthDate:"1990-01-01",sex:"Unknown"})).id;
});

test("medicine opening stock is visible and checkout/cancellation update the original batch",async({page})=>{
  await page.context().addCookies((await clinic.api.context.storageState()).cookies);
  await page.goto(`${baseURL}/#/medicines`);
  await page.getByRole("button",{name:"Add first medicine",exact:true}).click();
  await page.getByLabel("Medicine name",{exact:true}).fill("QA UI medicine");
  await page.getByLabel("Rate per unit (₹)",{exact:true}).fill("30");
  await page.getByLabel("Opening stock",{exact:true}).fill("10");
  await page.getByLabel("Batch number",{exact:true}).fill("QA-UI-A");
  await page.getByLabel("Expiry date",{exact:true}).fill(expiry);
  await page.getByRole("dialog").getByRole("button",{name:"Add medicine",exact:true}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  let state=await clinic.api.state();const id=state.medicines.find(m=>m.name==="QA UI medicine").serviceId;
  expect(await stock(id)).toBe(10);
  const row=page.locator("#medicines-prices tr").filter({hasText:"QA UI medicine"});
  await expect(row).toContainText("10");
  await row.getByRole("button",{name:"Stock",exact:true}).click();
  await expect(page.getByRole("dialog")).toContainText("QA-UI-A");
  await page.getByRole("button",{name:"Close",exact:true}).click();
  await page.goto(`${baseURL}/#/billing/invoices/new`);
  await page.getByLabel("Patient",{exact:true}).selectOption(patientId);
  await page.getByLabel("Treatment / medicine",{exact:true}).selectOption(id);
  await page.getByLabel("Quantity",{exact:true}).fill("3");
  await page.getByRole("button",{name:"Save bill",exact:true}).click();
  await expect(page.locator(".bill-preview")).toContainText("QA-UI-A");
  expect(await stock(id)).toBe(7);
  await page.getByRole("button",{name:"Cancel bill",exact:true}).click();
  await page.locator('[name="reason"]').fill("QA returned medicine");
  await page.getByRole("button",{name:"Cancel bill",exact:true}).last().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await stock(id)).toBe(10);
  await page.goto(`${baseURL}/#/medicines`);await page.reload();
  await page.locator("#medicines-prices tr").filter({hasText:"QA UI medicine"}).getByRole("button",{name:"Add stock",exact:true}).click();
  await page.getByLabel("Quantity to add",{exact:true}).fill("5");
  await page.getByLabel("Batch number",{exact:true}).fill("QA-UI-B");
  await page.getByLabel("Expiry date",{exact:true}).fill(earlier);
  await page.getByRole("button",{name:"Add stock",exact:true}).last().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);expect(await stock(id)).toBe(15);
  await page.screenshot({path:"output/qa/medicine-stock-desktop.png",fullPage:true,animations:"disabled"});
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:"output/qa/medicine-stock-mobile.png",fullPage:true,animations:"disabled"});
});

test("drafts leave stock unchanged, issue uses earliest expiry and cancellation restores once",async()=>{
  const id=await med("QA FEFO medicine",5,"QA-LATE");
  const add={serviceId:id,quantity:4,batchNumber:"QA-EARLY",expiryDate:earlier}, key=crypto.randomUUID();
  ok(await clinic.api.action("medicine.stock.add",add,key));expect((await clinic.api.action("medicine.stock.add",add,key)).replayed).toBe(true);
  const draft=ok(await clinic.api.action("invoice.create",{patientId,lines:lines(id,2)})).id;
  expect(await stock(id)).toBe(9);
  let s=await clinic.api.state(), inv=s.invoices.find(i=>i.invoiceId===draft);
  ok(await clinic.api.action("invoice.update",{invoiceId:draft,draftVersion:inv.draftVersion,patientId,lines:lines(id,6),payments:[{method:"Cash",amount:30}],issue:true}));
  expect(await stock(id)).toBe(3);
  s=await clinic.api.state();const allocations=s.lines.find(l=>l.invoiceId===draft).batches;
  expect(allocations.map(a=>[a.batchNumber,Number(a.quantity)])).toEqual([["QA-EARLY",4],["QA-LATE",2]]);
  const cancelKey=crypto.randomUUID(), cancel={invoiceId:draft,reason:"QA return"};
  ok(await clinic.api.action("invoice.cancel",cancel,cancelKey));expect((await clinic.api.action("invoice.cancel",cancel,cancelKey)).replayed).toBe(true);
  denied(await clinic.api.action("invoice.cancel",cancel));expect(await stock(id)).toBe(9);
  expect(sql(`SELECT count(*) FROM medicine_stock_movement WHERE organization_party_id=${q(clinic.org)} AND invoice_id=${q(draft)} AND movement_type='Return'`)).toBe("2");
  const unused=ok(await clinic.api.action("invoice.create",{patientId,lines:lines(id,3)})).id;
  ok(await clinic.api.action("invoice.cancel",{invoiceId:unused,reason:"QA unused draft"}));expect(await stock(id)).toBe(9);
  ok(await clinic.api.action("medicine.stock.add",{serviceId:id,quantity:2,batchNumber:"qa-early",expiryDate:earlier}));
  expect(await stock(id)).toBe(11);
  expect(Number((await clinic.api.state()).medicineBatches.find(b=>b.serviceId===id&&b.batchNumber==="QA-EARLY").openingQuantity)).toBe(4);
});

test("expired and insufficient stock reject issue atomically, including duplicate lines and racing bills",async()=>{
  const id=await med("QA guarded medicine",5);
  await med("QA expired medicine",10,"QA-EXPIRED",expired);
  const expiredId=(await clinic.api.state()).medicines.find(m=>m.name==="QA expired medicine").serviceId;
  expect(await stock(expiredId)).toBe(0);denied(await checkout(expiredId,1));
  const before=await clinic.api.state(), beforeNumber=sql(`SELECT next_invoice FROM clinic WHERE organization_party_id=${q(clinic.org)}`);
  denied(await clinic.api.action("invoice.checkout",{patientId,lines:[...lines(id,3),...lines(id,3)],payments:[{method:"Cash",amount:180}],nextAppointment:{date:shifted(2),doctorUserId:stockDoctor,time:"11:00"}}));
  expect(await stock(id)).toBe(5);
  const after=await clinic.api.state();expect(after.invoices.length).toBe(before.invoices.length);expect(after.receipts.length).toBe(before.receipts.length);expect(after.appointments.length).toBe(before.appointments.length);
  expect(sql(`SELECT next_invoice FROM clinic WHERE organization_party_id=${q(clinic.org)}`)).toBe(beforeNumber);
  const outcomes=await Promise.all([checkout(id,4),checkout(id,4)]);
  expect(outcomes.filter(r=>r.ok)).toHaveLength(1);expect(outcomes.filter(r=>!r.ok)).toHaveLength(1);expect(await stock(id)).toBe(1);
  const bill=outcomes.find(r=>r.ok).id;
  const returns=await Promise.all([clinic.api.action("invoice.cancel",{invoiceId:bill,reason:"QA parallel return"}),clinic.api.action("invoice.cancel",{invoiceId:bill,reason:"QA parallel return"})]);
  expect(returns.filter(r=>r.ok)).toHaveLength(1);expect(await stock(id)).toBe(5);
  const draft=ok(await clinic.api.action("invoice.create",{patientId,lines:lines(id,1)})).id;
  sql(`UPDATE medicine_batch SET expiry_date=${q(expired)} WHERE organization_party_id=${q(clinic.org)} AND service_id=${q(id)}`);
  denied(await clinic.api.action("invoice.issue",{invoiceId:draft}));
  expect((await clinic.api.state()).invoices.find(i=>i.invoiceId===draft).status).toBe("Draft");
});

test("unit and batch validation, permissions and clinic ownership protect stock",async()=>{
  const id=await med("QA permission medicine",8);
  denied(await clinic.api.action("medicine.save",{serviceId:id,name:"QA permission medicine",unit:"strip",unitPrice:30}));
  denied(await clinic.api.action("medicine.stock.add",{serviceId:id,quantity:2,batchNumber:"QA-A",expiryDate:earlier}));
  const initial=(await clinic.api.state()).medicines.length;
  denied(await clinic.api.action("medicine.save",{name:"QA invalid opening",unit:"tablet",unitPrice:10,openingStock:3,batchNumber:"QA-NO-DATE"}));
  expect((await clinic.api.state()).medicines.length).toBe(initial);
  for(const quantity of [-1,0,"0.001"]) denied(await clinic.api.action("medicine.stock.add",{serviceId:id,quantity,batchNumber:"QA-BAD",expiryDate:expiry}));
  const foreign=await tenant("b");denied(await foreign.api.action("medicine.stock.add",{serviceId:id,quantity:1,batchNumber:"QA-FOREIGN",expiryDate:expiry}));
  const user=prefix+"-reader";
  ok(await clinic.api.action("staff.create",{username:user,password,displayName:"QA stock reader",role:"RECEPTION",permissions:["medicines.view"]}));
  const reader=await client(user);denied(await reader.action("medicine.stock.add",{serviceId:id,quantity:1,batchNumber:"QA-READ",expiryDate:expiry}));
  expect((await reader.state()).medicineBatches.some(b=>b.serviceId===id)).toBe(true);
  const billUser=prefix+"-biller";
  ok(await clinic.api.action("staff.create",{username:billUser,password,displayName:"QA stock biller",role:"RECEPTION",permissions:["billing.manage"]}));
  const biller=await client(billUser);expect((await biller.state()).medicineBatches).toEqual([]);
  const payload={patientId,lines:lines(id,2)}, key=crypto.randomUUID();
  ok(await biller.action("invoice.checkout",payload,key));expect((await biller.action("invoice.checkout",payload,key)).replayed).toBe(true);expect(await stock(id)).toBe(6);
});

test("returns to expired batches stay unsellable and legacy cancellations invent no stock",async()=>{
  const id=await med("QA expired return",4);
  const bill=ok(await checkout(id,2)).id;
  sql(`UPDATE medicine_batch SET expiry_date=${q(expired)} WHERE organization_party_id=${q(clinic.org)} AND service_id=${q(id)}`);
  ok(await clinic.api.action("invoice.cancel",{invoiceId:bill,reason:"QA expired return"}));
  expect(await stock(id)).toBe(0);
  expect(Number((await clinic.api.state()).medicineBatches.find(b=>b.serviceId===id).onHand)).toBe(4);
  const old=await med("QA legacy medicine",0);
  const legacy=ok(await clinic.api.action("invoice.checkout",{patientId,lines:[{description:"QA historical medicine",quantity:2,unitPrice:30}]})).id;
  sql(`UPDATE invoice_line SET service_id=${q(old)},catalogue_type='medicine' WHERE organization_party_id=${q(clinic.org)} AND invoice_id=${q(legacy)}`);
  ok(await clinic.api.action("invoice.cancel",{invoiceId:legacy,reason:"QA pre-stock invoice"}));
  expect(await stock(old)).toBe(0);
  expect((await clinic.api.state()).medicineBatches.some(b=>b.serviceId===old)).toBe(false);
});

test("medicine account charges deduct on issue, release on cancellation and can be billed again",async()=>{
  const id=await med("QA account medicine",6);
  const charge=ok(await clinic.api.action("charge.create",{patientId,lines:lines(id,2)})).id;
  const invoice=ok(await clinic.api.action("invoice.create",{patientId,chargeIds:[charge]})).id;
  expect(await stock(id)).toBe(6);
  const issueKey=crypto.randomUUID();
  ok(await clinic.api.action("invoice.issue",{invoiceId:invoice},issueKey));
  expect((await clinic.api.action("invoice.issue",{invoiceId:invoice},issueKey)).replayed).toBe(true);
  expect(await stock(id)).toBe(4);
  ok(await clinic.api.action("invoice.cancel",{invoiceId:invoice,reason:"QA account rebill"}));
  expect(await stock(id)).toBe(6);
  expect((await clinic.api.state()).charges.find(c=>c.chargeId===charge).status).toBe("Billable");
  const rebill=ok(await clinic.api.action("invoice.checkout",{patientId,chargeIds:[charge]})).id;
  expect(await stock(id)).toBe(4);
  expect((await clinic.api.state()).lines.find(l=>l.invoiceId===rebill).batches.reduce((n,b)=>n+Number(b.quantity),0)).toBe(2);
});
