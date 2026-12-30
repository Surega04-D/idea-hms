const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `qrec-${Date.now()}`;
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
test.beforeAll(async()=>{clinic=await tenant('a');});
const state=async()=>(await clinic.api.state());
const patient=async(name,phone='0000000000')=>ok(await clinic.api.action('patient.save',{name,phone,birthDate:'1990-01-01',sex:'Unknown'})).id;
const entry=async(id)=>(await state()).queue.find(e=>e.queueEntryId===id);
async function open(page,route,api=clinic.api){await page.context().addCookies((await api.context.storageState()).cookies);await page.goto(`${baseURL}/#/${route}`);}
async function clearActive(){const s=await state();for(const e of s.queue.filter(e=>['Waiting','Called'].includes(e.status)))ok(await clinic.api.action(e.status==='Waiting'?'queue.cancel':'queue.skip',{queueEntryId:e.queueEntryId}));}
test.beforeEach(clearActive);

test('waiting patients can be marked done or not appeared without interrupting the current patient', async ({ page }) => {
 const expectPage = expect.configure({ timeout: 45000 });
 const addToken = async (name, phone) => ok(await clinic.api.action('queue.join', { patientId: await patient(name, phone) })).id;
 const current = await addToken('QA current patient for waiting actions', '0000000001');
 const done = await addToken('QA completed directly from waiting', '0000000002');
 const absent = await addToken('QA did not appear while waiting', '0000000003');
 const initial = await state();
 expect(ok(await clinic.api.action('queue.callNext', { queueDate: initial.queueDate })).id).toBe(current);

 await open(page, 'queue');
 const draft = page.getByLabel('Completion note · optional', { exact: true });
 await draft.fill('QA note for current patient only');
 const waitingRow = id => page.locator(`#queue-waiting [data-queue-id="${id}"]`);
 await waitingRow(done).getByRole('button', { name: 'Done', exact: true }).click();
 await expectPage(waitingRow(done)).toHaveCount(0);
 await expectPage(page.locator('#queue-completed')).toContainText('QA completed directly from waiting');
 await expectPage(draft).toHaveValue('QA note for current patient only');

 await waitingRow(absent).getByRole('button', { name: 'Not appeared', exact: true }).click();
 await expectPage(waitingRow(absent).locator('.pill')).toHaveText('Not appeared');
 await expectPage(waitingRow(absent).getByRole('button', { name: 'Return to queue', exact: true })).toBeVisible();
 await expectPage(waitingRow(absent).getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);
 await expectPage(page.locator('#queue-current')).toContainText('QA current patient for waiting actions');
 await expectPage(page.locator('#queue-completed')).not.toContainText('QA did not appear while waiting');
 const finished = await entry(done);
 const skipped = await entry(absent);
 expect(finished.status).toBe('Completed');
 expect(skipped.status).toBe('Skipped');
 expect(finished.finishedAt).toBeTruthy();
 expect(skipped.finishedAt).toBeTruthy();
 expect(finished.calledAt ?? null).toBeNull();
 expect(skipped.calledAt ?? null).toBeNull();
 expect(finished.completionNote || '').toBe('');
 expect((await state()).visits).toHaveLength(initial.visits.length);

 await expectPage(page.getByRole('navigation', { name: 'Queue sections' }).getByRole('link')).toHaveText(['Queue', 'Records']);
 await expectPage(page.locator('#queue-not-appeared')).toHaveCount(0);
 await page.reload();
 await expectPage(waitingRow(absent).locator('.pill')).toHaveText('Not appeared');
 await page.getByRole('link', { name: 'All queue records', exact: true }).click();
 await expectPage(page.getByRole('heading', { name: 'Queue records', exact: true })).toBeVisible();
 await page.getByLabel('Queue status', { exact: true }).selectOption({ label: 'Not appeared' });
 await expectPage(page.locator(`[data-record-id="${absent}"]`)).toContainText('Not appeared');
 await expectPage(page.locator(`[data-record-id="${done}"]`)).toHaveCount(0);
});

