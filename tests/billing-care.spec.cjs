const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `bcare-${Date.now()}`;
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
test.beforeAll(async()=>{clinic=await tenant('primary');});
const state=async()=>ok(await clinic.api.state());
async function patient(name){return ok(await clinic.api.action('patient.save',{name,phone:'0000000000',birthDate:'1990-01-01',sex:'Unknown',healthHistory:{allergies:'QA sample allergy history'}})).id;}
async function service(name){return ok(await clinic.api.action('service.save',{name,unit:'procedure',unitPrice:1500})).id;}
async function open(page,route,api=clinic.api){await page.context().addCookies((await api.context.storageState()).cookies);await page.goto(baseURL+'/#/'+route);await page.reload();}
const care=()=>({medications:[{rowId:crypto.randomUUID(),medicineName:'QA Paracetamol',quantity:3,unit:'tablet',instructions:'QA test instructions only'}]});
const line=()=>({description:'QA Root canal',quantity:1,unitPrice:1500,tooth:'36',workDone:'QA access and dressing performed'});

test('billing enters treatment notes and prescription once and saves them to patient history',async({page})=>{
 const p=await patient('QA one entry patient'),svc=await service('QA Root canal saved');await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption(svc);await page.locator('[data-section="note"] > summary').click();await page.getByLabel('Area / site · optional',{exact:true}).fill('36');await page.getByLabel('Care notes',{exact:true}).fill('QA access and dressing performed');
 await expect(page.locator('.bill-prescription').getByRole('button',{name:'Record visit',exact:true})).toHaveCount(0);await page.locator('[data-section="rx"] > summary').click();await page.getByRole('button',{name:'Add prescription medicine',exact:true}).click();await page.getByLabel('Prescription medicine',{exact:true}).fill('QA Paracetamol');await page.getByLabel('Prescription instructions',{exact:true}).fill('QA test instructions only');await page.getByLabel('Prescribed quantity',{exact:true}).fill('3');await page.screenshot({path:'.local/billing-care-form.png',fullPage:true,animations:'disabled'});await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('QA Paracetamol');await expect(page.locator('.invoice-linked-prescription .prescription-print tbody tr').first().locator('td').nth(1)).toHaveText('3');await expect(page.locator('.bill-preview')).not.toContainText('QA access and dressing performed');await expect(page.locator('.invoice-linked-prescription .prescription-print')).not.toContainText('Dose & timing');await expect(page.locator('.bill-preview .prescription-print')).toHaveCount(0);
 const bill=(await state()).invoices.find(invoice=>invoice.patientId===p);
 await page.goto(baseURL+'/#/billing/invoices');
 await page.getByRole('button',{name:bill.invoiceNumber,exact:true}).click();
 const invoiceDialog=page.getByRole('dialog');
 await expect(invoiceDialog.getByRole('button',{name:'Print bill',exact:true})).toBeVisible();
 await page.emulateMedia({media:'print'});
 await expect(page.locator('.bill-items-print')).toBeVisible();
 await expect(page.locator('.invoice-linked-prescription')).toBeHidden();
 const billPdf=await page.pdf({format:'A4',printBackground:true});
 expect((billPdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length).toBe(1);
 await page.emulateMedia({media:'screen'});
 await invoiceDialog.getByRole('button',{name:'Print prescription',exact:true}).click();
 const prescriptionDialog=page.getByRole('dialog',{name:'Prescription',exact:true});
 await expect(prescriptionDialog).toContainText('QA Paracetamol');
 const sheet=prescriptionDialog.locator('.prescription-sheet');
 await expect(sheet.locator('.prescription-details')).toContainText('QA one entry patient');
 await expect(sheet.locator('.prescription-details dt')).toHaveText(['Patient','Prescriber','Patient ID','Date']);
 await expect(sheet.getByRole('columnheader')).toHaveText(['Medicine','Directions','Quantity']);
 await expect(sheet.locator('.prescription-signature')).toHaveText('Prescriber signature');
 await expect(sheet.getByRole('row').nth(1).getByRole('cell')).toHaveText(['QA Paracetamol','QA test instructions only','3']);
 await page.setViewportSize({width:390,height:844});
 expect(await sheet.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true);
 await page.setViewportSize({width:1280,height:900});
 await expect(prescriptionDialog.getByRole('button',{name:'Print prescription',exact:true})).toBeVisible();
 await expect(prescriptionDialog.getByRole('button',{name:'Print bill',exact:true})).toHaveCount(0);
 await page.emulateMedia({media:'print'});
 await expect(page.locator('.drawer .prescription-print')).toBeVisible();
 await expect(page.locator('.bill-items-print')).toHaveCount(0);
 const prescriptionPdf=await page.pdf({format:'A4',printBackground:true});
 expect((prescriptionPdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length).toBe(1);
 await page.emulateMedia({media:'screen'});
 await prescriptionDialog.getByRole('button',{name:'Back to bill',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('button',{name:'Print bill',exact:true})).toBeVisible();
 const originalClinicName=(await state()).clinic.name;
 try {
  ok(await clinic.api.action('clinic.save',{name:'QALongClinicName'.repeat(10)}));
  await page.goto(baseURL+'/#/billing/invoices/'+bill.invoiceId);await page.reload();
  await page.getByRole('button',{name:'Print prescription',exact:true}).click();
  const longNameSheet=page.getByRole('dialog',{name:'Prescription',exact:true}).locator('.prescription-sheet');
  await page.setViewportSize({width:390,height:844});
  expect(await longNameSheet.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true);
  await page.setViewportSize({width:1280,height:900});
  await page.emulateMedia({media:'print'});
  expect(await longNameSheet.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true);
  const longNamePdf=await page.pdf({format:'A4',printBackground:true});
  expect((longNamePdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length).toBe(1);
 } finally {
  await page.emulateMedia({media:'screen'});await page.setViewportSize({width:1280,height:900});
  ok(await clinic.api.action('clinic.save',{name:originalClinicName}));
  await page.reload();
 }
 await page.goto(baseURL+'/#/patients/'+p+'/profile');const history=page.locator('.patient-care-history');await expect(history).toContainText('QA Root canal saved');await expect(history).toContainText('36');await expect(history).toContainText('QA access and dressing performed');await expect(history).toContainText('QA Paracetamol');await expect(history.locator('.billing-care-record')).toHaveCount(1);expect((await state()).visits.filter(v=>v.patientId===p)).toEqual([]);await history.locator('.billing-care-record').getByRole('button',{name:'Add amendment',exact:true}).click();await page.getByLabel('Amendment',{exact:true}).fill('QA appended care correction');await page.getByRole('button',{name:'Save amendment',exact:true}).click();await expect(history).toContainText('QA appended care correction');await page.screenshot({path:'.local/billing-care-patient.png',fullPage:true,animations:'disabled'});
});

test('draft care stays editable and publishes once on issue; cancelling preserves clinical facts',async()=>{
 const p=await patient('QA draft care patient'),c=care(),payload={patientId:p,care:c,lines:[line()]};const draft=ok(await clinic.api.action('invoice.create',payload)).id;let s=await state();expect(s.billCareRecords.filter(r=>r.patientId===p)).toEqual([]);const inv=s.invoices.find(i=>i.invoiceId===draft),saved=s.lines.find(l=>l.invoiceId===draft);expect(saved.tooth).toBe('36');expect(JSON.parse(inv.careDraftJson).medications[0].quantity).toBe(3);
 ok(await clinic.api.action('invoice.update',{invoiceId:draft,draftVersion:inv.draftVersion,patientId:p,care:{medications:[{...c.medications[0],quantity:2}]},lines:[{...saved,workDone:'QA revised clinical work',unitPrice:1200}]}));s=await state();const version=s.invoices.find(i=>i.invoiceId===draft).draftVersion;denied(await clinic.api.action('invoice.update',{invoiceId:draft,draftVersion:1,patientId:p,care:c,lines:[line()]}));ok(await clinic.api.action('invoice.issue',{invoiceId:draft,draftVersion:version}));s=await state();expect(s.billCareRecords.filter(r=>r.invoiceId===draft)).toHaveLength(1);expect(s.billCareRecords.find(r=>r.invoiceId===draft).treatmentsJson).toContain('QA revised clinical work');expect(JSON.parse(s.invoices.find(i=>i.invoiceId===draft).prescriptionJson).medicines[0].quantity).toBe(2);
 ok(await clinic.api.action('invoice.cancel',{invoiceId:draft,reason:'QA financial cancellation'}));expect((await state()).billCareRecords.filter(r=>r.invoiceId===draft)).toHaveLength(1);
});

test('care and bill commit atomically and request replay does not duplicate history',async()=>{
 const p=await patient('QA atomic care patient');denied(await clinic.api.action('invoice.checkout',{patientId:p,care:care(),lines:[line()],payments:[{amount:-1,method:'Cash'}]}));let s=await state();expect(s.invoices.filter(i=>i.patientId===p)).toEqual([]);expect(s.billCareRecords.filter(r=>r.patientId===p)).toEqual([]);const key=crypto.randomUUID(),payload={patientId:p,care:care(),lines:[line()]};const first=ok(await clinic.api.action('invoice.checkout',payload,key));expect(ok(await clinic.api.action('invoice.checkout',payload,key)).id).toBe(first.id);s=await state();expect(s.billCareRecords.filter(r=>r.patientId===p)).toHaveLength(1);expect(s.invoices.filter(r=>r.patientId===p)).toHaveLength(1);
});

test('billing-only staff cannot edit clinical content, but can issue an unchanged clinician draft',async()=>{
 const p=await patient('QA scoped clinical care'),draft=ok(await clinic.api.action('invoice.create',{patientId:p,care:care(),lines:[line()]})).id;const username=prefix+'-cashier';ok(await clinic.api.action('staff.create',{username,password,displayName:'QA cashier',role:'RECEPTION',permissions:['patients.view','billing.view','billing.manage']}));const cashier=await client(username);let s=ok(await cashier.state());expect(s.billCareRecords).toEqual([]);expect(s.lines.find(l=>l.invoiceId===draft).workDone).toBeUndefined();expect(s.lines.find(l=>l.invoiceId===draft).tooth).toBeUndefined();const inv=s.invoices.find(i=>i.invoiceId===draft),saved=s.lines.find(l=>l.invoiceId===draft);
 denied(await cashier.action('invoice.update',{invoiceId:draft,patientId:p,draftVersion:inv.draftVersion,care:care(),lines:[saved]}));denied(await cashier.action('invoice.update',{invoiceId:draft,patientId:p,draftVersion:inv.draftVersion,lines:[{...saved,description:'Wrong procedure'}]}));denied(await cashier.action('invoice.update',{invoiceId:draft,patientId:p,draftVersion:inv.draftVersion,lines:[{...saved,workDone:'Forged medical note'}]}));denied(await cashier.action('invoice.update',{invoiceId:draft,patientId:p,draftVersion:inv.draftVersion,lines:[{description:'Other fee',quantity:1,unitPrice:1500}]}));ok(await cashier.action('invoice.issue',{invoiceId:draft,draftVersion:inv.draftVersion}));const end=await state();expect(end.billCareRecords.find(r=>r.invoiceId===draft).treatmentsJson).toContain('QA access and dressing performed');expect((await cashier.state()).billCareRecords).toEqual([]);
});

test('patient changes clear care and foreign clinic records and amendments are rejected',async()=>{
 const p=await patient('QA care first'),next=await patient('QA care second'),draft=ok(await clinic.api.action('invoice.create',{patientId:p,care:care(),lines:[line()]})).id;let s=await state();const inv=s.invoices.find(i=>i.invoiceId===draft),saved=s.lines.find(l=>l.invoiceId===draft);ok(await clinic.api.action('invoice.update',{invoiceId:draft,draftVersion:inv.draftVersion,patientId:next,care:{medications:[]},lines:[{...saved,tooth:'',workDone:''}],issue:true}));s=await state();expect(s.billCareRecords.filter(r=>r.invoiceId===draft)).toEqual([]);expect(s.invoices.find(r=>r.invoiceId===draft).prescriptionJson).toBeFalsy();const record=ok(await clinic.api.action('invoice.checkout',{patientId:p,care:care(),lines:[line()]})).id;ok(await clinic.api.action('bill.care.amend',{invoiceId:record,note:'QA appended correction'}));const other=await tenant('foreign');denied(await other.api.action('bill.care.amend',{invoiceId:record,note:'Forged'}));expect((await state()).amendments.filter(a=>a.invoiceId===record)).toHaveLength(1);
});


test('treatment notes alone create a care record without inventing a prescription or diagnosis',async()=>{
 const p=await patient('QA treatment only patient'),invoice=ok(await clinic.api.action('invoice.checkout',{patientId:p,lines:[line()]})).id;const s=await state(),r=s.billCareRecords.find(c=>c.invoiceId===invoice);expect(JSON.parse(r.treatmentsJson)[0]).toMatchObject({name:'QA Root canal',tooth:'36',workDone:'QA access and dressing performed'});expect(JSON.parse(r.medicationsJson)).toEqual([]);expect(s.invoices.find(i=>i.invoiceId===invoice).prescriptionJson).toBeFalsy();expect(s.visits.filter(v=>v.patientId===p)).toEqual([]);
});

test('inline clinic supply respects prescribed quantities, stock and cancellation while keeping care history',async({page})=>{
 ok(await clinic.api.action('clinic.save',{name:'QA pharmacy care',pharmacyEnabled:'Y'}));const med=ok(await clinic.api.action('medicine.save',{name:'QA inline supply medicine',unitPrice:10,openingStock:10,batchNumber:'QA-CARE',expiryDate:'2030-12-31'})).id,p=await patient('QA inline supply patient');await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption('custom');await page.getByLabel('Item description',{exact:true}).fill('QA consultation');await page.getByLabel('Unit price',{exact:true}).fill('100');await page.locator('[data-section="rx"] > summary').click();await page.getByLabel('Prescription medicine',{exact:true}).fill('QA inline supply medicine');await expect(page.getByRole('combobox',{name:'Prescription unit',exact:true})).toHaveCount(0);await expect(page.locator('[data-rx-unit]')).toHaveValue('tablet');await page.getByLabel('Prescribed quantity',{exact:true}).fill('3');await page.locator('[data-supply-id]').check();await expect(page.locator('.bill-line.item')).toHaveCount(2);await page.getByLabel('Prescribed quantity',{exact:true}).fill('4');await page.getByLabel('Prescribed quantity',{exact:true}).press('Tab');await expect(page.getByLabel('Quantity',{exact:true}).nth(1)).toHaveValue('3');await page.getByLabel('Prescribed quantity',{exact:true}).fill('3');await page.getByLabel('Prescribed quantity',{exact:true}).press('Tab');await page.getByLabel('Quantity',{exact:true}).nth(1).fill('2');await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('3 tablet');let s=await state();const invoice=s.invoices.find(i=>i.patientId===p);expect(Number(s.medicines.find(m=>m.serviceId===med).onHand)).toBe(8);expect(s.billCareRecords.filter(r=>r.invoiceId===invoice.invoiceId)).toHaveLength(1);ok(await clinic.api.action('invoice.cancel',{invoiceId:invoice.invoiceId,reason:'QA cancel'}));s=await state();expect(Number(s.medicines.find(m=>m.serviceId===med).onHand)).toBe(10);expect(s.billCareRecords.filter(r=>r.invoiceId===invoice.invoiceId)).toHaveLength(1);ok(await clinic.api.action('clinic.save',{name:'QA prescription care',pharmacyEnabled:'N'}));
});

test('switching patients clears inline care, and background refresh preserves typed notes and medicines',async({page})=>{
 const p=await patient('QA first inline patient'),next=await patient('QA next inline patient');await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption('custom');await page.getByLabel('Item description',{exact:true}).fill('QA treatment');await page.getByLabel('Unit price',{exact:true}).fill('100');await page.locator('[data-section="note"] > summary').click();await page.locator('[data-section="rx"] > summary').click();await page.getByLabel('Area / site · optional',{exact:true}).fill('46');await page.getByLabel('Care notes',{exact:true}).fill('QA unsaved work');await page.getByLabel('Prescription medicine',{exact:true}).fill('QA unsaved medicine');const work=page.getByLabel('Care notes',{exact:true});await work.focus();const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/state');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await response;await expect(work).toHaveValue('QA unsaved work');await expect(work).toBeFocused();await expect(page.getByLabel('Prescription medicine',{exact:true})).toHaveValue('QA unsaved medicine');await page.getByLabel('Patient',{exact:true}).selectOption(next);await expect(page.getByLabel('Care notes',{exact:true})).toHaveValue('');await expect(page.getByLabel('Area / site · optional',{exact:true})).toHaveValue('');await expect(page.getByLabel('Prescription medicine',{exact:true})).toHaveValue('');await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.bill-preview')).toBeVisible();expect((await state()).billCareRecords.filter(r=>r.patientId===next)).toEqual([]);
});


test('saving billed care finishes only this patient current called token',async()=>{
 const p=await patient('QA called billing patient'),next=await patient('QA next waiting patient');ok(await clinic.api.action('queue.join',{patientId:p,arrivalType:'Walk-in'}));ok(await clinic.api.action('queue.join',{patientId:next,arrivalType:'Walk-in'}));ok(await clinic.api.action('queue.callNext',{queueDate:(await state()).queueDate}));ok(await clinic.api.action('invoice.checkout',{patientId:p,care:care(),lines:[line()]}));let s=await state();expect(s.queue.find(q=>q.patientId===p).status).toBe('Completed');expect(s.queue.find(q=>q.patientId===next).status).toBe('Waiting');ok(await clinic.api.action('queue.callNext',{queueDate:(await state()).queueDate}));s=await state();expect(s.queue.find(q=>q.patientId===next).status).toBe('Called');
});


test('clinical-only doctors can read and print care without prices and amend only their own record',async({page})=>{
 const username=prefix+'-doctor';const doctorId=ok(await clinic.api.action('staff.create',{username,password,displayName:'QA care doctor',role:'DOCTOR',permissions:['patients.view','clinical.view','clinical.manage']})).id;const p=await patient('QA doctor care patient');const invoice=ok(await clinic.api.action('invoice.checkout',{patientId:p,care:{...care(),doctorUserId:doctorId},lines:[line()]})).id;const doctor=await client(username),s=ok(await doctor.state());expect(s.invoices).toEqual([]);expect(s.lines).toEqual([]);const own=s.billCareRecords.find(r=>r.invoiceId===invoice);expect(own.treatmentsJson).not.toContain('unitPrice');expect(own.treatmentsJson).toContain('QA access and dressing performed');ok(await doctor.action('bill.care.amend',{invoiceId:invoice,note:'QA clinician correction'}));const another=s.billCareRecords.find(r=>r.doctorUserId!==doctorId);denied(await doctor.action('bill.care.amend',{invoiceId:another.invoiceId,note:'Not my record'}));denied(await doctor.action('invoice.checkout',{patientId:p,care:care(),lines:[line()]}));await open(page,'patients/'+p+'/profile',doctor);await page.getByRole('tab',{name:'Prescriptions',exact:true}).click();await page.locator('.prescription-history-card').getByRole('button',{name:'Print prescription',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('QA Paracetamol');await expect(page.getByRole('dialog')).not.toContainText('₹1,500');
});


test('saved medicine units stay canonical and stale names or units cannot silently change the prescription',async({page})=>{
 const p=await patient('QA medicine identity patient'),med=ok(await clinic.api.action('medicine.save',{name:'QA original medicine',unit:'tablet'})).id;
 const row={rowId:crypto.randomUUID(),serviceId:med,medicineName:'QA original medicine',unit:'bottle',quantity:3};denied(await clinic.api.action('invoice.checkout',{patientId:p,care:{medications:[row]},lines:[line()]}));ok(await clinic.api.action('medicine.save',{serviceId:med,name:'QA renamed medicine',unit:'capsule'}));denied(await clinic.api.action('invoice.checkout',{patientId:p,care:{medications:[{...row,unit:'tablet'}]},lines:[line()]}));const invoice=ok(await clinic.api.action('invoice.checkout',{patientId:p,care:{medications:[{...row,medicineName:'QA renamed medicine',unit:'capsule'}]},lines:[line()]})).id;expect(JSON.parse((await state()).invoices.find(i=>i.invoiceId===invoice).prescriptionJson).medicines[0].unit).toBe('capsule');await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.locator('[data-section="rx"] > summary').click();await page.getByLabel('Prescription medicine',{exact:true}).fill('QA renamed medicine');await expect(page.locator('[data-rx-unit]')).toHaveValue('capsule');await expect(page.getByRole('combobox',{name:'Prescription unit',exact:true})).toHaveCount(0);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption('custom');await page.getByLabel('Item description',{exact:true}).fill('QA stale UI consultation');await page.getByLabel('Unit price',{exact:true}).fill('100');ok(await clinic.api.action('medicine.save',{serviceId:med,name:'QA final medicine',unit:'tablet'}));const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/state');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await response;await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('#bill-error')).toContainText('medicine name or unit changed');await expect(page.getByLabel('Prescription medicine',{exact:true})).toHaveValue('QA renamed medicine');await page.getByLabel('Prescription medicine',{exact:true}).fill('QA final medicine');await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('QA final medicine');
});

test('a custom prescription cannot be supplied as an untracked custom bill item',async()=>{
 const p=await patient('QA untracked medicine patient'),c=care(),m=c.medications[0];denied(await clinic.api.action('invoice.checkout',{patientId:p,care:c,lines:[{description:m.medicineName,unit:m.unit,quantity:3,unitPrice:10,sourceRowId:m.rowId}]}));let s=await state();expect(s.invoices.filter(i=>i.patientId===p)).toEqual([]);expect(s.billCareRecords.filter(i=>i.patientId===p)).toEqual([]);const invoice=ok(await clinic.api.action('invoice.checkout',{patientId:p,care:c,lines:[line()]})).id;s=await state();expect(JSON.parse(s.invoices.find(i=>i.invoiceId===invoice).prescriptionJson).medicines[0].quantity).toBe(3);expect(s.lines.filter(l=>l.invoiceId===invoice&&l.catalogueType==='medicine')).toEqual([]);
});


test('general consultations and therapy sessions save care without dental fields or a required prescription',async({page})=>{
 const cases=[
  {name:'QA General consultation',unit:'consultation',site:'',notes:'QA reason for visit, examination findings and advice recorded'},
  {name:'QA Physiotherapy session',unit:'session',site:'Left shoulder',notes:'QA session, care provided and follow-up recorded'}
 ];
 for(const [index,item] of cases.entries()){
  const p=await patient(item.name+' patient'),svc=ok(await clinic.api.action('service.save',{name:item.name,unit:item.unit,unitPrice:300})).id;
  await page.setViewportSize(index?{width:390,height:844}:{width:1440,height:1000});await open(page,'billing/invoices/new');
  await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption(svc);
  await page.locator('[data-section="note"] > summary').click();
  const site=page.getByLabel('Area / site · optional',{exact:true});await expect(site).toHaveValue('');expect(await site.evaluate(el=>el.required)).toBe(false);
  if(item.site)await site.fill(item.site);await page.getByLabel('Care notes',{exact:true}).fill(item.notes);
  await expect(page.locator('#bill-form')).not.toContainText(/dentist|Tooth \/ area/);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:index?'.local/common-clinic-mobile.png':'.local/common-clinic-billing.png',fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.bill-preview')).toContainText(item.name);
  await expect(page.getByRole('button',{name:'Print bill',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Print prescription',exact:true})).toHaveCount(0);
  const snapshot=await state(),invoice=snapshot.invoices.find(i=>i.patientId===p),record=snapshot.billCareRecords.find(r=>r.invoiceId===invoice.invoiceId);
  expect(JSON.parse(record.treatmentsJson)[0]).toMatchObject({name:item.name,unit:item.unit,workDone:item.notes});expect(JSON.parse(record.treatmentsJson)[0].tooth||'').toBe(item.site);
  expect(JSON.parse(record.medicationsJson)).toEqual([]);expect(invoice.prescriptionJson).toBeFalsy();expect(snapshot.lines.filter(l=>l.invoiceId===invoice.invoiceId&&l.catalogueType==='medicine')).toEqual([]);
  await page.goto(baseURL+'/#/patients/'+p+'/profile');await expect(page.getByRole('heading',{name:'Care history',exact:true})).toBeVisible();await expect(page.locator('.patient-care-history')).toContainText(item.notes);
 }
});


test('food and when-needed directions survive draft editing and print in the separate prescription history',async({page})=>{
 const p=await patient('QA meal and when-needed patient');await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);
 await page.getByLabel('Treatment / medicine',{exact:true}).selectOption('custom');await page.getByLabel('Item description',{exact:true}).fill('QA consultation');await page.getByLabel('Unit price',{exact:true}).fill('100');
 await page.locator('[data-section="note"] > summary').click();await page.locator('[data-section="rx"] > summary').click();await page.getByLabel('Care notes',{exact:true}).fill('QA clinician examination recorded');await page.getByLabel('Prescription medicine',{exact:true}).fill('QA first medicine');await page.getByLabel('Prescribed quantity',{exact:true}).fill('3');
 await expect(page.locator('.bill-prescription').getByRole('combobox',{name:/Unit/})).toHaveCount(0);await page.getByLabel('Food timing · optional',{exact:true}).selectOption('After food');await page.getByLabel('When to take',{exact:true}).selectOption('needed');await page.getByLabel('Only when needed for',{exact:true}).fill('pain');await page.getByLabel('Prescription instructions',{exact:true}).fill('QA exact clinician instructions');
 await page.getByRole('button',{name:'Add prescription medicine',exact:true}).click();await page.getByLabel('Prescription medicine',{exact:true}).nth(1).fill('QA second medicine');await page.getByLabel('Food timing · optional',{exact:true}).nth(1).selectOption('Before food');
 await page.getByRole('button',{name:'Save draft bill',exact:true}).click();await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('After food');await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('Only when needed for: pain');
 await page.getByRole('button',{name:'Edit draft',exact:true}).click();await expect(page.getByLabel('Food timing · optional',{exact:true}).first()).toHaveValue('After food');await expect(page.getByLabel('Only when needed for',{exact:true}).first()).toHaveValue('pain');await expect(page.getByLabel('Prescription instructions',{exact:true}).first()).toHaveValue('QA exact clinician instructions');
 await page.screenshot({path:'.local/prescription-directions-form.png',fullPage:true,animations:'disabled'});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'.local/prescription-directions-mobile.png',fullPage:true,animations:'disabled'});await page.setViewportSize({width:1280,height:900});await page.getByRole('button',{name:'Save & issue bill',exact:true}).click();await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('Before food');
 const s=await state(),invoice=s.invoices.find(i=>i.patientId===p),rx=JSON.parse(invoice.prescriptionJson);expect(rx.medicines[0]).toMatchObject({mealTiming:'After food',asNeededFor:'pain',quantity:3,unit:'item',instructions:'QA exact clinician instructions'});expect(JSON.parse(s.billCareRecords.find(r=>r.invoiceId===invoice.invoiceId).medicationsJson)[0]).toMatchObject({mealTiming:'After food',asNeededFor:'pain'});
 await page.goto(baseURL+'/#/patients/'+p+'/profile');await expect(page.getByRole('tab',{name:'Visits & treatments',exact:true})).toHaveAttribute('aria-selected','true');await expect(page.locator('#care-visits')).toContainText('QA clinician examination recorded');await expect(page.locator('#care-visits .prescription-print')).toHaveCount(0);
 await page.getByRole('tab',{name:'Prescriptions',exact:true}).click();await expect(page.locator('#care-visits')).toBeHidden();await expect(page.locator('#care-prescriptions')).toContainText('After food');await expect(page.locator('#care-prescriptions')).toContainText('Only when needed for: pain');await expect(page.locator('#care-prescriptions')).not.toContainText('QA clinician examination recorded');
 await page.screenshot({path:'.local/prescriptions-history.png',fullPage:true,animations:'disabled'});await page.getByRole('button',{name:'Print prescription',exact:true}).click();await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));expect(await page.title()).not.toContain('undefined');await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));await expect(page.getByRole('dialog')).toContainText('Only when needed for: pain');await page.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.getByRole('tab',{name:'Prescriptions',exact:true}).focus();await page.keyboard.press('ArrowRight');await expect(page.getByRole('tab',{name:'Reports & images',exact:true})).toBeFocused();await expect(page.locator('#care-files')).toContainText('No reports or images saved');
 await page.setViewportSize({width:390,height:844});await page.getByRole('tab',{name:'Prescriptions',exact:true}).click();await expect(page.locator('#care-prescriptions')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'.local/prescriptions-history-mobile.png',fullPage:true,animations:'disabled'});
});

