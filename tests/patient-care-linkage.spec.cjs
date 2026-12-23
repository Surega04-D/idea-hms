const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `carelink-${Date.now()}`;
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




const {readFileSync}=require('node:fs');const path=require('node:path');
let clinic;
test.setTimeout(180000);
test.beforeAll(async()=>{clinic=await tenant('primary');});
async function patient(name){return ok(await clinic.api.action('patient.save',{name,phone:'0000000000',birthDate:'1990-01-01',sex:'Unknown'})).id;}
async function start(p){return ok(await clinic.api.action('visit.start',{patientId:p})).id;}
async function complete(id,extra={}){const row=ok(await clinic.api.state()).visits.find(v=>v.visitId===id);return clinic.api.action('visit.save',{visitId:id,revision:row.revision,complaints:'QA reason for visit',diagnosis:'QA clinician diagnosis',complete:true,prepareBill:false,...extra});}
const rx=()=>({rowId:crypto.randomUUID(),medicineName:'QA prescribed medicine',quantity:3,unit:'tablet',dose:'QA clinician dose',frequency:'QA clinician timing',duration:'QA clinician duration',instructions:'QA patient instructions'});
async function upload(id,name='QA-Xray.png'){return (await clinic.api.context.post('/attachment-upload',{data:{payload:{visitId:id,fileName:name,dataBase64:readFileSync(path.join(__dirname,'fixtures','clinical-valid.png')).toString('base64'),category:'X-ray'},requestKey:crypto.randomUUID()},headers:{'X-CSRF-Token':clinic.api.csrf}})).json();}
async function open(page,route,api=clinic.api){await page.context().addCookies((await api.context.storageState()).cookies);await page.goto(baseURL+'/#/'+route);}
async function service(name){return ok(await clinic.api.action('service.save',{name,unit:'procedure',unitPrice:1500})).id;}
async function manualBill(page,p,svc){await open(page,'billing/invoices/new');await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption(svc);await page.getByLabel('Unit price',{exact:true}).fill('750');}

test('a clinician can record a patient visit directly and reuse their open record',async()=>{
 const p=await patient('QA direct care'),v=await start(p);expect(await start(p)).toBe(v);expect(ok(await clinic.api.state()).visits.filter(x=>x.patientId===p)).toHaveLength(1);
 ok(await complete(v,{treatments:[{rowId:crypto.randomUUID(),name:'RC',quantity:1,unit:'procedure',tooth:'16',workDone:'QA RC work actually performed',nextStep:'QA review',billable:false}],medications:[rx()]}));
 const state=ok(await clinic.api.state());expect(state.billSources.find(x=>x.visitId===v).prescriptionJson).toContain('QA prescribed medicine');expect(state.billRequests.find(x=>x.visitId===v)).toBeUndefined();
});

test('patient details show dated treatment work and every visit file without an appointment',async({page})=>{
 const p=await patient('QA patient care timeline');await open(page,'patients/'+p+'/profile');await page.getByRole('button',{name:'Record visit',exact:true}).click();
 await page.getByLabel('Presenting complaints').fill('QA pain reported that day');await page.getByLabel('Diagnosis',{exact:true}).fill('QA recorded diagnosis');await page.getByRole('button',{name:'Add treatment',exact:true}).click();await page.getByLabel('Treatment name',{exact:true}).fill('RC');await page.getByLabel('Area / site · optional',{exact:true}).fill('16');await page.getByLabel('Care notes',{exact:true}).fill('QA RC access and dressing');await page.getByLabel('Next step · optional',{exact:true}).fill('QA next review');
 await page.locator('#clinical-file').setInputFiles({name:'QA first report.png',mimeType:'image/png',buffer:readFileSync(path.join(__dirname,'fixtures','clinical-valid.png'))});await expect(page.locator('#clinical-upload-status')).toHaveText('File saved.');await page.getByRole('button',{name:'Complete visit',exact:true}).click();await expect(page.getByText('QA RC access and dressing',{exact:true})).toBeVisible();
 const second=await start(p);ok(await upload(second,'QA second Xray.png'));ok(await complete(second,{treatments:[{rowId:crypto.randomUUID(),name:'RP',quantity:1,unit:'procedure',workDone:'QA RP work actually performed',billable:false}]}));
 await page.goto(baseURL+'/#/patients/'+p+'/profile');await page.reload();const history=page.locator('.patient-care-history');await expect(history).toContainText('QA pain reported that day');await expect(history).toContainText('QA RC access and dressing');await expect(history).toContainText('QA RP work actually performed');await expect(history.locator('#care-visits .visit-card')).toHaveCount(2);await page.getByRole('tab',{name:'Reports & images',exact:true}).click();await expect(history.locator('#care-visits')).toBeHidden();await expect(history.getByRole('link',{name:'Report · QA first report.png'})).toBeVisible();await expect(history.getByRole('link',{name:'X-ray · QA second Xray.png'})).toBeVisible();await expect(history.locator('#care-files .report-history-card')).toHaveCount(2);
 await expect.poll(()=>page.locator('.app-shell').evaluate(el=>el.getBoundingClientRect().left>=document.querySelector('.sidebar').getBoundingClientRect().width-1)).toBe(true);
 await page.screenshot({path:'.local/patient-care-history.png',fullPage:true,animations:'disabled'});
});

