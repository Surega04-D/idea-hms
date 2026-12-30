const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `rxt-${Date.now()}`;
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
      "prescription_template",
      "clinic_role",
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
test.beforeAll(async()=>{clinic=await tenant('primary');});
const state=async()=>ok(await clinic.api.state());
const medication=(name='QA medicine',extra={})=>({medicineName:name,quantity:3,unit:'item',mealTiming:'After food',asNeededFor:'QA symptom as prescribed',instructions:'QA instructions only',...extra});
const save=(name,medications=[medication()],extra={})=>clinic.api.action('prescription.template.save',{name,medications,...extra});
const patient=async name=>ok(await clinic.api.action('patient.save',{name,phone:'0000000000',birthDate:'1990-01-01',sex:'Unknown'})).id;
async function open(page,route,api=clinic.api){await page.context().addCookies((await api.context.storageState()).cookies);await page.goto(baseURL+'/#/'+route);}
async function bill(page,p){await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.locator('[data-section="rx"] > summary').click();}
const latest=async id=>(await state()).prescriptionTemplates.find(t=>t.templateId===id);

test('named treatment templates are created in the UI and copied into billing and patient history',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const p=await patient('QA template patient');
 await open(page,'history');
 await page.getByRole('main').getByRole('link',{name:'Medicines',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Medicine list',exact:true})).toBeVisible();
 await page.getByRole('navigation',{name:'Medicine sections'}).getByRole('link',{name:'Prescription templates',exact:true}).click();
 await expect(page).toHaveURL(/#\/medicines\/templates$/);
 await page.getByRole('button',{name:'Create template',exact:true}).click();
 const dialog=page.getByRole('dialog');
 await dialog.getByLabel('Template name / treatment',{exact:true}).fill('QA dressing follow-up');
 await dialog.getByLabel('Prescription medicine',{exact:true}).fill('QA medicine A');
 await dialog.getByLabel('Prescribed quantity',{exact:true}).fill('3');
 await dialog.getByLabel('When to take',{exact:true}).selectOption('needed');
 await dialog.getByLabel('Only when needed for',{exact:true}).fill('QA symptom as prescribed');
 await dialog.getByLabel('Food timing · optional',{exact:true}).selectOption('After food');
 await dialog.getByLabel('Prescription instructions',{exact:true}).fill('QA patient instructions');
 await dialog.getByRole('button',{name:'Add medicine',exact:true}).click();
 await dialog.getByLabel('Prescription medicine',{exact:true}).nth(1).fill('QA medicine B');
 await dialog.getByLabel('Prescribed quantity',{exact:true}).nth(1).fill('2');
 await dialog.getByLabel('When to take',{exact:true}).nth(1).selectOption('time');
 await dialog.getByLabel('Time to take',{exact:true}).nth(1).fill('18:00');
 await dialog.screenshot({path:'.local/prescription-template-editor.png'});
 await dialog.getByRole('button',{name:'Save template',exact:true}).click();await expect(dialog).toBeHidden();
 await expect(page.getByRole('main')).toContainText('QA dressing follow-up');
 const template=(await state()).prescriptionTemplates.find(t=>t.name==='QA dressing follow-up');expect(template).toBeTruthy();
 const medicines=JSON.parse(template.medicationsJson);expect(medicines).toHaveLength(2);expect(medicines[1].frequency).toBe('At 6:00 PM');
 expect((await state()).invoices).toHaveLength(0);expect((await state()).billCareRecords).toHaveLength(0);
 await bill(page,p);
 await page.getByLabel('Treatment / medicine',{exact:true}).selectOption('custom');await page.getByLabel('Item description',{exact:true}).fill('QA consultation');await page.getByLabel('Unit price',{exact:true}).fill('250');
 await page.getByLabel('Prescription medicine',{exact:true}).fill('QA existing patient medicine');
 await page.getByLabel('Prescribed quantity',{exact:true}).fill('1');
 await page.getByLabel('Prescription template',{exact:true}).selectOption(template.templateId);
 await page.getByRole('button',{name:'Add to prescription',exact:true}).click();
 await expect(page.locator('#bill-rx-rows .bill-rx-row')).toHaveCount(3);
 await expect(page.getByLabel('Prescription medicine',{exact:true}).first()).toHaveValue('QA existing patient medicine');
 await expect(page.getByLabel('When to take',{exact:true}).nth(1)).toHaveValue('needed');
 await expect(page.getByLabel('Only when needed for',{exact:true}).nth(1)).toHaveValue('QA symptom as prescribed');
 await page.getByLabel('Prescribed quantity',{exact:true}).nth(1).fill('4');
 expect(await page.locator('.bill-line.item').count()).toBe(1);
 await page.screenshot({path:'.local/prescription-template-billing.png',fullPage:true});
 await page.getByRole('button',{name:'Save bill',exact:true}).click();
 await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('QA medicine A');
 await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('At 6:00 PM');
 const s=await state(),issued=s.invoices.find(i=>i.patientId===p),rx=JSON.parse(issued.prescriptionJson);
 expect(rx.medicines).toHaveLength(3);expect(rx.medicines[1].quantity).toBe(4);expect(Number(issued.total)).toBe(250);
 expect(s.lines.filter(l=>l.invoiceId===issued.invoiceId)).toHaveLength(1);
 expect(JSON.parse(s.billCareRecords.find(r=>r.invoiceId===issued.invoiceId).medicationsJson)).toHaveLength(3);
 expect(JSON.parse((await latest(template.templateId)).medicationsJson)[0].quantity).toBe(3);
 // Editing the reusable definition never edits an issued patient prescription.
 ok(await save('QA dressing updated',[medication('QA changed template medicine')],{templateId:template.templateId,revision:template.revision}));
 expect((await state()).invoices.find(i=>i.invoiceId===issued.invoiceId).prescriptionJson).toBe(issued.prescriptionJson);
 await open(page,`patients/${p}/profile`);await page.getByRole('tab',{name:'Prescriptions',exact:true}).click();
 await expect(page.locator('#care-prescriptions')).toContainText('QA medicine A');
 await open(page,'medicines/templates');
 await page.reload();
 await page.locator('section.sop-section').filter({hasText:'QA dressing updated'}).getByRole('button',{name:'Archive',exact:true}).click();
 await expect(page.getByText('QA dressing updated',{exact:true})).toHaveCount(0);
 await expect(dialog).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('template editing during a bill preserves the patient entries and cloned medicines have fresh identities',async({page})=>{
 const p=await patient('QA copy isolation patient');
 const id=ok(await save('QA repeatable list',[medication('QA repeatable medicine',{frequency:'Twice a day',asNeededFor:''})])).id;
 await bill(page,p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption('custom');await page.getByLabel('Item description',{exact:true}).fill('QA retained service');await page.getByLabel('Unit price',{exact:true}).fill('100');
 await page.getByLabel('Prescription medicine',{exact:true}).fill('QA retained medicine');
 await page.getByRole('button',{name:'Manage templates',exact:true}).click();
 const list=page.getByRole('dialog').locator('section.sop-section').filter({has:page.getByText('QA repeatable list',{exact:true})});
 await list.getByRole('button',{name:'Edit',exact:true}).click();
 await page.getByRole('dialog').getByLabel('Template name / treatment').fill('QA repeatable revised');
 await page.getByRole('dialog').getByRole('button',{name:'Save template',exact:true}).click();await expect(page.getByRole('dialog')).toBeHidden();
 await expect(page.getByLabel('Item description',{exact:true})).toHaveValue('QA retained service');
 await expect(page.getByLabel('Prescription medicine',{exact:true})).toHaveValue('QA retained medicine');
 for(let i=0;i<2;i++){
  await page.getByLabel('Prescription template',{exact:true}).selectOption(id);await page.getByRole('button',{name:'Add to prescription',exact:true}).click();await expect(page.locator('#bill-rx-rows .bill-rx-row')).toHaveCount(i+2);
 }
 const ids=await page.locator('#bill-rx-rows .bill-rx-row').evaluateAll(rows=>rows.map(r=>r.dataset.rowId));expect(new Set(ids).size).toBe(3);
 await page.getByRole('button',{name:'Save draft bill',exact:true}).click();await expect(page.getByRole('button',{name:'Edit draft',exact:true})).toBeVisible();
 const draft=(await state()).invoices.find(i=>i.patientId===p);expect(draft.status).toBe('Draft');expect((await state()).billCareRecords.some(r=>r.invoiceId===draft.invoiceId)).toBe(false);
 await page.getByRole('button',{name:'Edit draft',exact:true}).click();
 await expect(page.locator('#bill-rx-rows .bill-rx-row')).toHaveCount(3);
 await expect(page.getByLabel('When to take',{exact:true}).nth(1)).toHaveValue('Twice a day');
});

test('template validation, request replay, archive and stale edit protection',async()=>{
 for(const [name,medications] of [['', [medication()]],['QA empty',[]],['QA too many',Array.from({length:31},()=>medication())],['QA invalid',[medication('',{quantity:0})]],['QA food',[medication('QA invalid food',{mealTiming:'Unknown'})]],['QA qty',[medication('QA too precise',{quantity:'1.001'})]]])denied(await save(name,medications));
 const requestKey=crypto.randomUUID(),payload={name:'QA one request',medications:[medication('QA clean fields',{rowId:crypto.randomUUID(),fromBill:true,patientId:'not-a-patient',invoiceId:'not-an-invoice',unitPrice:999})]};
 const id=ok(await clinic.api.action('prescription.template.save',payload,requestKey)).id;
 expect(ok(await clinic.api.action('prescription.template.save',payload,requestKey)).id).toBe(id);
 denied(await clinic.api.action('prescription.template.save',{...payload,name:'QA another'},requestKey));
 denied(await save(' qa ONE request '));
 let row=await latest(id);const med=JSON.parse(row.medicationsJson)[0];for(const key of ['rowId','fromBill','patientId','invoiceId','unitPrice'])expect(med).not.toHaveProperty(key);
 ok(await save('QA revision two',[medication()],{templateId:id,revision:row.revision}));
 denied(await save('QA lost update',[medication()],{templateId:id,revision:row.revision}));
 denied(await clinic.api.action('prescription.template.archive',{templateId:id,revision:row.revision}));
 row=await latest(id);ok(await clinic.api.action('prescription.template.archive',{templateId:id,revision:row.revision}));expect(await latest(id)).toBeUndefined();
 denied(await save('QA archived update',[medication()],{templateId:id,revision:row.revision+1}));
});

test('templates have clinical permissions, clinic isolation and canonical medicine checks',async({page})=>{
 const other=await tenant('secondary');
 const medId=ok(await clinic.api.action('medicine.save',{name:'QA price-free saved medicine'})).id;
 const med=(await state()).prescribingMedicines.find(m=>m.serviceId===medId);
 const id=ok(await save('QA clinic-private template',[medication(med.name,{serviceId:medId,unit:med.unit})])).id;
 const row=await latest(id);
 expect((await other.api.state()).prescriptionTemplates).toEqual([]);
 denied(await other.api.action('prescription.template.save',{templateId:id,revision:row.revision,name:'QA stolen',medications:[medication()]}));
 denied(await other.api.action('prescription.template.archive',{templateId:id,revision:row.revision}));
 denied(await other.api.action('prescription.template.save',{name:'QA foreign medicine',medications:[medication(med.name,{serviceId:medId,unit:med.unit})]}));
 denied(await save('QA stale name',[medication('QA changed name',{serviceId:medId,unit:med.unit})]));
 ok(await clinic.api.action('staff.create',{displayName:'QA template clinician',username:`${prefix}-doctor`,password,role:'DOCTOR'}));
 const doctor=await client(`${prefix}-doctor`);
 const doctorPermissions=(await doctor.state()).user.permissions;
 expect(doctorPermissions).not.toContain('billing.manage');
 expect(doctorPermissions).not.toContain('medicines.view');
 ok(await clinic.api.action('clinic.save',{name:'QA template clinic',pharmacyEnabled:'Y'}));
 ok(await doctor.action('prescription.template.save',{name:'QA doctor list',medications:[medication()]}));
 await open(page,'history',doctor);
 await page.getByRole('main').getByRole('link',{name:'Medicines',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Medicine list',exact:true})).toBeVisible();
 await expect(page.getByRole('main')).toContainText(med.name);
 await expect(page.getByRole('columnheader',{name:'Rate (₹)',exact:true})).toHaveCount(0);
 await expect(page.getByRole('columnheader',{name:'Available stock',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Add medicine',exact:true})).toHaveCount(0);
 await page.getByRole('link',{name:'Prescription templates',exact:true}).click();
 await expect(page.getByRole('button',{name:'Create template',exact:true})).toBeVisible();
 await expect(page.getByRole('main')).toContainText('QA doctor list');
 ok(await clinic.api.action('staff.create',{displayName:'QA reception',username:`${prefix}-reception`,password,role:'RECEPTION',permissions:['medicines.view']}));
 const reception=await client(`${prefix}-reception`);expect((await reception.state()).prescriptionTemplates).toEqual([]);
 denied(await reception.action('prescription.template.save',{name:'QA reception list',medications:[medication()]}));
 denied(await reception.action('prescription.template.archive',{templateId:id,revision:row.revision}));
 expect(await latest(id)).toBeTruthy();
 await page.context().clearCookies();
 await open(page,'medicines',reception);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Medicine list',exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'Prescription templates',exact:true})).toHaveCount(0);
 await open(page,'medicines/templates',reception);
 await expect(page.getByRole('heading',{name:'Module access restricted',exact:true})).toBeVisible();
});

test('unpriced saved medicine templates do not move stock and stale or archived templates cannot be applied',async({page})=>{
 ok(await clinic.api.action('clinic.save',{name:'QA template clinic',pharmacyEnabled:'Y'}));
 const p=await patient('QA template stock patient');
 const medId=ok(await clinic.api.action('medicine.save',{name:'QA template stock medicine',openingStock:10,batchNumber:'QA-RX-TEMPLATE',expiryDate:'2030-12-31'})).id;
 let med=(await state()).medicines.find(m=>m.serviceId===medId);
 const id=ok(await save('QA stock-free prescription',[medication(med.name,{serviceId:medId,unit:med.unit})])).id;
 await bill(page,p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption('custom');await page.getByLabel('Item description',{exact:true}).fill('QA service only');await page.getByLabel('Unit price',{exact:true}).fill('100');
 await page.getByLabel('Prescription template',{exact:true}).selectOption(id);await page.getByRole('button',{name:'Add to prescription',exact:true}).click();await expect(page.getByLabel('Prescription medicine',{exact:true})).toHaveValue('QA template stock medicine');
 await expect(page.getByLabel('Supply here',{exact:true})).not.toBeChecked();
 expect(Number((await state()).medicines.find(m=>m.serviceId===medId).onHand)).toBe(10);
 await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('QA template stock medicine');
 await expect(page.locator('.bill-preview')).not.toContainText('QA template stock medicine');
 const end=await state();expect(Number(end.medicines.find(m=>m.serviceId===medId).onHand)).toBe(10);expect(end.medicines.find(m=>m.serviceId===medId).unitPrice??null).toBeNull();
 await bill(page,p);await page.getByLabel('Prescription template',{exact:true}).selectOption(id);
 ok(await clinic.api.action('medicine.status',{serviceId:medId,active:'N'}));
 await page.getByRole('button',{name:'Add to prescription',exact:true}).click();await expect(page.locator('#toast')).toContainText('changed or was archived');
 await expect(page.getByLabel('Prescription medicine',{exact:true})).toHaveValue('');
 await page.getByLabel('Prescription template',{exact:true}).selectOption(id);
 const row=await latest(id);ok(await clinic.api.action('prescription.template.archive',{templateId:id,revision:row.revision}));
 await page.getByRole('button',{name:'Add to prescription',exact:true}).click();await expect(page.locator('#toast')).toContainText('no longer available');
});


test('name-only templates stay independent when the catalogue later adds a medicine with the same name',async({page})=>{
 const name='QA name-only template medicine',p=await patient('QA name-only template patient');
 const id=ok(await save('QA name-only list',[medication(name,{asNeededFor:'',mealTiming:''})])).id;
 const savedId=ok(await clinic.api.action('medicine.save',{name,unit:'tablet'})).id;
 await bill(page,p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption('custom');await page.getByLabel('Item description',{exact:true}).fill('QA consultation');await page.getByLabel('Unit price',{exact:true}).fill('100');
 await page.getByLabel('Prescription template',{exact:true}).selectOption(id);await page.getByRole('button',{name:'Add to prescription',exact:true}).click();
 await expect(page.getByLabel('Prescription medicine',{exact:true})).toHaveValue(name);await expect(page.getByLabel('Supply here',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText(name);
 const s=await state(),invoice=s.invoices.find(i=>i.patientId===p),med=JSON.parse(invoice.prescriptionJson).medicines[0];expect(med.serviceId??null).toBeNull();expect(med.unit).toBe('item');expect(s.lines.some(l=>l.invoiceId===invoice.invoiceId&&l.serviceId===savedId)).toBe(false);
});