test('prescription directions reject invalid values without inventing food timing',async()=>{
 const p=await patient('QA prescription direction validation');
 for(const bad of [{mealTiming:'unsupported'},{asNeededFor:'x'.repeat(201)},{asNeededFor:{condition:'pain'}}])denied(await clinic.api.action('invoice.checkout',{patientId:p,care:{medications:[{rowId:crypto.randomUUID(),medicineName:'QA medicine',quantity:1,...bad}]},lines:[line()]}));
 expect((await state()).invoices.filter(i=>i.patientId===p)).toEqual([]);
 const id=ok(await clinic.api.action('invoice.checkout',{patientId:p,care:{medications:[{rowId:crypto.randomUUID(),medicineName:'QA name-only liquid',quantity:1}]},lines:[line()]})).id;
 expect(JSON.parse((await state()).invoices.find(i=>i.invoiceId===id).prescriptionJson).medicines[0]).toMatchObject({unit:'item',mealTiming:'',asNeededFor:''});
});


test('a medicine sold on the bill appears in the prescription with its own timing',async({page})=>{
 ok(await clinic.api.action('clinic.save',{name:'QA pharmacy care',pharmacyEnabled:'Y'}));
 const stock={unitPrice:2,openingStock:50,batchNumber:'QA-LINK',expiryDate:'2030-12-31'},first=ok(await clinic.api.action('medicine.save',{name:'QA linked tablet',...stock})).id,second=ok(await clinic.api.action('medicine.save',{name:'QA evening tablet',...stock})).id,p=await patient('QA linked medicine patient');
 const items=page.getByLabel('Treatment / medicine',{exact:true}),quantity=page.getByLabel('Quantity',{exact:true}),names=page.getByLabel('Prescription medicine',{exact:true}),prescribed=page.getByLabel('Prescribed quantity',{exact:true}),when=page.getByLabel('When to take',{exact:true}),price=page.getByLabel('Unit price',{exact:true});
 await open(page,'billing/invoices/new');
 // Chosen before the patient on purpose: picking the first patient must not drop it.
 await items.selectOption(first);await expect(names).toHaveValue('QA linked tablet');await page.getByLabel('Patient',{exact:true}).selectOption(p);await expect(names).toHaveValue('QA linked tablet');
 await quantity.fill('10');await expect(prescribed).toHaveValue('10');await expect(page.locator('[data-tag="rx"]')).toHaveText('1 medicine');
 await when.selectOption('needed');await page.getByLabel('Only when needed for',{exact:true}).fill('Pain');
 // A blank line is reused, and changing the medicine must not carry over the old directions.
 await page.getByRole('button',{name:'Add item',exact:true}).click();await page.getByRole('button',{name:'Add item',exact:true}).click();await expect(items).toHaveCount(2);
 await items.nth(1).selectOption(first);await expect(names).toHaveCount(2);await when.nth(1).selectOption('needed');await page.getByLabel('Only when needed for',{exact:true}).nth(1).fill('Fever');
 await items.nth(1).selectOption(second);await expect(names.nth(1)).toHaveValue('QA evening tablet');await expect(when.nth(1)).toHaveValue('');await expect(page.getByLabel('Only when needed for',{exact:true}).first()).toHaveValue('Pain');
 await quantity.nth(1).fill('5');await when.nth(1).selectOption('time');
 // A closed part opens itself when something inside still needs an answer.
 const rx=page.locator('[data-section="rx"]');await rx.locator('> summary').click();await expect(rx).not.toHaveAttribute('open','');await page.getByRole('button',{name:'Save draft bill',exact:true}).click();await expect(rx).toHaveAttribute('open','');
 await page.getByLabel('Time to take',{exact:true}).nth(1).fill('18:00');
 await page.screenshot({path:'.local/simple-bill-linked.png',fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Save draft bill',exact:true}).click();const printed=page.locator('.invoice-linked-prescription .prescription-print');await expect(printed).toContainText('At 6:00 PM');await expect(printed).toContainText('Only when needed for: Pain');
 await page.getByRole('button',{name:'Edit draft',exact:true}).click();await expect(when.first()).toHaveValue('needed');await expect(page.getByLabel('Time to take',{exact:true}).nth(1)).toHaveValue('18:00');
 await page.getByRole('button',{name:'Save & issue bill',exact:true}).click();await expect(page.locator('.bill-preview')).toContainText('₹30.00');
 const s=await state(),invoice=s.invoices.find(i=>i.patientId===p),saved=JSON.parse(s.billCareRecords.find(r=>r.invoiceId===invoice.invoiceId).medicationsJson);
 expect(saved).toHaveLength(2);expect(saved[0]).toMatchObject({medicineName:'QA linked tablet',quantity:10,asNeededFor:'Pain'});expect(saved[1]).toMatchObject({medicineName:'QA evening tablet',quantity:5,frequency:'At 6:00 PM'});expect(Number(s.medicines.find(m=>m.serviceId===first).onHand)).toBe(40);
 // Removing from the bill removes the prescription row; removing from the prescription keeps the sale.
 await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);await items.selectOption(first);await page.getByRole('button',{name:'Add item',exact:true}).click();await items.nth(1).selectOption(second);await expect(names).toHaveCount(2);
 await page.getByRole('button',{name:'Remove item',exact:true}).first().click();await expect(names).toHaveCount(1);await expect(names).toHaveValue('QA evening tablet');
 await page.getByRole('button',{name:'Remove from prescription',exact:true}).click();await expect(names).toHaveValue('');await expect(items).toHaveCount(1);await expect(price).toHaveValue('2');
 await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.bill-preview')).toContainText('₹2.00');await expect(printed).toHaveCount(0);
 ok(await clinic.api.action('clinic.save',{name:'QA prescription care',pharmacyEnabled:'N'}));
});

test('one care note covers the bill, keeps older notes and stays hidden from reception',async({page})=>{
 const p=await patient('QA single note patient'),two=[line(),{...line(),description:'QA Cleaning',tooth:'',workDone:'QA scaling done'}];
 // An older draft with a note on each treatment opens with both in the one note.
 const draft=ok(await clinic.api.action('invoice.create',{patientId:p,care:care(),lines:two})).id;await open(page,'billing/invoices/'+draft);await page.getByRole('button',{name:'Edit draft',exact:true}).click();
 const note=page.getByLabel('Care notes',{exact:true});await expect(note).toHaveCount(1);await expect(note).toBeVisible();await expect(note).toHaveValue('QA Root canal (36): QA access and dressing performed\nQA Cleaning: QA scaling done');
 await page.getByRole('button',{name:'Save draft changes',exact:true}).click();await expect(page.locator('.bill-preview')).toBeVisible();
 let s=await state();expect(s.lines.filter(l=>l.invoiceId===draft&&(l.workDone||l.tooth))).toEqual([]);expect(JSON.parse(s.invoices.find(i=>i.invoiceId===draft).careDraftJson).note).toContain('QA scaling done');
 const username=prefix+'-notecash';ok(await clinic.api.action('staff.create',{username,password,displayName:'QA note cashier',role:'RECEPTION',permissions:['patients.view','billing.view','billing.manage']}));const cashier=await client(username);expect(JSON.stringify(ok(await cashier.state()))).not.toContain('QA scaling done');
 // Reception can still issue it, and the clinician's note survives untouched.
 let invoice=s.invoices.find(i=>i.invoiceId===draft);ok(await cashier.action('invoice.issue',{invoiceId:draft,draftVersion:invoice.draftVersion}));s=await state();
 const treatments=JSON.parse(s.billCareRecords.find(r=>r.invoiceId===draft).treatmentsJson);expect(treatments[0].name).toBe('QA Root canal');expect(treatments[0].workDone).toContain('QA scaling done');
 denied(await cashier.action('invoice.create',{patientId:p,care:{note:'QA reception note'},lines:[{description:'QA item',quantity:1,unitPrice:10}]}));
 denied(await clinic.api.action('invoice.create',{patientId:p,care:{note:'x'.repeat(5001)},lines:[{description:'QA item',quantity:1,unitPrice:10}]}));
 // A bill with medicines only still keeps the note.
 ok(await clinic.api.action('clinic.save',{name:'QA pharmacy care',pharmacyEnabled:'Y'}));const med=ok(await clinic.api.action('medicine.save',{name:'QA note tablet',unitPrice:2,openingStock:5,batchNumber:'QA-NOTE',expiryDate:'2030-12-31'})).id;
 const only=ok(await clinic.api.action('invoice.checkout',{patientId:p,care:{note:'QA advice only'},lines:[{serviceId:med,quantity:1}]})).id;expect(JSON.parse((await state()).billCareRecords.find(r=>r.invoiceId===only).treatmentsJson)).toMatchObject([{name:'Care note',workDone:'QA advice only'}]);
 ok(await clinic.api.action('clinic.save',{name:'QA prescription care',pharmacyEnabled:'N'}));
});
