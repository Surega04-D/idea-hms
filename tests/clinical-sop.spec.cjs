const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `sop-${Date.now()}`;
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




let clinic, foreign;
test.setTimeout(180000);
test.beforeAll(async()=>{clinic=await tenant('a');foreign=await tenant('b');});
async function setting(enabled){return ok(await clinic.api.action('clinic.save',{name:'QA SOP clinic',pharmacyEnabled:enabled}));}
async function patient(name='QA SOP patient',healthHistory){return ok(await clinic.api.action('patient.save',{name,phone:'0000000000',birthDate:'1990-01-01',sex:'Unknown',...(healthHistory?{healthHistory}:{})})).id;}
async function visit(p){
  let state=ok(await clinic.api.state());
  for(const called of state.queue.filter(e=>e.status==='Called'))ok(await clinic.api.action('queue.finish',{queueEntryId:called.queueEntryId}));
  const queueEntryId=ok(await clinic.api.action('queue.join',{patientId:p,arrivalType:'Walk-in'})).id;
  ok(await clinic.api.action('queue.callNext',{queueDate:(await clinic.api.state()).queueDate}));
  const visitId=ok(await clinic.api.action('visit.start',{queueEntryId})).id;
  return {visitId,queueEntryId};
}
async function finish(v,extra={}){const current=ok(await clinic.api.state()).visits.find(x=>x.visitId===v.visitId);return clinic.api.action('visit.save',{visitId:v.visitId,revision:current.revision,complaints:'Reported pain',diagnosis:'Clinician diagnosis',complete:true,...extra});}
async function treatment(name='QA root canal'){return ok(await clinic.api.action('service.save',{name,unit:'procedure',unitPrice:1500})).id;}
async function medicine(name='QA prescribed medicine',stock=0){return ok(await clinic.api.action('medicine.save',{name,unit:'tablet',unitPrice:10,openingStock:stock,...(stock?{batchNumber:'SOP-B1',expiryDate:'2099-12-31'}:{})})).id;}
const rx=(serviceId,quantity=6)=>({rowId:crypto.randomUUID(),serviceId,medicineName:'External prescribed medicine',unit:'tablet',quantity,dose:'Clinician dose',frequency:'After meals as prescribed',duration:'3 days',instructions:'Doctor instructions'});
const work=(serviceId)=>({rowId:crypto.randomUUID(),serviceId,quantity:1,workDone:'Access prepared and cleaned',tooth:'16',nextStep:'Review',billable:true});
const png='iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAE0lEQVR4nGP8//8/AwMDEwMYAAAkBgMBXaJOiAAAAABJRU5ErkJggg==';
async function upload(api,v,data=png,name='xray.png',key=crypto.randomUUID()){
  return (await api.context.post('/attachment-upload',{data:{payload:{visitId:v.visitId,dataBase64:data,fileName:name,tooth:'16',category:'X-ray'},requestKey:key},headers:{'X-CSRF-Token':api.csrf},timeout:60000})).json();
}
test('intake history is shared with queue registration and frozen at visit start',async()=>{
  expect(ok(await clinic.api.state()).clinic.pharmacyEnabled).toBe('N');
  const health={conditions:'Diabetes reported',previousTreatments:'Previous root canal',allergies:'Patient reports reaction',currentMedicines:'Patient reported medicine',operations:'Prior operation',familyHistory:'Patient reported history'};
  const registration={name:'QA history patient',phone:'0000000000',sex:'Unknown',healthHistory:health};
  denied(await clinic.api.action('queue.register',{...registration,ageYears:'-1'}));
  denied(await clinic.api.action('patient.save',{...registration,ageYears:'3.5'}));
  const manual=ok(await clinic.api.action('patient.save',{...registration,name:'QA existing card',ageYears:36,mrn:' ih-00001 '})).id;
  for (const action of ['patient.save','queue.register']) {
    const duplicate=await clinic.api.action(action,{...registration,ageYears:36,mrn:'ih-00001'});
    expect(duplicate.error).toContain('This patient ID already exists');
  }
  const entry=ok(await clinic.api.action('queue.register',{...registration,ageYears:'0'})).id;
  let state=ok(await clinic.api.state()),p=state.queue.find(e=>e.queueEntryId===entry).patientId;
  expect(state.patients.find(x=>x.patientId===manual)).toMatchObject({mrn:'IH-00001',ageYears:36});
  expect(state.patients.find(x=>x.patientId===p)).toMatchObject({mrn:'IH-00002',ageYears:0,healthHistory:health});
  expect(state.patients).toHaveLength(2);
  expect(state.queue).toHaveLength(1);
  expect(state.patients.find(x=>x.patientId===p).birthDate ?? null).toBeNull();
  expect(state.patients.find(x=>x.patientId===p).hasHospitalCard).not.toBe('Y');
  expect(ok(await clinic.api.action('queue.join',{patientId:p,hasHospitalCard:true})).id).toBe(entry);
  expect(ok(await clinic.api.state()).patients.find(x=>x.patientId===p).hasHospitalCard).toBe('Y');
  ok(await clinic.api.action('queue.callNext',{queueDate:(await clinic.api.state()).queueDate}));const v=ok(await clinic.api.action('visit.start',{queueEntryId:entry})).id;
  ok(await clinic.api.action('patient.save',{patientId:p,name:'QA history patient',phone:'0000000000',ageYears:1,sex:'Unknown',hasHospitalCard:false,healthHistory:{note:'Updated patient background',vitals:'QA background vitals'}}));
  state=ok(await clinic.api.state());
  const visitRecord=state.visits.find(x=>x.visitId===v);
  expect(state.patients.find(x=>x.patientId===p)).toMatchObject({ageYears:1,hasHospitalCard:'N',healthHistory:{...health,note:'Updated patient background',vitals:'QA background vitals'}});
  expect(JSON.parse(visitRecord.healthSnapshotJson)).toEqual(health);
  ok(await clinic.api.action('visit.save',{visitId:v,revision:visitRecord.revision,patientNote:'QA combined consultation note',vitals:'QA visit vitals',complete:true,prepareBill:false}));
  state=ok(await clinic.api.state());
  expect(state.queue.find(e=>e.queueEntryId===entry).status).toBe('Completed');
  expect(state.visits.find(x=>x.visitId===v)).toMatchObject({patientNote:'QA combined consultation note',vitals:'QA visit vitals'});
});
test('external pharmacy finishes a walk-in visit, prepares one bill and copies only structured prescription',async()=>{
  await setting('N');const p=await patient(),v=await visit(p),service=await treatment(),med=await medicine();
  const t=work(service),m=rx(med);
  ok(await finish(v,{treatments:[t],medications:[m],prescription:'PRIVATE LEGACY NOTE',prepareBill:true}));
  let state=ok(await clinic.api.state());expect(state.billRequests.find(r=>r.visitId===v.visitId).status).toBe('Ready');
  const line={serviceId:service,quantity:1,unitPrice:1500,sourceRowId:t.rowId};
  const concurrent=await Promise.all([clinic.api.action('invoice.checkout',{visitId:v.visitId,patientId:p,lines:[line]}),...Array.from({length:6},()=>clinic.api.state())]);
  const invoice=ok(concurrent[0]).id;concurrent.slice(1).forEach(ok);
  state=ok(await clinic.api.state());const bill=state.invoices.find(i=>i.invoiceId===invoice);
  expect(JSON.parse(bill.prescriptionJson).medicines[0].dose).toBe(m.dose);expect(bill.prescriptionJson).not.toContain('PRIVATE LEGACY');
  expect(state.billRequests.find(r=>r.visitId===v.visitId).status).toBe('Billed');
  denied(await clinic.api.action('invoice.checkout',{visitId:v.visitId,patientId:p,lines:[line]}));
  denied(await clinic.api.action('invoice.checkout',{patientId:p,lines:[{serviceId:med,quantity:1,unitPrice:10}]}));
  denied(await clinic.api.action('medicine.stock.add',{serviceId:med,quantity:1,batchNumber:'NO',expiryDate:'2099-12-31'}));
  ok(await clinic.api.action('invoice.cancel',{invoiceId:invoice,reason:'QA cancel'}));
  expect(ok(await clinic.api.state()).billRequests.find(r=>r.visitId===v.visitId).status).toBe('Ready');
  ok(await clinic.api.action('visit.billDismiss',{visitId:v.visitId}));
  expect(ok(await clinic.api.state()).billRequests.find(r=>r.visitId===v.visitId).status).toBe('No charge');
});
test('in-house pharmacy confirms partial supply, deducts only issued stock and restores exact batch on cancellation',async()=>{
  await setting('Y');const p=await patient('QA supply'),v=await visit(p),med=await medicine('QA stock medicine',10),m=rx(med,6);
  ok(await finish(v,{medications:[m],prepareBill:true}));
  const lines=[{serviceId:med,quantity:4,sourceRowId:m.rowId,unitPrice:10}];
  const draft=ok(await clinic.api.action('invoice.create',{patientId:p,visitId:v.visitId,lines})).id;
  let state=ok(await clinic.api.state());expect(Number(state.medicines.find(x=>x.serviceId===med).onHand)).toBe(10);
  denied(await clinic.api.action('invoice.update',{invoiceId:draft,draftVersion:1,patientId:p,visitId:v.visitId,lines:[{...lines[0],quantity:7}]}));
  ok(await clinic.api.action('invoice.issue',{invoiceId:draft,draftVersion:1}));
  state=ok(await clinic.api.state());expect(Number(state.medicines.find(x=>x.serviceId===med).onHand)).toBe(6);expect(state.lines.find(x=>x.invoiceId===draft).batches[0].batchNumber).toBe('SOP-B1');
  ok(await clinic.api.action('invoice.cancel',{invoiceId:draft,reason:'QA return'}));
  expect(Number(ok(await clinic.api.state()).medicines.find(x=>x.serviceId===med).onHand)).toBe(10);
});
test('completed treatment quantities, visit revision and patient links cannot be tampered with',async()=>{
  const p=await patient('QA validation'),v=await visit(p),service=await treatment('QA validation treatment'),t=work(service);
  denied(await finish(v,{treatments:[{...t,quantity:0}],prepareBill:true}));
  denied(await finish(v,{medications:[{...rx(null),dose:''}],prepareBill:true}));
  ok(await finish(v,{treatments:[t],prepareBill:true}));
  denied(await clinic.api.action('visit.save',{visitId:v.visitId,revision:2,diagnosis:'overwrite'}));
  denied(await clinic.api.action('invoice.create',{patientId:p,visitId:v.visitId,lines:[{serviceId:service,quantity:2,sourceRowId:t.rowId,unitPrice:1500}]}));
  const other=await patient('QA another');denied(await clinic.api.action('invoice.create',{patientId:other,visitId:v.visitId,lines:[{serviceId:service,quantity:1,unitPrice:1500}]}));
  denied(await foreign.api.action('visit.save',{visitId:v.visitId,revision:1,complaints:'foreign'}));
});
test('X-rays preserve original bytes and metadata, enforce CSRF, clinic access and completion lock',async()=>{
  const p=await patient('QA xray'),v=await visit(p),key=crypto.randomUUID();
  const attachment=ok(await upload(clinic.api,v,png,'X-ray 16.png',key)).id;
  expect((await upload(clinic.api,v,png,'X-ray 16.png',key)).replayed).toBe(true);
  let state=ok(await clinic.api.state());expect(state.attachments.filter(f=>f.visitId===v.visitId)).toHaveLength(1);expect(JSON.stringify(state)).not.toContain(png);
  const response=await clinic.api.context.get('/attachment?attachmentId='+attachment);expect(response.status()).toBe(200);expect(response.headers()['cache-control']).toBe('no-store');expect(await response.body()).toEqual(Buffer.from(png,'base64'));
  expect((await foreign.api.context.get('/attachment?attachmentId='+attachment)).status()).toBe(404);
  denied(await upload(foreign.api,v));
  const noCsrf=await clinic.api.context.post('/attachment-upload',{data:{payload:{visitId:v.visitId,dataBase64:png,fileName:'x.png'},requestKey:crypto.randomUUID()}});expect(noCsrf.status()).not.toBe(200);
  denied(await upload(clinic.api,v,Buffer.from('<svg onload="bad()"></svg>').toString('base64'),'fake.png'));
  denied(await upload(clinic.api,v,'%%%','invalid.png'));
  ok(await finish(v,{prepareBill:false}));denied(await upload(clinic.api,v));
  ok(await clinic.api.action('attachment.archive',{attachmentId:attachment,reason:'QA wrong image'}));
  expect((await clinic.api.context.get('/attachment?attachmentId='+attachment)).status()).toBe(404);
  expect(sql(`SELECT length(data_base64) FROM clinical_attachment_data WHERE attachment_id=${q(attachment)} AND organization_party_id=${q(clinic.org)}`)).not.toBe('');
});
test('PDF reports download safely and oversized files are rejected',async()=>{
  const p=await patient('QA PDF'),v=await visit(p),pdf=Buffer.from('%PDF-1.4\nQA report\n%%EOF').toString('base64');
  const id=ok(await upload(clinic.api,v,pdf,'report.pdf')).id;
  const response=await clinic.api.context.get('/attachment?attachmentId='+id);expect(response.headers()['content-type']).toContain('application/pdf');expect(response.headers()['content-disposition']).toContain('attachment;');
  denied(await upload(clinic.api,v,Buffer.alloc(10485761).toString('base64'),'large.png'));
  ok(await finish(v,{prepareBill:false}));
});
test('billing staff see prescription instructions but not history, treatment notes or file contents',async()=>{
  const username=prefix+'-reception';ok(await clinic.api.action('staff.create',{username,password,displayName:'QA reception',role:'RECEPTION'}));const reception=await client(username);
  const state=ok(await reception.state());expect(state.visits).toEqual([]);expect(state.attachments).toEqual([]);expect(state.patients.every(p=>!('healthHistory' in p))).toBe(false); // Reception can maintain intake history.
  expect(state.billSources.length).toBeGreaterThan(0);expect(JSON.stringify(state.billSources)).not.toContain('Access prepared and cleaned');
  const billingUsername=prefix+'-billing';ok(await clinic.api.action('staff.create',{username:billingUsername,password,displayName:'QA billing only',role:'RECEPTION',permissions:['patients.view','billing.view','billing.manage']}));const billing=await client(billingUsername);
  const limited=ok(await billing.state());expect(limited.patients.every(p=>!('healthHistory' in p))).toBe(true);expect(limited.visits).toEqual([]);expect(limited.attachments).toEqual([]);
  denied(await billing.action('attachment.save',{visitId:'foreign',dataBase64:png}));
});
test('browser intake, clinical rows, file upload and external bill printing work on desktop and mobile',async({page})=>{
  await setting('N');const browserService=await treatment('QA general consultation');
  await page.context().addCookies((await clinic.api.context.storageState()).cookies);await page.goto(baseURL);await expect(page.locator('.sidebar')).toBeVisible();
  await page.goto(baseURL+'/#/patients');await page.locator('.page-head').getByRole('button',{name:'Register patient',exact:true}).click();await page.getByLabel('Full name',{exact:true}).fill('QA browser SOP');await page.getByLabel('Age (years)').fill('36');await page.getByLabel('Sex',{exact:true}).selectOption('Unknown');await page.getByLabel('Phone number',{exact:true}).fill('9000000254');await page.locator('.sop-section summary').filter({hasText:'Health history'}).click();await page.getByLabel('Patient note',{exact:true}).fill('Browser allergy');await page.getByRole('button',{name:'Save patient',exact:true}).click();await expect(page.getByRole('heading',{name:'QA browser SOP',exact:true})).toBeVisible();
  const state=ok(await clinic.api.state()),p=state.patients.find(x=>x.name==='QA browser SOP'),v=await visit(p.patientId);
  await page.goto(baseURL+'/#/patients/'+p.patientId+'/profile');await page.reload();await page.locator('.patient-care-history').getByRole('button',{name:'Record visit',exact:true}).click();
  await page.getByLabel('Patient note',{exact:true}).fill('Browser complaint and diagnosis');await page.getByRole('button',{name:'Add treatment',exact:true}).click();await page.getByLabel('Saved treatment',{exact:true}).selectOption(browserService);await page.getByLabel('Care notes').fill('Browser treatment note');await page.getByRole('button',{name:'Add medicine',exact:true}).click();await page.getByLabel('Medicine name',{exact:true}).fill('Outside medicine');await page.getByLabel('Dose',{exact:true}).fill('Doctor dose');await page.getByLabel('Timing / frequency').fill('Doctor timing');await page.getByLabel('Duration',{exact:true}).fill('Doctor duration');
  await expect(page.getByRole('heading',{name:'Reports & images',exact:true})).toBeVisible();await expect(page.getByLabel('File category',{exact:true})).toHaveValue('Report');expect(await page.getByLabel('Area / site for file · optional',{exact:true}).evaluate(el=>el.required)).toBe(false);
  await page.locator('#clinical-file').setInputFiles({name:'browser-report.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#clinical-upload-status')).toHaveText('File saved.');await expect(page.getByLabel('Care notes')).toHaveValue('Browser treatment note');
  expect(ok(await clinic.api.state()).attachments.find(f=>f.visitId===v.visitId&&f.fileName==='browser-report.png').category).toBe('Report');
  for(const category of ['Image','Other']){await page.getByLabel('File category',{exact:true}).selectOption(category);await page.locator('#clinical-file').setInputFiles({name:`browser-${category}.png`,mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#clinical-upload-status')).toHaveText('File saved.');expect(ok(await clinic.api.state()).attachments.find(f=>f.visitId===v.visitId&&f.fileName===`browser-${category}.png`).category).toBe(category);}
  await page.getByLabel('File category',{exact:true}).selectOption('X-ray');await expect(page.getByLabel('File category',{exact:true})).toHaveValue('X-ray');
  await page.screenshot({path:'.local/sop-consultation.png'});await page.getByRole('button',{name:'Complete visit',exact:true}).click();await expect(page.getByText('Browser treatment note',{exact:true})).toBeVisible();await page.getByRole('tab',{name:'Prescriptions',exact:true}).click();await page.getByRole('button',{name:'Print prescription',exact:true}).click();await expect(page.getByRole('heading',{name:'Prescription',exact:true}).first()).toBeVisible();const print=await page.pdf({path:'.local/sop-prescription.pdf',format:'A4',printBackground:true});expect((print.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length).toBe(1);await page.getByRole('button',{name:'Close dialog',exact:true}).click();
  await page.goto(baseURL+'/#/billing/invoices');const ready=page.locator('.sop-ready').filter({hasText:'QA browser SOP'});await ready.getByRole('button',{name:'Create bill',exact:true}).click();await expect(page.locator('#bill-form')).toBeVisible();await expect(page.getByText('Outside medicine',{exact:true})).toBeVisible();await expect(page.getByText('Outside pharmacy:',{exact:false})).toBeVisible();
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.prescription-print')).toContainText('Outside medicine');await expect(page.locator('.bill-preview')).not.toContainText('Browser treatment note');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.locator('.bill-items-print')).toBeVisible();await page.screenshot({path:'.local/sop-mobile-bill.png',fullPage:true});
});

test('in-house supply controls keep a partial quantity through draft editing and issue',async({page})=>{
  await setting('Y');const p=await patient('QA UI supply'),v=await visit(p),med=await medicine('QA UI supply medicine',12),m=rx(med,6);
  ok(await finish(v,{medications:[m],prepareBill:true}));
  await page.context().addCookies((await clinic.api.context.storageState()).cookies);await page.goto(baseURL+'/#/billing/invoices');
  await page.locator('.sop-ready').filter({hasText:'QA UI supply'}).getByRole('button',{name:'Create bill',exact:true}).click();
  await page.getByLabel('Supply here',{exact:true}).check();await expect(page.locator('.bill-line.item')).toHaveCount(1);await page.getByLabel('Quantity',{exact:true}).fill('4');await page.getByRole('button',{name:'Save draft bill',exact:true}).click();await expect(page.locator('.bill-preview')).toContainText('QA UI supply medicine');
  await page.getByRole('button',{name:'Edit draft',exact:true}).click();await expect(page.getByLabel('Quantity',{exact:true})).toHaveValue('4');await expect(page.getByLabel('Supply here',{exact:true})).toBeChecked();
  await page.getByRole('button',{name:'Save & issue bill',exact:true}).click();await expect(page.locator('.bill-preview')).toContainText('Batch SOP-B1');
  let state=ok(await clinic.api.state());expect(Number(state.medicines.find(x=>x.serviceId===med).onHand)).toBe(8);const invoice=state.invoices.find(i=>i.visitId===v.visitId);
  await setting('N');ok(await clinic.api.action('invoice.cancel',{invoiceId:invoice.invoiceId,reason:'QA mode switch return'}));state=ok(await clinic.api.state());expect(Number(state.medicines.find(x=>x.serviceId===med).onHand)).toBe(12);
});
test('changing a prepared draft patient clears its prescription and releases the original request',async()=>{
  await setting('N');const p=await patient('QA draft source'),other=await patient('QA draft other'),v=await visit(p),service=await treatment('QA draft source treatment'),t=work(service);
  ok(await finish(v,{treatments:[t],medications:[rx(null)],prepareBill:true}));
  const draft=ok(await clinic.api.action('invoice.create',{patientId:p,visitId:v.visitId,lines:[{serviceId:service,quantity:1,unitPrice:1500,sourceRowId:t.rowId}]})).id;
  ok(await clinic.api.action('invoice.update',{invoiceId:draft,draftVersion:1,patientId:other,visitId:null,lines:[{description:'Consultation',quantity:1,unit:'visit',unitPrice:100}]}));
  const state=ok(await clinic.api.state()),invoice=state.invoices.find(i=>i.invoiceId===draft);expect(invoice.prescriptionJson).toBeFalsy();expect(invoice.visitId).toBeFalsy();expect(state.billRequests.find(r=>r.visitId===v.visitId).status).toBe('Ready');
});
test('switching to external pharmacy blocks issuing a medicine draft without changing stock',async()=>{
  await setting('Y');const p=await patient('QA pharmacy switch'),med=await medicine('QA mode switch medicine',8);
  const draft=ok(await clinic.api.action('invoice.create',{patientId:p,lines:[{serviceId:med,quantity:2,unitPrice:10}]})).id;
  await setting('N');denied(await clinic.api.action('invoice.issue',{invoiceId:draft,draftVersion:1}));
  const state=ok(await clinic.api.state());expect(state.invoices.find(i=>i.invoiceId===draft).status).toBe('Draft');expect(Number(state.medicines.find(m=>m.serviceId===med).onHand)).toBe(8);
});
test('clinical-only doctors can prescribe without prices but cannot edit another clinician or read billing',async()=>{
  const username=prefix+'-doctor';ok(await clinic.api.action('staff.create',{username,password,displayName:'QA SOP doctor',role:'DOCTOR'}));const doctor=await client(username),state=ok(await doctor.state());
  expect(state.services).toEqual([]);expect(state.medicines).toEqual([]);expect(state.invoices).toEqual([]);expect(state.clinicalTreatments.length).toBeGreaterThan(0);expect(state.prescribingMedicines.length).toBeGreaterThan(0);expect(JSON.stringify(state.prescribingMedicines)).not.toContain('unitPrice');
  const p=await patient('QA protected visit'),v=await visit(p);
  denied(await doctor.action('visit.save',{visitId:v.visitId,revision:1,complaints:'Other doctor',diagnosis:'Other doctor'}));denied(await upload(doctor,v));denied(await doctor.action('visit.billDismiss',{visitId:v.visitId}));
  ok(await finish(v,{prepareBill:false}));
});

test('catalogue renames cannot silently substitute a different prescribed medicine',async()=>{
  await setting('Y');const p=await patient('QA renamed medicine'),v=await visit(p),med=await medicine('QA original prescribed name',5),m=rx(med,2);
  ok(await finish(v,{medications:[m],prepareBill:true}));
  ok(await clinic.api.action('medicine.save',{serviceId:med,name:'QA changed catalogue name',unit:'tablet',unitPrice:10}));
  denied(await clinic.api.action('invoice.checkout',{patientId:p,visitId:v.visitId,lines:[{serviceId:med,quantity:2,unitPrice:10,sourceRowId:m.rowId}]}));
  const state=ok(await clinic.api.state());expect(JSON.parse(state.visits.find(x=>x.visitId===v.visitId).medicationsJson)[0].medicineName).toBe('QA original prescribed name');expect(Number(state.medicines.find(x=>x.serviceId===med).onHand)).toBe(5);
  ok(await clinic.api.action('medicine.save',{serviceId:med,name:'QA original prescribed name',unit:'tablet',unitPrice:10}));
  const draft=ok(await clinic.api.action('invoice.create',{patientId:p,visitId:v.visitId,lines:[{serviceId:med,quantity:2,unitPrice:10,sourceRowId:m.rowId}]})).id;
  ok(await clinic.api.action('medicine.save',{serviceId:med,name:'QA renamed after draft',unit:'tablet',unitPrice:10}));
  denied(await clinic.api.action('invoice.issue',{invoiceId:draft,draftVersion:1}));
  expect(Number(ok(await clinic.api.state()).medicines.find(x=>x.serviceId===med).onHand)).toBe(5);
});

test('an expired session closes a protected consultation instead of leaving clinical notes over sign-in',async({page})=>{
  const username=prefix+'-session';ok(await clinic.api.action('staff.create',{username,password,displayName:'QA session clinician',role:'RECEPTION',permissions:['patients.view','clinical.view','clinical.manage','appointments.view']}));const staff=await client(username);
  const p=await patient('QA expired session'),v=await visit(p);
  await page.context().addCookies((await staff.context.storageState()).cookies);await page.goto(baseURL+'/#/patients/'+p+'/history');await page.getByRole('button',{name:'Open consultation',exact:true}).click();await page.getByLabel('Patient note',{exact:true}).fill('QA protected unsaved note');
  await staff.context.post('/logout',{data:{},headers:{'X-CSRF-Token':staff.csrf}});
  await page.getByRole('button',{name:'Save draft',exact:true}).click();await expect(page.getByLabel('Username',{exact:true})).toBeVisible();await expect(page.locator('#overlay')).toBeEmpty();
});


test('a clinician records food timing and an as-needed condition without a prescription unit selector',async({page})=>{
 await setting('N');const p=await patient('QA as-needed clinical patient'),v=await visit(p);await page.context().addCookies((await clinic.api.context.storageState()).cookies);await page.goto(baseURL+'/#/patients/'+p+'/profile');await page.locator('.patient-care-history').getByRole('button',{name:'Record visit',exact:true}).click();
 await page.getByLabel('Patient note',{exact:true}).fill('QA reported complaint and clinician assessment');await page.getByRole('button',{name:'Add medicine',exact:true}).click();await page.getByLabel('Medicine name',{exact:true}).fill('QA when-needed medicine');await expect(page.locator('#clinical-medications').getByLabel('Unit',{exact:true})).toHaveCount(0);
 await page.getByLabel('Dose',{exact:true}).fill('QA prescribed dose');await page.getByLabel('Duration',{exact:true}).fill('QA prescribed duration');await page.getByLabel('Food timing · optional',{exact:true}).selectOption('Before food');await page.getByLabel('Only when needed for · optional',{exact:true}).fill('pain');await page.getByRole('button',{name:'Complete visit',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
 const snapshot=ok(await clinic.api.state()),stored=JSON.parse(snapshot.visits.find(x=>x.visitId===v.visitId).medicationsJson)[0];expect(stored).toMatchObject({unit:'item',mealTiming:'Before food',asNeededFor:'pain',frequency:''});
 await page.getByRole('tab',{name:'Prescriptions',exact:true}).click();await expect(page.locator('#care-prescriptions')).toContainText('Before food');await page.getByRole('button',{name:'Print prescription',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('Only when needed for: pain');await page.getByRole('button',{name:'Close dialog',exact:true}).click();
 const bill=ok(await clinic.api.action('invoice.checkout',{patientId:p,visitId:v.visitId,lines:[{description:'QA consultation',quantity:1,unitPrice:100}]})).id;await page.goto(baseURL+'/#/billing/invoices/'+bill);await page.reload();await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('Before food');await expect(page.locator('.invoice-linked-prescription .prescription-print')).toContainText('Only when needed for: pain');await expect(page.locator('.invoice-linked-prescription .prescription-print')).not.toContainText('tablet');
 await expect(page.getByRole('button',{name:'Print bill',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Print prescription',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Prescription',exact:true});
 await expect(dialog).toContainText('QA when-needed medicine');
 await expect(dialog.locator('.bill-items-print')).toHaveCount(0);
 await page.emulateMedia({media:'print'});
 await expect(page.locator('.drawer .prescription-print')).toBeVisible();
 await expect(page.locator('.invoice-detail-page .bill-items-print')).toBeHidden();
 await page.emulateMedia({media:'screen'});
 await dialog.getByRole('button',{name:'Close dialog',exact:true}).click();
 await expect(page.getByRole('button',{name:'Print bill',exact:true})).toBeVisible();
});
