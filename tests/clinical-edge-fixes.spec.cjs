const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `edgefix-${Date.now()}`;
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




const {readFileSync}=require('node:fs');
const path=require('node:path');
const image=name=>readFileSync(path.join(__dirname,'fixtures',name));
let clinic;
test.setTimeout(180000);
test.beforeAll(async()=>{clinic=await tenant('primary');ok(await clinic.api.action('clinic.save',{name:'QA edge fix clinic',pharmacyEnabled:'Y'}));});
async function patient(name){return ok(await clinic.api.action('patient.save',{name,phone:'0000000000',birthDate:'1990-01-01',sex:'Unknown'})).id;}
async function clearCalled(){const s=ok(await clinic.api.state());for(const e of s.queue.filter(e=>e.status==='Called'))ok(await clinic.api.action('queue.finish',{queueEntryId:e.queueEntryId}));}
async function visit(p){await clearCalled();const s=ok(await clinic.api.state()),queueEntryId=ok(await clinic.api.action('queue.join',{patientId:p,arrivalType:'Walk-in'})).id;ok(await clinic.api.action('queue.callNext',{queueDate:s.queueDate}));return {visitId:ok(await clinic.api.action('visit.start',{queueEntryId})).id,queueEntryId};}
async function finish(v,extra={}){const row=ok(await clinic.api.state()).visits.find(x=>x.visitId===v.visitId);return clinic.api.action('visit.save',{visitId:v.visitId,revision:row.revision,complaints:'QA complaint',diagnosis:'QA recorded diagnosis',complete:true,prepareBill:false,...extra});}
async function appointment(p,time='11:00:00'){
 const s=ok(await clinic.api.state()),id=crypto.randomUUID(),day=s.queueDate;
 sql(`INSERT INTO appointment (appointment_id,organization_party_id,patient_id,doctor_user_id,starts_at,ends_at,status,created_at) VALUES (${q(id)},${q(clinic.org)},${q(p)},${q(s.user.userId)},${q(day+' '+time)},(${q(day+' '+time)}::timestamp+interval '15 minutes'),'Booked',CURRENT_TIMESTAMP)`);
 return id;
}
async function rxVisit(name,quantities=[6]){
 const p=await patient(name),v=await visit(p),med=ok(await clinic.api.action('medicine.save',{name:name+' medicine',unit:'tablet',unitPrice:10,openingStock:20,batchNumber:'QA-EDGE',expiryDate:'2099-12-31'})).id;
 const medications=quantities.map(quantity=>({rowId:crypto.randomUUID(),serviceId:med,quantity,dose:'QA clinician dose',frequency:'QA clinician timing',duration:'QA clinician duration'}));
 ok(await finish(v,{medications,prepareBill:true}));return {p,v,med,medications};
}
const line=(med,quantity,extra={})=>({serviceId:med,quantity,unitPrice:10,...extra});
async function upload(v,buffer,api=clinic.api,key=crypto.randomUUID()){
 return (await api.context.post('/attachment-upload',{data:{payload:{visitId:v.visitId,fileName:'QA-clinical-image',dataBase64:buffer.toString('base64'),category:'X-ray'},requestKey:key},headers:{'X-CSRF-Token':api.csrf},timeout:60000})).json();
}
async function open(page,route){await page.context().addCookies((await clinic.api.context.storageState()).cookies);await page.goto(baseURL+'/#/'+route);}