test('a manual bill can select the completed prescription even when no bill was prepared',async({page})=>{
 const p=await patient('QA manual prescription'),v=await start(p),svc=await service('QA manual treatment');ok(await complete(v,{medications:[rx()]}));
 await manualBill(page,p,svc);await page.locator('[data-section="rx"] > summary').click();await page.locator('.bill-saved-prescription summary').click();await page.getByLabel('Visit / prescription',{exact:true}).selectOption(v);await expect(page.locator('.bill-prescription')).toContainText('QA patient instructions');await expect(page.getByLabel('Unit price',{exact:true})).toHaveValue('750');await expect(page.locator('.bill-line.item')).toHaveCount(1);
 await page.getByRole('button',{name:'Save draft bill',exact:true}).click();await expect(page.locator('.bill-preview .prescription-print')).toContainText('QA prescribed medicine');await page.getByRole('button',{name:'Edit draft',exact:true}).click();await expect(page.getByLabel('Visit / prescription',{exact:true})).toHaveValue(v);await page.getByRole('button',{name:'Save & issue bill',exact:true}).click();await expect(page.locator('.bill-preview .prescription-print')).toContainText('QA clinician timing');
 await page.emulateMedia({media:'print'});await expect(page.locator('.app-shell')).toHaveCSS('margin-left','0px');await expect(page.locator('.bill-preview .prescription-print')).toBeVisible();await page.pdf({path:'.local/manual-bill-prescription.pdf',format:'A4',printBackground:true});await page.emulateMedia({media:'screen'});
});

test('inline billing care retains patient, items and edited rate through a saved draft',async({page})=>{
 const p=await patient('QA care while billing'),svc=await service('QA bill care treatment');await manualBill(page,p,svc);await page.locator('[data-section="note"] > summary').click();await page.locator('[data-section="rx"] > summary').click();await page.getByLabel('Area / site · optional',{exact:true}).fill('36');await page.getByLabel('Care notes',{exact:true}).fill('QA billing actual work');await page.getByLabel('Prescription medicine',{exact:true}).fill('QA outside prescription');await page.getByLabel('Prescribed quantity',{exact:true}).fill('3');await page.getByRole('button',{name:'Save draft bill',exact:true}).click();await expect(page.locator('.bill-preview .prescription-print')).toContainText('QA outside prescription');await page.getByRole('button',{name:'Edit draft',exact:true}).click();await expect(page.getByLabel('Patient',{exact:true})).toHaveValue(p);await expect(page.getByLabel('Unit price',{exact:true})).toHaveValue('750');await expect(page.getByLabel('Care notes',{exact:true})).toHaveValue('QA billing actual work');await expect(page.getByLabel('Prescription medicine',{exact:true})).toHaveValue('QA outside prescription');await page.getByRole('button',{name:'Save & issue bill',exact:true}).click();await expect(page.locator('.bill-preview .prescription-print')).toContainText('QA outside prescription');await page.goto(baseURL+'/#/patients/'+p+'/profile');await expect(page.locator('.patient-care-history')).toContainText('QA billing actual work');
});