test('a late patient returns with the same token and cancelled tokens stay in records', async ({ page }) => {
 const addToken = async (name, phone) => ok(await clinic.api.action('queue.join', {
   patientId: await patient(name, phone), reason: 'QA late arrival follow-up',
 })).id;
 const late = await addToken('QA late arrival', '0000000301');
 const current = await addToken('QA already called', '0000000302');
 const waiting = await addToken('QA already waiting', '00000 00303');
 const date = (await state()).queueDate;
 expect(ok(await clinic.api.action('queue.callNext', { queueDate: date })).id).toBe(late);
 const original = await entry(late);
 await open(page, 'queue');
 const nowCalling = page.locator('#queue-current');
 const absentRow = page.locator(`#queue-waiting [data-queue-id="${late}"][data-queue-status="Skipped"]`);
 const waitingRows = page.locator('#queue-waiting [data-queue-status="Waiting"]');
 const search = page.getByRole('searchbox', { name: 'Search queue' });
 const status = page.getByLabel('Queue status', { exact: true });
 await search.fill('0000000303');
 await expect(waitingRows).toHaveCount(1);
 await expect(waitingRows.first()).toContainText('QA already waiting');
 await search.fill('(00000) 00303');
 await expect(waitingRows).toHaveCount(1);
 await expect(waitingRows.first()).toContainText('QA already waiting');
 await search.fill('no matching patient 0303');
 await expect(page.locator('#queue-waiting')).toContainText('No patients match this queue view.');
 await expect(nowCalling).toContainText('QA late arrival');
 await search.clear();
 await nowCalling.getByRole('button', { name: 'Not appeared', exact: true }).click();
 await expect(absentRow).toContainText('QA late arrival');
 await nowCalling.getByRole('button', { name: 'Call next', exact: true }).click();
 await expect(nowCalling).toContainText('QA already called');
 await status.selectOption({ label: 'Not appeared' });
 await expect(waitingRows).toHaveCount(0);
 await search.fill(String(original.tokenNumber).padStart(3, '0'));
 await expect(absentRow).toBeVisible();
 await absentRow.getByRole('button', { name: 'Return to queue', exact: true }).click();
 await expect(absentRow).toHaveCount(0);
 await status.selectOption('All');
 await search.clear();
 await expect(waitingRows).toHaveCount(2);
 expect(await waitingRows.evaluateAll(rows => rows.map(row => row.dataset.queueId))).toEqual([waiting, late]);
 await expect(nowCalling).toContainText('QA already called');
 const returned = await entry(late);
 expect(returned).toMatchObject({ status: 'Waiting', tokenNumber: original.tokenNumber, reason: original.reason });
 expect(returned.calledAt ?? null).toBeNull();
 expect(returned.finishedAt ?? null).toBeNull();
 expect(new Date(returned.arrivedAt).getTime()).toBeGreaterThan(new Date(original.arrivedAt).getTime());
 denied(await clinic.api.action('queue.return', { queueEntryId: late }));

 const cancel = async scope => {
   await scope.getByRole('button', { name: 'Cancel', exact: true }).click();
   await page.getByRole('dialog').getByRole('button', { name: 'Cancel token', exact: true }).click();
   await expect(page.getByRole('dialog')).toHaveCount(0);
 };
 await cancel(page.locator(`#queue-waiting [data-queue-id="${late}"]`));
 await cancel(nowCalling);
 await expect(nowCalling.getByRole('button', { name: 'Call next' })).toBeEnabled();
 expect((await entry(waiting)).status).toBe('Waiting');
 await page.getByRole('link', { name: 'Records', exact: true }).click();
 await expect(page.getByRole('heading', { name: 'Queue records', exact: true })).toBeVisible();
 await page.getByLabel('Queue status', { exact: true }).selectOption('Cancelled');
 await search.fill('late arrival');
 await expect(page.locator('[data-record-id]')).toHaveCount(1);
 await expect(page.locator('[data-record-id]')).toContainText('QA late arrival');
 await search.clear();
 for (const id of [late, current]) {
   await expect(page.locator(`[data-record-id="${id}"]`)).toContainText('Cancelled');
   expect((await entry(id)).finishedAt).toBeTruthy();
 }
 denied(await clinic.api.action('queue.return', { queueEntryId: late }));
});