test('appointment Start visit links and completes the existing waiting check-in token @bug',async({page})=>{
 await clearCalled();const p=await patient('QA appointment edge'),appt=await appointment(p);
 ok(await clinic.api.action('appointment.status',{appointmentId:appt,status:'Checked in'}));
 const token=ok(await clinic.api.state()).queue.find(e=>e.appointmentId===appt);
 await open(page,'appointments');await page.getByRole('button',{name:'Start visit',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();
 let s=ok(await clinic.api.state()),v=s.visits.find(v=>v.appointmentId===appt);
 expect.soft(v.queueEntryId).toBe(token.queueEntryId);expect.soft(s.queue.find(e=>e.queueEntryId===token.queueEntryId).status).toBe('Called');
 await page.getByLabel('Patient note',{exact:true}).fill('QA waiting complaint and diagnosis');await page.getByLabel('Vitals',{exact:true}).fill('QA recorded vitals');await page.getByLabel('Prepare bill for reception when finished').uncheck();await page.getByRole('button',{name:'Complete visit',exact:true}).click();await expect(page.getByText('QA waiting complaint and diagnosis',{exact:true})).toBeVisible();await expect(page.getByText('QA recorded vitals',{exact:true})).toBeVisible();
 s=ok(await clinic.api.state());expect(s.appointments.find(a=>a.appointmentId===appt).status).toBe('Completed');expect(s.queue.find(e=>e.queueEntryId===token.queueEntryId).status).toBe('Completed');
});

test('manual and split medicine rows cannot exceed the visit prescription @bug',async({page})=>{
 const {p,v,med,medications}=await rxVisit('QA manual supply edge');
 for(const lines of [[line(med,7)],[line(med,4),line(med,3)],[line(med,4,{sourceRowId:medications[0].rowId}),line(med,3)]]){
  const out=await clinic.api.action('invoice.create',{patientId:p,visitId:v.visitId,lines});expect.soft(out.ok).toBe(false);
  if(out.ok)ok(await clinic.api.action('invoice.cancel',{invoiceId:out.id,reason:'QA red probe cleanup'}));
 }
 await open(page,'billing/invoices');await page.locator('.sop-ready').filter({hasText:'QA manual supply edge'}).getByRole('button',{name:'Create bill',exact:true}).click();await page.getByLabel('Treatment / medicine',{exact:true}).selectOption(med);await page.getByLabel('Quantity',{exact:true}).fill('7');await page.getByRole('button',{name:'Save bill',exact:true}).click();
 await expect(page.locator('#bill-error')).toContainText('prescribed');
 expect(Number(ok(await clinic.api.state()).medicines.find(m=>m.serviceId===med).onHand)).toBe(20);
 await page.getByLabel('Quantity',{exact:true}).fill('6');await page.getByRole('button',{name:'Save bill',exact:true}).click();await expect(page.locator('.bill-preview')).toBeVisible();
 expect(Number(ok(await clinic.api.state()).medicines.find(m=>m.serviceId===med).onHand)).toBe(14);
});

test('X-ray uploads reject header-only and truncated images without leaving attachment records @bug',async({page})=>{
 const p=await patient('QA image edge'),v=await visit(p),valid=image('clinical-valid.png');
 const good=ok(await upload(v,valid)),before=ok(await clinic.api.state()).attachments.filter(a=>a.visitId===v.visitId).length;
 const invalid=await upload(v,valid.subarray(0,33));expect.soft(invalid.ok).toBe(false);
 const jpeg=image('clinical-valid.jpg');expect.soft((await upload(v,jpeg.subarray(0,jpeg.length-20))).ok).toBe(false);
 expect(ok(await clinic.api.state()).attachments.filter(a=>a.visitId===v.visitId)).toHaveLength(before);
 await open(page,'patients/'+p+'/history');
 const width=await page.evaluate(id=>new Promise(resolve=>{const im=new Image();im.onload=()=>resolve(im.naturalWidth);im.onerror=()=>resolve(0);im.src='/attachment?attachmentId='+id;}),good.id);expect(width).toBe(2);
});

test('appointment starts keep FIFO order and allow only one called patient',async()=>{
 await clearCalled();const p1=await patient('QA FIFO first'),p2=await patient('QA FIFO second'),a1=await appointment(p1,'12:00:00'),a2=await appointment(p2,'12:15:00');
 for(const id of [a1,a2])ok(await clinic.api.action('appointment.status',{appointmentId:id,status:'Checked in'}));
 denied(await clinic.api.action('visit.start',{appointmentId:a2}));
 const starts=await Promise.all([clinic.api.action('visit.start',{appointmentId:a1}),clinic.api.action('visit.start',{appointmentId:a2})]);expect(starts.filter(x=>x.ok)).toHaveLength(1);expect(starts[0].ok).toBe(true);
 let s=ok(await clinic.api.state());expect(s.queue.filter(e=>e.status==='Called')).toHaveLength(1);expect(s.queue.find(e=>e.patientId===p2).status).toBe('Waiting');
 ok(await finish({visitId:starts[0].id}));const second=ok(await clinic.api.action('visit.start',{appointmentId:a2}));ok(await finish({visitId:second.id}));
 s=ok(await clinic.api.state());expect(s.queue.find(e=>e.patientId===p2).status).toBe('Completed');
});

test('finishing a legacy unlinked appointment visit closes its original token',async()=>{
 await clearCalled();const p=await patient('QA legacy token edge'),appt=await appointment(p),s=ok(await clinic.api.state()),id=crypto.randomUUID();ok(await clinic.api.action('appointment.status',{appointmentId:appt,status:'Checked in'}));
 sql(`INSERT INTO visit(visit_id,organization_party_id,patient_id,appointment_id,doctor_user_id,status,revision,started_at,complaints) VALUES (${q(id)},${q(clinic.org)},${q(p)},${q(appt)},${q(s.user.userId)},'In progress',1,CURRENT_TIMESTAMP,'QA original notes')`);
 sql(`UPDATE appointment SET status='In consultation' WHERE organization_party_id=${q(clinic.org)} AND appointment_id=${q(appt)}`);
 ok(await finish({visitId:id}));const after=ok(await clinic.api.state());expect(after.queue.find(e=>e.appointmentId===appt).status).toBe('Completed');expect(after.visits.find(v=>v.visitId===id).queueEntryId).toBeTruthy();
});

test('prescription limits include saved charges, repeated prescriptions and legacy drafts at issue',async()=>{
 const {p,v,med}=await rxVisit('QA aggregate edge',[2,4]);
 const charge=ok(await clinic.api.action('charge.create',{patientId:p,lines:[line(med,4)]})).id;
 // charge.create returns the first generated charge, and charges are authoritative snapshots.
 denied(await clinic.api.action('invoice.create',{patientId:p,visitId:v.visitId,chargeIds:[charge],lines:[line(med,3)]}));
 const draft=ok(await clinic.api.action('invoice.create',{patientId:p,visitId:v.visitId,lines:[line(med,2),line(med,4)]})).id;
 denied(await clinic.api.action('invoice.update',{invoiceId:draft,draftVersion:1,patientId:p,lines:[line(med,3),line(med,4)]}));
 // Simulate an excessive draft saved by the previous version; issuing must still reject it atomically.
 const item=ok(await clinic.api.state()).lines.find(l=>l.invoiceId===draft);
 sql(`UPDATE invoice_line SET quantity=7,amount=70 WHERE organization_party_id=${q(clinic.org)} AND invoice_line_id=${q(item.invoiceLineId)}; UPDATE invoice SET total=110 WHERE organization_party_id=${q(clinic.org)} AND invoice_id=${q(draft)}`);
 const before=sql(`SELECT next_invoice FROM clinic WHERE organization_party_id=${q(clinic.org)}`);
 denied(await clinic.api.action('invoice.issue',{invoiceId:draft,draftVersion:1}));
 expect(sql(`SELECT next_invoice FROM clinic WHERE organization_party_id=${q(clinic.org)}`)).toBe(before);
 const state=ok(await clinic.api.state());expect(state.invoices.find(i=>i.invoiceId===draft).status).toBe('Draft');expect(Number(state.medicines.find(m=>m.serviceId===med).onHand)).toBe(20);
});

test('unlinked standalone medicine sales and cancellation stock restoration remain available',async()=>{
 const {p,v,med}=await rxVisit('QA standalone edge');
 const invoice=ok(await clinic.api.action('invoice.checkout',{patientId:p,lines:[line(med,7)]})).id;
 expect(Number(ok(await clinic.api.state()).medicines.find(m=>m.serviceId===med).onHand)).toBe(13);
 ok(await clinic.api.action('invoice.cancel',{invoiceId:invoice,reason:'QA standalone return'}));expect(Number(ok(await clinic.api.state()).medicines.find(m=>m.serviceId===med).onHand)).toBe(20);
 const linked=ok(await clinic.api.action('invoice.checkout',{patientId:p,visitId:v.visitId,lines:[line(med,3),line(med,3)]})).id;
 ok(await clinic.api.action('invoice.cancel',{invoiceId:linked,reason:'QA linked return'}));expect(Number(ok(await clinic.api.state()).medicines.find(m=>m.serviceId===med).onHand)).toBe(20);
});

test('valid PNG/JPEG uploads preserve original bytes including images validated with subsampling',async()=>{
 const p=await patient('QA valid file edge'),v=await visit(p);
 for(const name of ['clinical-valid.png','clinical-valid.jpg','clinical-large.png']){
  const data=image(name),key=crypto.randomUUID(),out=ok(await upload(v,data,clinic.api,key));expect((await upload(v,data,clinic.api,key)).replayed).toBe(true);
  const response=await clinic.api.context.get('/attachment?attachmentId='+out.id);expect(response.status()).toBe(200);expect(await response.body()).toEqual(data);
 }
 expect(ok(await clinic.api.state()).attachments.filter(a=>a.visitId===v.visitId)).toHaveLength(3);
 const tooWide=Buffer.from(image('clinical-valid.png'));tooWide.writeUInt32BE(30000,16);denied(await upload(v,tooWide));
});