test('changing patients removes the former prescription and its pending visit',async({page})=>{
 const first=await patient('QA first prescription'),second=await patient('QA second prescription'),v=await start(first),svc=await service('QA patient switch treatment');ok(await complete(v,{medications:[rx()]}));
 await manualBill(page,first,svc);await page.locator('[data-section="rx"] > summary').click();await page.locator('.bill-saved-prescription summary').click();await page.getByLabel('Visit / prescription',{exact:true}).selectOption(v);await page.getByLabel('Patient',{exact:true}).selectOption(second);await expect(page.getByLabel('Visit / prescription',{exact:true})).toHaveValue('');await expect(page.locator('.bill-prescription')).not.toContainText('QA prescribed medicine');
 await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.bill-preview')).toBeVisible();const state=ok(await clinic.api.state()),invoice=state.invoices.find(i=>i.patientId===second);expect(invoice.visitId).toBeFalsy();expect(invoice.prescriptionJson).toBeFalsy();
});

test('billing-only staff can select prescriptions but cannot read treatment notes or X-rays',async({page})=>{
 const p=await patient('QA permission care'),v=await start(p),svc=await service('QA limited billing treatment');ok(await upload(v));ok(await complete(v,{medications:[rx()],treatments:[{rowId:crypto.randomUUID(),name:'RC',quantity:1,unit:'procedure',workDone:'QA PRIVATE clinical work',billable:false}]}));
 const username=prefix+'-cashier';ok(await clinic.api.action('staff.create',{username,password,displayName:'QA cashier',role:'RECEPTION',permissions:['patients.view','billing.view','billing.manage']}));const cashier=await client(username),state=ok(await cashier.state());expect(state.visits).toEqual([]);expect(state.attachments).toEqual([]);expect(JSON.stringify(state.billSources)).not.toContain('QA PRIVATE clinical work');denied(await cashier.action('visit.start',{patientId:p}));
 await open(page,'patients/'+p+'/profile',cashier);await expect(page.locator('.patient-care-history')).toHaveCount(0);await open(page,'billing/invoices/new',cashier);await page.getByLabel('Patient',{exact:true}).selectOption(p);await page.getByLabel('Treatment / medicine',{exact:true}).selectOption(svc);await page.locator('[data-section="rx"] > summary').click();await page.locator('.bill-saved-prescription summary').click();await page.getByLabel('Visit / prescription',{exact:true}).selectOption(v);await expect(page.locator('.bill-prescription')).toContainText('QA prescribed medicine');await expect(page.locator('.bill-prescription').getByRole('button',{name:'Record visit',exact:true})).toHaveCount(0);
});

test('direct visit creation enforces clinic isolation and reuses active queue order',async()=>{
 const other=await tenant('foreign'),p=await patient('QA scoped direct record');denied(await other.api.action('visit.start',{patientId:p}));
 const first=await patient('QA queued first'),second=await patient('QA queued second');
 ok(await clinic.api.action('queue.join',{patientId:first,arrivalType:'Walk-in'}));ok(await clinic.api.action('queue.join',{patientId:second,arrivalType:'Walk-in'}));denied(await clinic.api.action('visit.start',{patientId:second}));const visit=await start(first);ok(await complete(visit));const next=await start(second);ok(await complete(next));
});

