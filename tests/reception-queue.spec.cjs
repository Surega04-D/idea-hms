const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `queue-${Date.now()}`;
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


let clinic, queueDate;
const createPatient=async(name)=>ok(await clinic.api.action("patient.save",{name,phone:"0000000000",birthDate:"1990-01-01",sex:"Unknown"})).id;
const entry=async(id)=>(await clinic.api.state()).queue.find(q=>q.queueEntryId===id);
test.beforeAll(async()=>{clinic=await tenant("a")});
// Each test starts with the current clinic day, even when the suite crosses midnight.
test.beforeEach(async()=>{queueDate=(await clinic.api.state()).queueDate});

test("reception registers a patient, gives a token and calls the next patient",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.context().addCookies((await clinic.api.context.storageState()).cookies);
  await page.goto(`${baseURL}/#/queue`);
  await expect(page.getByRole("heading",{name:"Queue",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Add patient",exact:true}).click();
  await expect(page.getByRole("button",{name:"Register new patient",exact:true})).toHaveClass(/\bsmall\b/);
  await page.getByRole("button",{name:"Register new patient",exact:true}).click();
  await expect(page.getByRole("checkbox",{name:"Has hospital card",exact:true})).not.toBeChecked();
  await page.getByRole("checkbox",{name:"Has hospital card",exact:true}).check();
  await page.getByLabel("Full name",{exact:true}).fill("QA queue walk-in");
  await page.getByLabel("Age (years)",{exact:true}).fill("36");
  await page.getByLabel("Sex",{exact:true}).selectOption("Female");
  await page.getByRole("textbox",{name:/^Address/}).fill("QA full patient address");
  await page.getByLabel("Phone number",{exact:true}).fill("0000000000");
  await page.getByRole("dialog").getByRole("button",{name:"Give token",exact:true}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#queue-waiting")).toContainText("QA queue walk-in");
  let state=await clinic.api.state();const item=state.queue.find(q=>q.patientId===state.patients.find(p=>p.name==="QA queue walk-in").patientId);
  expect(state.patients.find(p=>p.patientId===item.patientId)).toMatchObject({sex:"Female",address:"QA full patient address",hasHospitalCard:"Y"});
  expect(Number(item.tokenNumber)).toBe(1);expect(item.status).toBe("Waiting");expect(item.arrivedAt).toBeTruthy();
  const waiting=page.locator("#queue-waiting");
  await expect(waiting.locator("tbody tr")).toHaveCount(1);
  await expect(waiting.locator(".queue-card-dot")).toBeVisible();
  await waiting.getByRole("button",{name:"Mark as urgent",exact:true}).click();
  await expect(waiting.getByText("Urgent",{exact:true})).toBeVisible();
  await waiting.getByRole("button",{name:"Move to front",exact:true}).click();
  await expect(waiting.getByRole("button",{name:"Undo priority",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Call next",exact:true}).click();
  await expect(page.locator("#queue-current")).toContainText("QA queue walk-in");
  expect((await entry(item.queueEntryId)).calledAt).toBeTruthy();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button",{name:/^(Start visit|Open visit)$/})).toHaveCount(0);
  expect((await clinic.api.state()).visits).toEqual([]);
  await page.screenshot({path:".local/reception-queue-called.png",animations:"disabled",fullPage:true});
  await page.getByRole("button",{name:"Done",exact:true}).click();
  await expect(page.getByRole("button",{name:"Done",exact:true})).toHaveCount(0);
  expect((await entry(item.queueEntryId)).status).toBe("Completed");
  expect((await entry(item.queueEntryId)).finishedAt).toBeTruthy();
  await page.goto(`${baseURL}/#/patients/${item.patientId}/profile`);
  await page.getByRole("button",{name:"Edit details",exact:true}).click();
  await page.getByLabel("Phone number",{exact:true}).fill("0000000001");
  await page.getByRole("dialog").getByRole("button",{name:"Save patient",exact:true}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await clinic.api.state()).patients.find(p=>p.patientId===item.patientId)).toMatchObject({sex:"Female",phone:"0000000001"});
  await page.goto(`${baseURL}/#/queue`);
  await page.screenshot({path:"output/qa/queue-desktop.png",animations:"disabled",fullPage:true});
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:"output/qa/queue-mobile.png",animations:"disabled",fullPage:true});
  expect(errors).toEqual([]);
});

test("a receptionist calls and finishes patients without entering consultation details",async({page})=>{
  const p=await createPatient("QA reception workflow patient"),id=ok(await clinic.api.action("queue.join",{patientId:p})).id;
  const username=prefix+"-reception-only";ok(await clinic.api.action("staff.create",{username,password,displayName:"QA receptionist",role:"RECEPTION"}));
  const reception=await client(username),before=(await clinic.api.state()).visits.length;
  await page.context().addCookies((await reception.context.storageState()).cookies);await page.goto(`${baseURL}/#/queue`);await page.reload();
  await page.getByRole("button",{name:"Call next",exact:true}).click();await expect(page.locator("#queue-current")).toContainText("QA reception workflow patient");
  await expect(page.getByRole("dialog")).toHaveCount(0);await expect(page.getByRole("button",{name:/^(Start visit|Open visit)$/})).toHaveCount(0);
  await expect(page.getByLabel("Patient note",{exact:true})).toHaveCount(0);await expect(page.getByLabel("Vitals",{exact:true})).toHaveCount(0);
  expect((await clinic.api.state()).visits).toHaveLength(before);expect((await entry(id)).status).toBe("Called");
  await page.screenshot({path:".local/reception-only-queue.png",animations:"disabled",fullPage:true});
  await page.getByRole("button",{name:"Done",exact:true}).click();await expect(page.locator("#queue-current")).not.toContainText("QA reception workflow patient");
  expect((await entry(id)).status).toBe("Completed");expect((await clinic.api.state()).visits).toHaveLength(before);
});

test("one clinic queue uses arrival order and serializes simultaneous calls",async()=>{
  const a=await createPatient("QA first waiting"), b=await createPatient("QA second waiting");
  const first=ok(await clinic.api.action("queue.join",{patientId:a})).id;
  const second=ok(await clinic.api.action("queue.join",{patientId:b})).id;
  expect(Number((await entry(second)).tokenNumber)).toBe(Number((await entry(first)).tokenNumber)+1);
  expect(ok(await clinic.api.action("queue.join",{patientId:a})).id).toBe(first);
  const results=await Promise.all([clinic.api.action("queue.callNext",{queueDate}),clinic.api.action("queue.callNext",{queueDate})]);
  expect(results.filter(r=>r.ok),JSON.stringify(results)).toHaveLength(1);expect(results.find(r=>r.ok).id).toBe(first);
  expect((await entry(second)).status).toBe("Waiting");
  const skipKey=crypto.randomUUID();ok(await clinic.api.action("queue.skip",{queueEntryId:first},skipKey));
  expect((await clinic.api.action("queue.skip",{queueEntryId:first},skipKey)).replayed).toBe(true);
  denied(await clinic.api.action("queue.finish",{queueEntryId:first}));
  const callKey=crypto.randomUUID();expect(ok(await clinic.api.action("queue.callNext",{queueDate},callKey)).id).toBe(second);
  expect((await clinic.api.action("queue.callNext",{queueDate},callKey)).replayed).toBe(true);
  ok(await clinic.api.action("queue.finish",{queueEntryId:second}));
});

test("urgency and moving to the front are independent and reversible",async({page})=>{
  const names=["QA patient already called","QA patient waiting first","QA patient moved by mistake","QA urgent patient"];
  const ids=[];
  for(const name of names) ids.push(ok(await clinic.api.action("queue.join",{patientId:await createPatient(name)})).id);
  const [current,first,undo,urgent]=ids;
  const before=await entry(urgent);
  expect(ok(await clinic.api.action("queue.callNext",{queueDate})).id).toBe(current);
  const key=crypto.randomUUID(), payload={queueEntryId:urgent};
  ok(await clinic.api.action("queue.moveToFront",payload,key));
  denied(await clinic.api.action("queue.moveToFront",{queueEntryId:current}));

  await page.context().addCookies((await clinic.api.context.storageState()).cookies);
  await page.goto(`${baseURL}/#/queue`);
  const rows=page.locator("#queue-waiting tbody tr");
  const priorityRow=page.locator(`[data-queue-id="${undo}"]`);
  await expect(rows.first()).toContainText(names[3]);
  await expect(rows.first().getByText("Normal",{exact:true})).toBeVisible();
  await expect(rows.first().getByRole("button",{name:"Move to front",exact:true})).toBeDisabled();
  await expect(rows.first().getByRole("button",{name:"Mark as urgent",exact:true})).toBeEnabled();
  const patientCell=priorityRow.getByRole("cell").filter({hasText:names[2]});
  const actionsCell=priorityRow.getByRole("cell").filter({has:page.getByRole("button",{name:"Done",exact:true})});
  await expect(patientCell.getByRole("button",{name:"Move to front",exact:true})).toBeVisible();
  await expect(patientCell.getByRole("button",{name:"Mark as urgent",exact:true})).toBeEnabled();
  await expect(actionsCell.getByRole("button",{name:"Not appeared",exact:true})).toBeVisible();
  await expect(actionsCell.getByRole("button",{name:"Cancel",exact:true})).toBeVisible();
  await expect(actionsCell.getByRole("button")).toHaveCount(3);
  const nameBox=await patientCell.getByText(names[2],{exact:true}).boundingBox();
  const moveBox=await patientCell.getByRole("button",{name:"Move to front",exact:true}).boundingBox();
  const doneBox=await actionsCell.getByRole("button",{name:"Done",exact:true}).boundingBox();
  const absentBox=await actionsCell.getByRole("button",{name:"Not appeared",exact:true}).boundingBox();
  expect(moveBox.y).toBeGreaterThan(nameBox.y+nameBox.height);
  expect(doneBox.y).toBe(absentBox.y);
  expect(doneBox.width).toBeCloseTo(absentBox.width,0);
  await patientCell.getByRole("button",{name:"Mark as urgent",exact:true}).click();
  await expect(priorityRow.getByText("Urgent",{exact:true})).toBeVisible();
  await expect(rows.first()).toContainText(names[3]);
  await expect(rows.nth(2)).toContainText(names[2]);
  await priorityRow.getByRole("button",{name:"Move to front",exact:true}).click();
  await expect(rows.first()).toContainText(names[2]);
  await expect(rows.first()).toContainText("Urgent");
  expect((await clinic.api.action("queue.moveToFront",payload,key)).replayed).toBe(true);
  await page.reload();
  await expect(rows.first()).toContainText(names[2]);
  await expect(priorityRow.getByText("Urgent",{exact:true})).toBeVisible();
  await expect(page.locator("#queue-current")).toContainText(names[0]);
  await expect(page.getByRole("button",{name:"Call next",exact:true})).toHaveCount(0);
  await priorityRow.getByRole("button",{name:"Undo priority",exact:true}).click();
  await expect(rows.first()).toContainText(names[3]);
  await expect(rows.nth(1)).toContainText(names[1]);
  await expect(rows.nth(2)).toContainText(names[2]);
  expect(await entry(urgent)).toMatchObject({tokenNumber:before.tokenNumber,arrivedAt:before.arrivedAt,status:"Waiting"});
  await expect(priorityRow.getByText("Urgent",{exact:true})).toBeVisible();
  await priorityRow.getByRole("button",{name:"Mark as normal",exact:true}).click();
  await expect(priorityRow.getByText("Normal",{exact:true})).toBeVisible();
  expect(await entry(undo)).toMatchObject({isUrgent:"N"});
  await rows.first().getByRole("button",{name:"Mark as urgent",exact:true}).click();
  await expect(rows.first().getByText("Urgent",{exact:true})).toBeVisible();

  await page.setViewportSize({width:390,height:844});
  await expect(rows.first().getByRole("button",{name:"Undo priority",exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator("#queue-current").getByRole("button",{name:"Done",exact:true}).click();
  await page.getByRole("button",{name:"Call next",exact:true}).click();
  await expect(page.locator("#queue-current")).toContainText(names[3]);
  await expect(page.locator("#queue-current").getByText("Urgent",{exact:true})).toBeVisible();
  denied(await clinic.api.action("queue.clearPriority",payload));
  denied(await clinic.api.action("queue.setUrgency",{...payload,urgent:false}));
  await page.locator("#queue-current").getByRole("button",{name:"Done",exact:true}).click();
  await expect(page.getByRole("button",{name:"Call next",exact:true})).toBeEnabled();
  for(const id of [first,undo]){
    expect(ok(await clinic.api.action("queue.callNext",{queueDate})).id).toBe(id);
    ok(await clinic.api.action("queue.finish",{queueEntryId:id}));
  }
});

test("token allocation and registration are atomic, and stale/foreign tokens cannot be changed",async()=>{
  const p=await createPatient("QA concurrent arrival");
  const joined=await Promise.all([clinic.api.action("queue.join",{patientId:p}),clinic.api.action("queue.join",{patientId:p})]);
  expect(joined[0].id).toBe(joined[1].id);
  const id=ok(joined[0]).id;
  const foreign=await tenant("b");denied(await foreign.api.action("queue.join",{patientId:p}));
  denied(await foreign.api.action("queue.moveToFront",{queueEntryId:id}));
  expect((await entry(id)).priorityOrder??null).toBeNull();
  ok(await clinic.api.action("queue.cancel",{queueEntryId:id}));
  denied(await clinic.api.action("queue.cancel",{queueEntryId:id}));
  denied(await foreign.api.action("queue.finish",{queueEntryId:id}));
  const foreignPatient=ok(await foreign.api.action("patient.save",{name:"QA daily reset",phone:"0000000000",birthDate:"1990-01-01",sex:"Unknown"})).id;
  const yesterday=ok(await foreign.api.action("queue.join",{patientId:foreignPatient})).id;
  sql(`UPDATE queue_entry SET queue_date=queue_date-1 WHERE organization_party_id=${q(foreign.org)} AND queue_entry_id=${q(yesterday)}`);
  const reset=ok(await foreign.api.action("queue.join",{patientId:foreignPatient})).id;
  expect(Number((await foreign.api.state()).queue.find(q=>q.queueEntryId===reset).tokenNumber)).toBe(1);
  denied(await foreign.api.action("queue.callNext",{queueDate:"2000-01-01"}));
  const oldPatient=await createPatient("QA yesterday"), old=ok(await clinic.api.action("queue.join",{patientId:oldPatient})).id;
  sql(`UPDATE queue_entry SET queue_date=queue_date-1 WHERE organization_party_id=${q(clinic.org)} AND queue_entry_id=${q(old)}`);
  denied(await clinic.api.action("queue.finish",{queueEntryId:old}));
  denied(await clinic.api.action("queue.moveToFront",{queueEntryId:old}));
  expect((await clinic.api.state()).queue.some(q=>q.queueEntryId===old)).toBe(false);
  const registration={name:"QA replay registration",phone:"0000000000",birthDate:"1990-01-01",sex:"Unknown"}, registerKey=crypto.randomUUID();
  const beforeRegister=await clinic.api.state();
  const registered=ok(await clinic.api.action("queue.register",registration,registerKey)).id;
  expect((await clinic.api.action("queue.register",registration,registerKey)).replayed).toBe(true);
  expect((await clinic.api.state()).patients.length).toBe(beforeRegister.patients.length+1);
  ok(await clinic.api.action("queue.cancel",{queueEntryId:registered}));
  const before=await clinic.api.state();
  denied(await clinic.api.action("queue.register",{name:"QA invalid registration",phone:"invalid",birthDate:"1990-01-01",sex:"Unknown"}));
  expect((await clinic.api.state()).patients.length).toBe(before.patients.length);
  const other=await createPatient("QA parallel other");
  const nums=await Promise.all([clinic.api.action("queue.join",{patientId:p}),clinic.api.action("queue.join",{patientId:other})]);
  expect(new Set(await Promise.all(nums.map(async r=>Number((await entry(ok(r).id)).tokenNumber))))).toHaveProperty("size",2);
  for(const r of nums)ok(await clinic.api.action("queue.cancel",{queueEntryId:r.id}));
});

test("queue management follows appointment permissions and does not expose billing or clinical notes",async()=>{
  const readName=prefix+"-read", manageName=prefix+"-manage";
  const readId=ok(await clinic.api.action("staff.create",{username:readName,password,displayName:"QA queue reader",role:"RECEPTION",permissions:["appointments.view"]})).id;
  const manageId=ok(await clinic.api.action("staff.create",{username:manageName,password,displayName:"QA queue receptionist",role:"RECEPTION",permissions:["appointments.manage"]})).id;
  const reader=await client(readName), reception=await client(manageName);
  const p=await createPatient("QA permission patient");
  denied(await reader.action("queue.join",{patientId:p}));denied(await reader.action("queue.callNext",{queueDate}));
  denied(await reception.action("queue.register",{name:"QA forbidden registration",phone:"0000000000",birthDate:"1990-01-01",sex:"Unknown"}));
  const id=ok(await reception.action("queue.join",{patientId:p})).id;
  denied(await reader.action("queue.moveToFront",{queueEntryId:id}));
  denied(await reader.action("queue.clearPriority",{queueEntryId:id}));
  ok(await reception.action("queue.moveToFront",{queueEntryId:id}));
  const state=await reader.state();expect(state.queue.some(q=>q.queueEntryId===id)).toBe(true);expect(state.visits).toEqual([]);expect(state.invoices).toEqual([]);
  ok(await clinic.api.action("staff.update",{userId:manageId,displayName:"QA queue receptionist",role:"RECEPTION",permissions:["patients.view"]}));
  denied(await reception.action("queue.callNext",{queueDate}));expect((await reception.state()).queue).toEqual([]);
  ok(await clinic.api.action("queue.cancel",{queueEntryId:id}));
});

test("waiting duration uses server time and refresh does not replace an open patient form",async({page})=>{
  const p=await createPatient("QA queue clock"), id=ok(await clinic.api.action("queue.join",{patientId:p})).id;
  sql(`UPDATE queue_entry SET arrived_at=arrived_at-interval '7 minutes' WHERE organization_party_id=${q(clinic.org)} AND queue_entry_id=${q(id)}`);
  await page.clock.install({time:new Date("2030-01-01T00:00:00Z")});
  await page.context().addCookies((await clinic.api.context.storageState()).cookies);await page.goto(`${baseURL}/#/queue`);
  await expect(page.locator(`[data-queue-id="${id}"] [data-queue-wait]`)).toContainText("7m");
  await page.getByRole("button",{name:"Add patient",exact:true}).click();
  const select=page.getByRole("dialog").getByLabel("Patient",{exact:true});await select.selectOption(p);
  await page.clock.fastForward(31000);await expect(select).toHaveValue(p);
  await expect(page.locator(`[data-queue-id="${id}"] [data-queue-wait]`)).toHaveText(/^7m \d{2}s$/);
  await page.getByRole("button",{name:"Close dialog",exact:true}).click();
  ok(await clinic.api.action("queue.cancel",{queueEntryId:id}));
});


test("records distinguish walk-ins from appointment arrivals and retain previous dates",async({page})=>{
  const records=await tenant("records"), api=records.api;
  const form={phone:"0000000000",birthDate:"1990-01-01",sex:"Unknown"};
  const walk=ok(await api.action("queue.register",{...form,name:"QA records walk-in"})).id;
  const bookedPatient=ok(await api.action("patient.save",{...form,name:"QA records appointment"})).id;
  const state=await api.state(), date=state.queueDate, doctor=state.user.userId, appointment=crypto.randomUUID();
  sql(`INSERT INTO appointment (appointment_id,organization_party_id,patient_id,doctor_user_id,starts_at,ends_at,status,created_at) VALUES (${q(appointment)},${q(records.org)},${q(bookedPatient)},${q(doctor)},${q(date+" 09:00:00")},${q(date+" 09:15:00")},'Booked',${q(date+" 08:00:00")})`);
  ok(await api.action("appointment.status",{appointmentId:appointment,status:"Checked in"}));
  let current=await api.state();
  expect(current.queueSummary).toMatchObject({total:2,walkIns:1,appointments:1,completed:0,waiting:2});
  const linked=current.queue.find(e=>e.appointmentId===appointment);
  expect(linked.arrivalType).toBe("Appointment");
  expect(ok(await api.action("queue.join",{patientId:bookedPatient,arrivalType:"Appointment",appointmentId:appointment})).id).toBe(linked.queueEntryId);
  expect((await api.state()).queueSummary.total).toBe(2);
  expect(ok(await api.action("queue.callNext",{queueDate:date})).id).toBe(walk);
  ok(await api.action("queue.finish",{queueEntryId:walk}));
  expect((await api.state()).queueSummary).toMatchObject({completed:1,waiting:1});
  const old=ok(await api.action("queue.register",{...form,name:"QA earlier walk-in"})).id;
  sql(`UPDATE queue_entry SET queue_date=queue_date-1,arrived_at=arrived_at-interval '1 day',called_at=arrived_at-interval '1 day'+interval '5 minutes',finished_at=arrived_at-interval '1 day'+interval '10 minutes',status='Completed' WHERE organization_party_id=${q(records.org)} AND queue_entry_id=${q(old)}`);
  const previous=sql(`SELECT queue_date FROM queue_entry WHERE organization_party_id=${q(records.org)} AND queue_entry_id=${q(old)}`);
  const history=await (await api.context.get("/state?queueRecordDate="+previous)).json();
  expect(history.queueRecordDate).toBe(previous);expect(history.queueRecords.map(e=>e.queueEntryId)).toEqual([old]);
  expect(history.queueSummary).toMatchObject({total:1,walkIns:1,appointments:0,completed:1,waiting:0});
  const foreign=await (await clinic.api.context.get("/state?queueRecordDate="+previous)).json();
  expect(foreign.queueRecords.some(e=>e.queueEntryId===old)).toBe(false);
  const beforeCancel=await api.state();
  await page.context().addCookies((await api.context.storageState()).cookies);
  await page.goto(`${baseURL}/#/queue/records`);
  await expect(page.getByRole("heading",{name:"Queue records",exact:true})).toBeVisible();
  await expect(page.locator("[data-record-id]")).toHaveCount(2);
  await page.getByLabel("Records date",{exact:true}).fill(previous);
  await expect(page.locator("[data-record-id]")).toHaveCount(1);
  await expect(page.locator("[data-record-id]")).toContainText("QA earlier walk-in");
  await page.screenshot({path:"output/qa/queue-records.png",animations:"disabled",fullPage:true});
  ok(await api.action("appointment.status",{appointmentId:appointment,status:"Cancelled"}));
  expect((await api.state()).queue.find(e=>e.queueEntryId===linked.queueEntryId).status).toBe("Cancelled");
});