test('reception records a patient reason once, completes the token with a note and sees all recorded times',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page,'queue');
 await page.getByRole('button',{name:'Add patient',exact:true}).click();
 await page.getByLabel('Reason for visit · optional',{exact:true}).fill('QA follow-up review');
 await page.getByRole('button',{name:'Register new patient',exact:true}).click();
 await expect(page.getByLabel('Reason for visit · optional',{exact:true})).toHaveValue('QA follow-up review');
 await page.getByLabel('Full name',{exact:true}).fill('QA queue reason patient');await page.getByLabel('Age (years)',{exact:true}).fill('36');await page.getByLabel('Sex',{exact:true}).selectOption('Unknown');await page.getByLabel('Phone number',{exact:true}).fill('0000000000');
 await page.getByRole('button',{name:'Give token',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
 const s=await state(),p=s.patients.find(p=>p.name==='QA queue reason patient'),e=s.queue.find(e=>e.patientId===p.patientId);
 expect(e.reason).toBe('QA follow-up review');expect(p.reason).toBeUndefined();await expect(page.locator('#queue-waiting')).toContainText('QA follow-up review');
 sql(`UPDATE queue_entry SET arrived_at=current_timestamp-interval '10 minutes' WHERE organization_party_id=${q(clinic.org)} AND queue_entry_id=${q(e.queueEntryId)}`);
 await page.getByRole('button',{name:'Call next',exact:true}).click();await expect(page.locator('#queue-current')).toContainText('QA follow-up review');
 sql(`UPDATE queue_entry SET called_at=current_timestamp-interval '5 minutes' WHERE organization_party_id=${q(clinic.org)} AND queue_entry_id=${q(e.queueEntryId)}`);
 await page.reload();await expect(page.locator('#queue-current [data-queue-wait]').first()).toHaveText(/^5m \d{2}s$/);
 await page.getByLabel('Completion note · optional',{exact:true}).fill('QA review completed; next appointment requested');
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.setViewportSize({width:1280,height:900});
 await page.screenshot({path:'.local/queue-reason-called.png',fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Done',exact:true}).click();await expect(page.locator('#queue-completed')).toContainText('QA queue reason patient');
 const finished=await entry(e.queueEntryId);expect(finished.status).toBe('Completed');expect(finished.completionNote).toBe('QA review completed; next appointment requested');expect(finished.finishedAt).toBeTruthy();
 await page.getByRole('link',{name:'Records',exact:true}).click();await page.getByLabel('Queue status',{exact:true}).selectOption('Completed');
 const row=page.locator(`[data-record-id="${e.queueEntryId}"]`);await row.locator('summary').click();await expect(row).toContainText('QA follow-up review');await expect(row).toContainText('QA review completed');await expect(row).toContainText(/10m \d{2}s/);await expect(row).toContainText(/5m \d{2}s/);
 expect(await page.locator('.queue-records-table').evaluate(t=>t.parentElement.scrollWidth<=t.parentElement.clientWidth)).toBe(true);
 await page.screenshot({path:'.local/queue-reason-records.png',fullPage:true,animations:'disabled'});expect((await state()).visits).toHaveLength(0);expect(errors).toEqual([]);
});

test('existing patients can join with a reason, correct it without another token, and keep reasons separate between visits',async({page})=>{
 const p=await patient('QA existing reason patient'),id=ok(await clinic.api.action('queue.join',{patientId:p,reason:'QA original reason'})).id;
 await open(page,'queue');const row=page.locator(`[data-queue-id="${id}"]`);await row.getByRole('button',{name:'Edit reason',exact:true}).click();await page.getByLabel('Reason for visit · optional',{exact:true}).fill('QA corrected reason');await page.getByRole('button',{name:'Save reason',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(row).toContainText('QA corrected reason');
 expect(ok(await clinic.api.action('queue.join',{patientId:p})).id).toBe(id);expect((await entry(id)).reason).toBe('QA corrected reason');
 const today=(await state()).queueDate;ok(await clinic.api.action('queue.callNext',{queueDate:today}));const key=crypto.randomUUID();ok(await clinic.api.action('queue.finish',{queueEntryId:id,completionNote:'QA consultation completed'},key));expect((await clinic.api.action('queue.finish',{queueEntryId:id,completionNote:'QA consultation completed'},key)).replayed).toBe(true);
 const next=ok(await clinic.api.action('queue.join',{patientId:p,reason:'QA second visit reason'})).id;expect(next).not.toBe(id);expect((await entry(next)).reason).toBe('QA second visit reason');expect((await entry(id)).reason).toBe('QA corrected reason');expect((await entry(next)).completionNote??null).toBeNull();
 denied(await clinic.api.action('queue.reason',{queueEntryId:id,reason:'QA edit completed record'}));
});

test('appointment check-in copies the reason, preserves its snapshot and supports an explicit arrival reason',async({page})=>{
 const p=await patient('QA appointment reason patient'),s=await state(),date=s.queueDate,appt=crypto.randomUUID();
 sql(`INSERT INTO appointment (appointment_id,organization_party_id,patient_id,doctor_user_id,starts_at,ends_at,status,reason,created_at) VALUES (${q(appt)},${q(clinic.org)},${q(p)},${q(s.user.userId)},${q(date+' 09:00:00')},${q(date+' 09:15:00')},'Booked','QA booked review',${q(date+' 08:00:00')})`);
 await open(page,'queue');await page.getByRole('button',{name:'Add patient',exact:true}).click();await page.getByLabel('Patient',{exact:true}).selectOption(p);await expect(page.getByLabel('Reason for visit · optional',{exact:true})).toHaveValue('QA booked review');
 await page.getByLabel('Reason for visit · optional',{exact:true}).fill('QA patient updated concern');await page.getByRole('button',{name:'Give token',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
 let e=(await state()).queue.find(e=>e.appointmentId===appt);expect(e.reason).toBe('QA patient updated concern');expect(e.arrivalType).toBe('Appointment');
 ok(await clinic.api.action('queue.skip',{queueEntryId:e.queueEntryId}));
 ok(await clinic.api.action('queue.return',{queueEntryId:e.queueEntryId}));
 expect(await entry(e.queueEntryId)).toMatchObject({appointmentId:appt,status:'Waiting',tokenNumber:e.tokenNumber,reason:e.reason});
 expect((await state()).appointments.find(a=>a.appointmentId===appt).status).toBe('Checked in');
 ok(await clinic.api.action('queue.skip',{queueEntryId:e.queueEntryId}));
 denied(await clinic.api.action('queue.cancel',{queueEntryId:e.queueEntryId,expectedStatus:'Waiting'}));
 expect((await entry(e.queueEntryId)).status).toBe('Skipped');
 ok(await clinic.api.action('queue.cancel',{queueEntryId:e.queueEntryId,expectedStatus:'Skipped'}));
 expect((await state()).appointments.find(a=>a.appointmentId===appt).status).toBe('Checked in');
 ok(await clinic.api.action('queue.join',{patientId:p,arrivalType:'Appointment',appointmentId:appt}));e=(await state()).queue.find(e=>e.appointmentId===appt&&e.status==='Waiting');expect(e.reason).toBe('QA booked review');
 sql(`UPDATE appointment SET reason='QA booking changed later' WHERE organization_party_id=${q(clinic.org)} AND appointment_id=${q(appt)}`);expect((await entry(e.queueEntryId)).reason).toBe('QA booked review');
 const autoPatient=await patient('QA automatic reason check-in'),auto=crypto.randomUUID();
 sql(`INSERT INTO appointment (appointment_id,organization_party_id,patient_id,doctor_user_id,starts_at,ends_at,status,reason,created_at) VALUES (${q(auto)},${q(clinic.org)},${q(autoPatient)},${q(s.user.userId)},${q(date+' 10:00:00')},${q(date+' 10:15:00')},'Booked','QA automatic booking reason',${q(date+' 08:00:00')})`);
 ok(await clinic.api.action('appointment.status',{appointmentId:auto,status:'Checked in'}));expect((await state()).queue.find(e=>e.appointmentId===auto).reason).toBe('QA automatic booking reason');
});

test('queue reasons and completion notes validate atomically and enforce clinic and staff permissions',async()=>{
 const p=await patient('QA validation reason patient'),before=await state();
 for(const reason of ['x'.repeat(1001),{text:'bad'},42])denied(await clinic.api.action('queue.join',{patientId:p,reason}));expect((await state()).queue.length).toBe(before.queue.length);
 denied(await clinic.api.action('queue.register',{name:'QA rejected reason registration',phone:'0000000000',birthDate:'1990-01-01',sex:'Unknown',reason:'x'.repeat(1001)}));expect((await state()).patients.length).toBe(before.patients.length);
 const id=ok(await clinic.api.action('queue.join',{patientId:p,reason:'  QA validated reason  '})).id;expect((await entry(id)).reason).toBe('QA validated reason');
 const foreign=await tenant('b');denied(await foreign.api.action('queue.reason',{queueEntryId:id,reason:'QA foreign'}));expect((await foreign.api.state()).queueRecords.some(e=>e.queueEntryId===id)).toBe(false);
 const username=prefix+'-reader';ok(await clinic.api.action('staff.create',{username,password,displayName:'QA queue reader',role:'RECEPTION',permissions:['appointments.view']}));const reader=await client(username);denied(await reader.action('queue.reason',{queueEntryId:id,reason:'QA forbidden'}));expect((await reader.state()).queue.find(e=>e.queueEntryId===id).reason).toBe('QA validated reason');
 ok(await clinic.api.action('queue.skip',{queueEntryId:id}));
 for(const actor of [foreign.api,reader])for(const action of ['queue.return','queue.cancel'])denied(await actor.action(action,{queueEntryId:id,expectedStatus:'Skipped'}));
 expect((await entry(id)).status).toBe('Skipped');
 const returnKey=crypto.randomUUID();ok(await clinic.api.action('queue.return',{queueEntryId:id},returnKey));
 expect((await clinic.api.action('queue.return',{queueEntryId:id},returnKey)).replayed).toBe(true);
 expect((await state()).queue.filter(e=>e.patientId===p&&e.status==='Waiting')).toHaveLength(1);
 ok(await clinic.api.action('queue.callNext',{queueDate:(await state()).queueDate}));for(const completionNote of ['x'.repeat(1001),{}])denied(await clinic.api.action('queue.finish',{queueEntryId:id,completionNote}));expect((await entry(id)).status).toBe('Called');expect((await entry(id)).finishedAt??null).toBeNull();ok(await clinic.api.action('queue.finish',{queueEntryId:id}));expect((await entry(id)).completionNote||'').toBe('');
});

test('records filter completed or absent patients and show the correct saved date without mixing live data',async({page})=>{
 const p=await patient('QA earlier date reason'),id=ok(await clinic.api.action('queue.join',{patientId:p,reason:'QA earlier reason'})).id;
 sql(`UPDATE queue_entry SET queue_date=queue_date-1,arrived_at=(current_date-1)+time '09:00',called_at=(current_date-1)+time '09:05',finished_at=(current_date-1)+time '09:15',completion_note='QA earlier completed work',status='Completed' WHERE organization_party_id=${q(clinic.org)} AND queue_entry_id=${q(id)}`);
 const previous=sql(`SELECT queue_date FROM queue_entry WHERE organization_party_id=${q(clinic.org)} AND queue_entry_id=${q(id)}`);
 await page.clock.install();await open(page,'queue/records');await page.getByLabel('Records date',{exact:true}).fill(previous);await expect(page.locator(`[data-record-id="${id}"]`)).toContainText('QA earlier completed work');
 const row=page.locator(`[data-record-id="${id}"]`);await row.locator('summary').click();await expect(row).toContainText('5m 00s');await expect(row).toContainText('10m 00s');await expect(row).toContainText('15m 00s');await page.clock.fastForward(11000);await expect(row.locator('details')).toHaveAttribute('open','');
 await page.getByLabel('Queue status',{exact:true}).selectOption('Skipped');await expect(page.locator('[data-record-id]')).toHaveCount(0);await expect(page.getByText('No records match these filters.',{exact:true})).toBeVisible();await page.getByLabel('Queue status',{exact:true}).selectOption('Completed');await expect(row).toBeVisible();
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.getByLabel('Records date',{exact:true})).toHaveValue(previous);
});

test('the completion note survives live refresh and is cleared for the next patient',async({page})=>{
 const p=await patient('QA live note patient'),id=ok(await clinic.api.action('queue.join',{patientId:p,reason:'QA live reason'})).id,s=await state();ok(await clinic.api.action('queue.callNext',{queueDate:s.queueDate}));
 await page.clock.install();await open(page,'queue');await page.getByLabel('Completion note · optional',{exact:true}).fill('QA draft completion note');
 await page.clock.fastForward(11000);await expect(page.getByLabel('Completion note · optional',{exact:true})).toBeFocused();await expect(page.getByLabel('Completion note · optional',{exact:true})).toHaveValue('QA draft completion note');
 await page.getByRole('heading',{name:'Queue',exact:true}).click();const refresh=page.waitForResponse(r=>new URL(r.url()).pathname==='/state');await page.clock.fastForward(11000);await refresh;await expect(page.getByLabel('Completion note · optional',{exact:true})).toHaveValue('QA draft completion note');
 await page.getByRole('button',{name:'Done',exact:true}).click();await expect(page.locator('#queue-completed')).toContainText('QA draft completion note');
 const next=ok(await clinic.api.action('queue.join',{patientId:p,reason:'QA next visit'})).id;ok(await clinic.api.action('queue.callNext',{queueDate:s.queueDate}));await page.reload();await expect(page.getByLabel('Completion note · optional',{exact:true})).toHaveValue('');expect(next).not.toBe(id);
});


test('billing completion retains the visit reason and finishes the called token without requiring reception notes',async()=>{
 const p=await patient('QA billed completion reason'),id=ok(await clinic.api.action('queue.join',{patientId:p,reason:'QA billed consultation'})).id;
 ok(await clinic.api.action('queue.callNext',{queueDate:(await state()).queueDate}));
 ok(await clinic.api.action('invoice.checkout',{patientId:p,lines:[{description:'QA consultation',quantity:1,unitPrice:100}],care:{note:'QA clinical care given',medications:[]}}));
 const e=await entry(id);expect(e.status).toBe('Completed');expect(e.reason).toBe('QA billed consultation');expect(e.completionNote??null).toBeNull();expect(e.finishedAt).toBeTruthy();
});