test('billed-only patients show honest history gaps and existing invoices retain their snapshot',async({page})=>{
 const p=await patient('QA bill-only record'),svc=await service('QA financial item');const invoice=ok(await clinic.api.action('invoice.checkout',{patientId:p,lines:[{serviceId:svc,quantity:1,unitPrice:1500}]})).id;
 await open(page,'patients/'+p+'/profile');await page.getByText('Bills without visit notes (1)',{exact:true}).click();await expect(page.locator('.bill-only-care')).toContainText('QA financial item');await expect(page.locator('.patient-care-history')).toContainText('No care notes recorded yet');
 const v=await start(p);ok(await complete(v,{medications:[rx()]}));const state=ok(await clinic.api.state());expect(state.invoices.find(i=>i.invoiceId===invoice).prescriptionJson).toBeFalsy();
 await page.setViewportSize({width:390,height:844});await page.reload();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


test('a prescription completed during billing becomes selectable without losing entered amounts',async({page})=>{
 const p=await patient('QA fresh prescription'),v=await start(p),svc=await service('QA fresh Rx treatment');await manualBill(page,p,svc);const price=page.getByLabel('Unit price',{exact:true});await price.focus();
 ok(await complete(v,{medications:[rx()]}));const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/state');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await response;
 await expect(page.locator('[name="prescriptionVisitId"] option[value="'+v+'"]')).toHaveCount(1);await expect(price).toHaveValue('750');await expect(price).toBeFocused();await page.locator('[data-section="rx"] > summary').click();await page.locator('.bill-saved-prescription summary').click();await page.getByLabel('Visit / prescription',{exact:true}).selectOption(v);await expect(page.locator('.bill-prescription')).toContainText('QA prescribed medicine');
});


async function patientUpload(api,patientId,extra={},data=readFileSync(path.join(__dirname,'fixtures','clinical-valid.png')).toString('base64'),key=crypto.randomUUID()){
 return (await api.context.post('/attachment-upload',{data:{payload:{patientId,fileName:'QA-patient-file.png',dataBase64:data,category:'Report',...extra},requestKey:key},headers:{'X-CSRF-Token':api.csrf}})).json();
}

test('patient reports upload directly without creating a consultation, bill or token',async({page})=>{
 const p=await patient('QA direct file patient');await open(page,'patients/'+p+'/profile');await page.getByRole('tab',{name:'Reports & images',exact:true}).click();await page.getByRole('button',{name:'Add report / image',exact:true}).click();await page.getByLabel('File category',{exact:true}).selectOption('X-ray');await expect(page.getByLabel('Related care · optional',{exact:true})).toHaveValue('');await page.getByLabel('Area / site · optional',{exact:true}).fill('Chest');
 const bytes=readFileSync(path.join(__dirname,'fixtures','clinical-valid.png'));await page.locator('#patient-file').setInputFiles({name:'QA chest image.png',mimeType:'image/png',buffer:bytes});await page.getByRole('button',{name:'Upload file',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('#care-files')).toContainText('QA chest image.png');await expect(page.locator('#care-files')).toContainText('Patient file · no linked visit');
 let state=ok(await clinic.api.state()),f=state.attachments.find(x=>x.patientId===p);expect(f).toMatchObject({category:'X-ray',tooth:'Chest'});expect(f.visitId||null).toBeNull();expect(f.invoiceId||null).toBeNull();expect(state.visits.filter(v=>v.patientId===p)).toEqual([]);expect(state.invoices.filter(v=>v.patientId===p)).toEqual([]);expect(state.queue.filter(v=>v.patientId===p)).toEqual([]);expect(await (await clinic.api.context.get('/attachment?attachmentId='+f.attachmentId)).body()).toEqual(bytes);
 await page.getByRole('button',{name:'Add report / image',exact:true}).click();const pdf=Buffer.from('%PDF-1.4\nQA patient report\n%%EOF');await page.locator('#patient-file').setInputFiles({name:'QA previous report.pdf',mimeType:'application/pdf',buffer:pdf});await page.getByRole('button',{name:'Upload file',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('#care-files .report-history-card')).toHaveCount(2);await page.screenshot({path:'.local/patient-files-direct.png',fullPage:true,animations:'disabled'});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'.local/patient-files-mobile.png',fullPage:true,animations:'disabled'});
 state=ok(await clinic.api.state());f=state.attachments.find(x=>x.patientId===p&&x.fileName==='QA previous report.pdf');const response=await clinic.api.context.get('/attachment?attachmentId='+f.attachmentId);expect(response.headers()['content-type']).toContain('application/pdf');expect(await response.body()).toEqual(pdf);
});

test('later files link to completed visits or billed care without changing the original record',async({page})=>{
 const p=await patient('QA later linked files'),other=await patient('QA other file patient'),v=await start(p);ok(await complete(v,{treatments:[{rowId:crypto.randomUUID(),name:'QA completed care',quantity:1,unit:'visit',workDone:'QA original clinical note',billable:false}]}));const before=ok(await clinic.api.state()).visits.find(x=>x.visitId===v);
 const invoice=ok(await clinic.api.action('invoice.checkout',{patientId:p,lines:[{description:'QA billed treatment',quantity:1,unitPrice:100,workDone:'QA original billing note'}]})).id;
 const key=crypto.randomUUID(),data=readFileSync(path.join(__dirname,'fixtures','clinical-valid.png')).toString('base64');const first=ok(await patientUpload(clinic.api,p,{visitId:v},data,key)).id;expect((await patientUpload(clinic.api,p,{visitId:v},data,key)).replayed).toBe(true);denied(await upload(v));
 await open(page,'patients/'+p+'/profile');await page.getByRole('tab',{name:'Reports & images',exact:true}).click();await page.getByRole('button',{name:'Add report / image',exact:true}).click();await page.getByLabel('Related care · optional',{exact:true}).selectOption('bill:'+invoice);await page.getByLabel('File category',{exact:true}).selectOption('Image');await page.locator('#patient-file').setInputFiles({name:'QA linked billed image.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});await page.getByRole('button',{name:'Upload file',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('#care-files')).toContainText('Related care: QA billed treatment');
 const state=ok(await clinic.api.state());expect(state.attachments.filter(x=>x.attachmentId===first)).toHaveLength(1);expect(state.attachments.find(x=>x.fileName==='QA linked billed image.png')).toMatchObject({invoiceId:invoice,patientId:p});expect(state.visits.find(x=>x.visitId===v)).toEqual(before);expect(state.visits.filter(x=>x.patientId===p)).toHaveLength(1);
 denied(await patientUpload(clinic.api,other,{visitId:v}));denied(await patientUpload(clinic.api,other,{invoiceId:invoice}));denied(await patientUpload(clinic.api,p,{visitId:v,invoiceId:invoice}));
});

test('patient uploads enforce access, validate files and retain archived original bytes',async({page})=>{
 const p=await patient('QA file permissions'),foreign=await tenant('ff');denied(await patientUpload(foreign.api,p));
 const readonlyName=prefix+'-file-reader';ok(await clinic.api.action('staff.create',{username:readonlyName,password,displayName:'QA file reader',role:'RECEPTION',permissions:['patients.view','clinical.view']}));const reader=await client(readonlyName);denied(await patientUpload(reader,p));await open(page,'patients/'+p+'/profile',reader);await page.getByRole('tab',{name:'Reports & images',exact:true}).click();await expect(page.getByRole('button',{name:'Add report / image',exact:true})).toHaveCount(0);
 for(const data of ['%%%','',Buffer.from('<svg onload="bad()"></svg>').toString('base64')])denied(await patientUpload(clinic.api,p,{},data));expect(ok(await clinic.api.state()).attachments.filter(f=>f.patientId===p)).toEqual([]);
 const username=prefix+'-file-doctor';ok(await clinic.api.action('staff.create',{username,password,displayName:'QA file doctor',role:'DOCTOR'}));const doctor=await client(username),id=ok(await patientUpload(doctor,p)).id;
 const ownerFile=ok(await patientUpload(clinic.api,p,{fileName:'QA owner document.png'})).id;denied(await doctor.action('attachment.archive',{attachmentId:ownerFile,reason:'Not my file'}));expect((await foreign.api.context.get('/attachment?attachmentId='+id)).status()).toBe(404);ok(await doctor.action('attachment.archive',{attachmentId:id,reason:'QA wrong file'}));expect((await clinic.api.context.get('/attachment?attachmentId='+id)).status()).toBe(404);expect(Number(sql(`SELECT length(data_base64) FROM clinical_attachment_data WHERE attachment_id=${q(id)} AND organization_party_id=${q(clinic.org)}`))).toBeGreaterThan(0);
});
