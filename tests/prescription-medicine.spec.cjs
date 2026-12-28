const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `rx-price-${Date.now()}`;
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
    csrf:auth.csrf,
    async state() {
      return (await context.get("/state")).json();
    },
    async action(action, payload, requestKey = crypto.randomUUID()) {
      return (
        await context.post("/action", {
          data: { action, payload, requestKey },
          timeout: 60000,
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
      "clinical_attachment_data",
      "clinical_attachment",
      "visit_bill_request",
      "medicine_stock_movement",
      "medicine_batch",
      "queue_entry",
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
      if(sql(`SELECT to_regclass(${q(table)})`)) sql(`DELETE FROM ${table} WHERE organization_party_id=${q(fixture.org)}`);
    sql(
      `DELETE FROM tenant WHERE tenant_id=${q(fixture.tenantId)}; DELETE FROM clinic WHERE organization_party_id=${q(fixture.org)}`,
    );
    for (const id of users)
      sql(
        `DELETE FROM user_login_history WHERE user_id=${q(id)}; DELETE FROM user_password_history WHERE user_id=${q(id)}; DELETE FROM user_account WHERE user_id=${q(id)}`,
      );
  }
});





let clinic;
test.setTimeout(180000);
test.beforeAll(async()=>{clinic=await tenant('primary');ok(await clinic.api.action('clinic.save',{name:'QA prescription clinic',pharmacyEnabled:'Y'}));});
const state=async()=>ok(await clinic.api.state());
async function setting(mode){ok(await clinic.api.action('clinic.save',{name:'QA prescription clinic',pharmacyEnabled:mode}));}
async function patient(name){return ok(await clinic.api.action('patient.save',{name,phone:'0000000000',birthDate:'1990-01-01',sex:'Unknown'})).id;}
async function open(page,route){await page.context().addCookies((await clinic.api.context.storageState()).cookies);await page.goto(baseURL+'/#/'+route);await page.reload();}
async function visit(p,med){const v=ok(await clinic.api.action('visit.start',{patientId:p})).id;const current=(await state()).visits.find(x=>x.visitId===v);ok(await clinic.api.action('visit.save',{visitId:v,revision:current.revision,complaints:'QA fictional complaint',diagnosis:'QA workflow example',complete:true,prepareBill:false,medications:[{rowId:crypto.randomUUID(),serviceId:med,quantity:3,unit:'tablet',dose:'QA sample dose field',frequency:'QA sample timing field',duration:'QA sample duration field',instructions:'Fictional software test only'}]}));return v;}

test('a medicine can be saved in the pharmacy form without knowing its price',async({page})=>{
 await open(page,'medicines');await page.locator('.card-head').getByRole('button',{name:'Add medicine',exact:true}).click();await page.getByLabel('Medicine name',{exact:true}).fill('QA Paracetamol');
 expect(await page.locator('#drawer-form').evaluate(f=>f.checkValidity())).toBe(true);await page.screenshot({path:'.local/rx-price-optional-form.png',animations:'disabled'});
 await page.getByRole('dialog').getByRole('button',{name:'Add medicine',exact:true}).click();await expect(page.getByRole('dialog')).toBeHidden();const row=(await state()).medicines.find(m=>m.name==='QA Paracetamol');expect(row).toBeTruthy();expect(row.unitPrice??null).toBeNull();await expect(page.locator('#medicines-prices')).toContainText('Price not set');
});

test('unknown medicine prices remain distinct from free medicines and edits preserve omitted prices',async()=>{
 const unknown=ok(await clinic.api.action('medicine.save',{name:'QA price omitted'})).id,blank=ok(await clinic.api.action('medicine.save',{name:'QA price blank',unitPrice:''})).id,free=ok(await clinic.api.action('medicine.save',{name:'QA price zero',unitPrice:0})).id,known=ok(await clinic.api.action('medicine.save',{name:'QA price known',unitPrice:25})).id;
 ok(await clinic.api.action('medicine.save',{serviceId:known,name:'QA price known renamed'}));let s=await state();for(const id of [unknown,blank])expect(s.medicines.find(m=>m.serviceId===id).unitPrice??null).toBeNull();expect(s.medicines.find(m=>m.serviceId===free).unitPrice??null).not.toBeNull();expect(Number(s.medicines.find(m=>m.serviceId===free).unitPrice)).toBe(0);expect(Number(s.medicines.find(m=>m.serviceId===known).unitPrice)).toBe(25);
 ok(await clinic.api.action('medicine.save',{serviceId:known,name:'QA price known renamed',unitPrice:''}));expect((await state()).medicines.find(m=>m.serviceId===known).unitPrice??null).toBeNull();for(const unitPrice of [-1,'0.001','not a price',100000000])denied(await clinic.api.action('medicine.save',{name:'QA invalid medicine price',unitPrice}));
});

test('external prescriptions save names and quantity three with no price or stock fields',async({page})=>{
 await setting('N');const known=ok(await clinic.api.action('medicine.save',{name:'QA retained selling price',unitPrice:12})).id;await open(page,'medicines');const row=page.locator('tr').filter({hasText:'QA retained selling price'});await row.getByRole('button',{name:'Edit',exact:true}).click();await expect(page.locator('#drawer-form [name="unitPrice"]')).toHaveCount(0);await page.getByRole('button',{name:'Save medicine',exact:true}).click();await expect(page.getByRole('dialog')).toBeHidden();expect(Number((await state()).medicines.find(m=>m.serviceId===known).unitPrice)).toBe(12);
 await page.locator('.card-head').getByRole('button',{name:'Add medicine',exact:true}).click();await page.getByLabel('Medicine name',{exact:true}).fill('QA outside Paracetamol');await expect(page.locator('#drawer-form [name="unitPrice"]')).toHaveCount(0);await expect(page.getByLabel('Opening stock',{exact:true})).toHaveCount(0);await page.getByRole('dialog').getByRole('button',{name:'Add medicine',exact:true}).click();await expect(page.getByRole('dialog')).toBeHidden();const med=(await state()).medicines.find(m=>m.name==='QA outside Paracetamol');expect(med.unitPrice??null).toBeNull();const p=await patient('QA outside medicine patient'),v=await visit(p,med.serviceId);const bill=ok(await clinic.api.action('invoice.checkout',{patientId:p,visitId:v,lines:[{description:'QA consultation',quantity:1,unitPrice:100}]})).id;const s=await state();expect(JSON.parse(s.invoices.find(b=>b.invoiceId===bill).prescriptionJson).medicines[0].quantity).toBe(3);expect(s.lines.filter(l=>l.invoiceId===bill&&l.catalogueType==='medicine')).toEqual([]);expect(s.medicineBatches.filter(b=>b.serviceId===med.serviceId)).toEqual([]);await open(page,'billing/invoices/'+bill);await expect(page.locator('.prescription-print')).toContainText('QA outside Paracetamol');await expect(page.locator('.prescription-print')).toContainText('3 tablet');
});

test('dispensing an unpriced medicine requires an explicit bill price and retains stock accounting',async({page})=>{
 await setting('Y');const med=ok(await clinic.api.action('medicine.save',{name:'QA unpriced supply',openingStock:10,batchNumber:'QA-UNPRICED',expiryDate:'2030-12-31'})).id,p=await patient('QA unpriced supply patient'),v=await visit(p,med);const line={serviceId:med,quantity:3};for(const action of ['invoice.create','invoice.checkout','charge.create']){const out=denied(await clinic.api.action(action,{patientId:p,visitId:v,lines:[line]}));expect(out.error).toContain('selling price');}
 const before=await state();expect(Number(before.medicines.find(m=>m.serviceId===med).onHand)).toBe(10);expect(before.invoices.filter(i=>i.patientId===p)).toEqual([]);
 await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.locator('[data-section="rx"] > summary').click();await page.locator('.bill-saved-prescription summary').click();await page.getByLabel('Visit / prescription',{exact:true}).selectOption(v);await page.locator('[data-supply-id]').check();await expect(page.getByLabel('Unit price',{exact:true})).toHaveValue('');expect(await page.locator('#bill-form').evaluate(f=>f.checkValidity())).toBe(false);await page.getByLabel('Unit price',{exact:true}).fill('4.50');await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.bill-preview')).toContainText('₹13.50');const issued=(await state()).invoices.find(i=>i.patientId===p);expect(Number((await state()).medicines.find(m=>m.serviceId===med).onHand)).toBe(7);ok(await clinic.api.action('invoice.cancel',{invoiceId:issued.invoiceId,reason:'QA sample cancellation'}));const end=await state();expect(Number(end.medicines.find(m=>m.serviceId===med).onHand)).toBe(10);expect(end.medicines.find(m=>m.serviceId===med).unitPrice??null).toBeNull();
});

test('billing an unknown catalogue price rejects a stale quote after the saved price changes',async()=>{
 const med=ok(await clinic.api.action('medicine.save',{name:'QA stale unknown quote'})).id,p=await patient('QA stale price patient');ok(await clinic.api.action('medicine.save',{serviceId:med,name:'QA stale unknown quote',unitPrice:10}));denied(await clinic.api.action('invoice.create',{patientId:p,lines:[{serviceId:med,quantity:1,unitPrice:8,catalogueUnitPrice:''}]}));const bill=ok(await clinic.api.action('invoice.create',{patientId:p,lines:[{serviceId:med,quantity:1,unitPrice:8,catalogueUnitPrice:10}]})).id;ok(await clinic.api.action('medicine.save',{serviceId:med,name:'QA stale unknown quote',unitPrice:''}));const s=await state();expect(Number(s.lines.find(l=>l.invoiceId===bill).unitPrice)).toBe(8);
});
