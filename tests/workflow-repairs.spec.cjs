const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `workflow-${Date.now()}`;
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
      sql(`DELETE FROM ${table} WHERE organization_party_id=${q(fixture.org)}`);
    sql(
      `DELETE FROM tenant WHERE tenant_id=${q(fixture.tenantId)}; DELETE FROM clinic WHERE organization_party_id=${q(fixture.org)}`,
    );
    for (const id of users)
      sql(
        `DELETE FROM user_login_history WHERE user_id=${q(id)}; DELETE FROM user_password_history WHERE user_id=${q(id)}; DELETE FROM user_account WHERE user_id=${q(id)}`,
      );
  }
});

let clinic, ownerId, doctorId, bookingDate, weekday;
const clinicDate = (value = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(value);
async function newPatient(label) {
  return ok(await clinic.api.action("patient.save", {
    name: label, phone: "0000000000", birthDate: "1990-01-15", sex: "Unknown",
  })).id;
}
async function openAsOwner(page, route) {
  const storage = await clinic.api.context.storageState();
  await page.context().addCookies(storage.cookies);
  await page.goto(`${baseURL}/#/${route}`);
  await expect(page.locator(".content")).toBeVisible();
}
test.beforeAll(async () => {
  clinic = await tenant("primary");
  ownerId = (await clinic.api.state()).user.userId;
  doctorId = ok(await clinic.api.action("staff.create", {
    username: prefix + "-doctor", password, displayName: "QA active dentist", role: "DOCTOR",
  })).id;
  const future = new Date(clinicDate() + "T12:00:00+05:30");
  future.setUTCDate(future.getUTCDate() + 2);
  bookingDate = clinicDate(future);
  weekday = future.getUTCDay() || 7;
  for (const userId of [ownerId, doctorId])
    ok(await clinic.api.action("schedule.save", {
      doctorUserId: userId, weekday, opensAt: "09:00", closesAt: "18:00", slotMinutes: 15,
    }));
});

test("availability edits move the original day and removal preserves existing bookings", async ({page}) => {
  const doctor = ok(await clinic.api.action("staff.create", {username:prefix+"-hours",password,displayName:"QA movable hours",role:"DOCTOR"})).id;
  ok(await clinic.api.action("schedule.save", {doctorUserId:doctor,weekday,opensAt:"09:00",closesAt:"17:00",slotMinutes:15}));
  const p=await newPatient("QA hours patient");
  const appt=ok(await clinic.api.action("appointment.book",{patientId:p,doctorUserId:doctor,startsAt:bookingDate+"T10:00"})).id;
  await openAsOwner(page,"settings");
  await page.locator(`[data-action="schedule-edit"][data-id="${doctor}:${weekday}"]`).click();
  const next=weekday===7?1:weekday+1;
  await page.getByLabel("Weekday",{exact:true}).selectOption(String(next));
  await page.getByRole("button",{name:"Save working hours",exact:true}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  let state=await clinic.api.state();
  expect(state.schedules.filter(s=>s.doctorUserId===doctor).map(s=>Number(s.weekday))).toEqual([next]);
  denied(await clinic.api.action("appointment.book",{patientId:p,doctorUserId:doctor,startsAt:bookingDate+"T11:00"}));
  await page.locator(`[data-action="schedule-remove"][data-id="${doctor}:${next}"]`).click();
  await page.getByRole("button",{name:"Remove working day",exact:true}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  state=await clinic.api.state();
  expect(state.schedules.some(s=>s.doctorUserId===doctor)).toBe(false);
  expect(state.appointments.find(a=>a.appointmentId===appt).status).toBe("Booked");
});

test("an unfinished bill can be resumed or explicitly discarded after navigation", async ({page}) => {
  const p=await newPatient("QA unsaved bill patient");
  await openAsOwner(page,"billing/invoices/new");
  await page.getByLabel("Patient",{exact:true}).selectOption(p);
  await page.getByLabel("Treatment / medicine",{exact:true}).selectOption("custom");
  await page.getByLabel("Item description",{exact:true}).fill("QA unfinished item");
  await page.getByLabel("Unit price",{exact:true}).fill("123.45");
  await page.getByLabel("Amount received now (₹)",{exact:true}).fill("20");
  await page.locator('.sidebar a[href="#/patients"]').click();
  await page.locator('.sidebar [data-action="billing-toggle"]').click();
  await page.getByRole("button",{name:"Create bill",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Unfinished bill"})).toBeVisible();
  await page.getByRole("button",{name:"Resume bill",exact:true}).click();
  await expect(page.getByLabel("Item description",{exact:true})).toHaveValue("QA unfinished item");
  await expect(page.getByLabel("Unit price",{exact:true})).toHaveValue("123.45");
  await expect(page.getByLabel("Amount received now (₹)",{exact:true})).toHaveValue("20");
  await page.locator('.sidebar a[href="#/patients"]').click();
  await page.locator('.sidebar [data-action="billing-toggle"]').click();
  await page.getByRole("button",{name:"Create bill",exact:true}).click();
  await page.getByRole("button",{name:"Discard and start new",exact:true}).click();
  await expect(page.getByLabel("Item description",{exact:true})).toHaveValue("");
});

test("background refresh retains bill focus, selection and entered values", async ({page}) => {
  await page.clock.install({time:new Date()});
  const p=await newPatient("QA typing patient");
  await openAsOwner(page,"billing/invoices/new");
  await page.getByLabel("Patient",{exact:true}).selectOption(p);
  await page.getByLabel("Treatment / medicine",{exact:true}).selectOption("custom");
  const input=page.getByLabel("Item description",{exact:true});
  await input.fill("QA typing item");await input.focus();
  await input.evaluate(el=>{el.setSelectionRange(3,8);window.__billInput=el});
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==="/state");
  await page.clock.fastForward(31000);await response;
  await expect(input).toBeFocused();
  expect(await input.evaluate(el=>({same:el===window.__billInput,start:el.selectionStart,end:el.selectionEnd}))).toEqual({same:true,start:3,end:8});
  await expect(input).toHaveValue("QA typing item");
});

test("patient age follows the clinic calendar in India and US browsers", async ({browser}) => {
  const p=ok(await clinic.api.action("patient.save",{name:"QA birthday patient",phone:"0000000000",birthDate:"2000-01-16",sex:"Unknown"})).id;
  for(const timezoneId of ["Asia/Kolkata","America/Los_Angeles"]){
    const context=await browser.newContext({timezoneId});
    try {
      await context.addCookies((await clinic.api.context.storageState()).cookies);
      const page=await context.newPage();await page.clock.setFixedTime(new Date("2030-01-15T18:00:00+05:30"));
      await page.goto(`${baseURL}/#/patients/${p}/profile`);
      await expect(page.locator(".patient-hero .meta")).toContainText("29y");
      await page.clock.setFixedTime(new Date("2030-01-16T18:00:00+05:30"));await page.reload();
      await expect(page.locator(".patient-hero .meta")).toContainText("30y");
    } finally {await context.close()}
  }
});

test("billing-only users receive current linked follow-up details without appointment access", async ({page}) => {
  const p=await newPatient("QA restricted follow-up patient");
  const inv=ok(await clinic.api.action("invoice.checkout",{patientId:p,lines:[{description:"QA follow-up",quantity:1,unitPrice:100}],nextAppointment:{date:bookingDate,doctorUserId:doctorId,time:"14:00"}})).id;
  const id=(await clinic.api.state()).invoices.find(i=>i.invoiceId===inv).nextAppointmentId;
  const username=prefix+"-bill-reader";
  ok(await clinic.api.action("staff.create",{username,password,displayName:"QA bill reader",role:"RECEPTION",permissions:["billing.view"]}));
  const reader=await client(username);
  ok(await clinic.api.action("appointment.reschedule",{appointmentId:id,patientId:p,doctorUserId:doctorId,startsAt:bookingDate+"T14:30"}));
  let state=await reader.state();expect(state.appointments).toEqual([]);
  expect(state.invoices.find(i=>i.invoiceId===inv).nextAppointment.time).toBe("14:30");
  ok(await clinic.api.action("appointment.status",{appointmentId:id,status:"Cancelled"}));
  state=await reader.state();expect(state.appointments).toEqual([]);
  expect(state.invoices.find(i=>i.invoiceId===inv).nextAppointment.status).toBe("Cancelled");
  await page.context().addCookies((await reader.context.storageState()).cookies);
  await page.goto(`${baseURL}/#/billing/invoices/${inv}`);
  await expect(page.locator(".next-appointment-summary")).toContainText("Cancelled");
});

test("hover reaches the cross after a late hold frame and stops when settled", async ({page}) => {
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window),timer=setTimeout.bind(window);
    let pointer=0,held=false,delayed=false;
    document.addEventListener("pointermove",()=>{pointer=performance.now();held=false;delayed=false},{capture:true});
    window.setTimeout=(fn,ms,...args)=>timer(()=>{if(ms===310)held=true;fn(...args)},ms);
    window.requestAnimationFrame=fn=>raf(t=>{if(held&&!delayed){t=pointer+295;delayed=true}fn(t)});
  });
  await page.goto(baseURL);await page.getByRole("heading",{name:"Welcome back",exact:true}).waitFor();
  for(let n=0;n<3;n++){
    await page.evaluate(()=>{window.dispatchEvent(new Event("blur"));window.dispatchEvent(new Event("focus"))});
    await page.mouse.move(190+n*24,270);
    await expect(page.locator("idea-auth-field")).toHaveAttribute("data-motion","cross");
  }
  expect(await page.locator("idea-auth-field").evaluate(async el=>{
    let before=el.dataset.frames;
    for(let n=0;n<16;n++){await new Promise(r=>setTimeout(r,200));if(el.dataset.frames===before)return true;before=el.dataset.frames}return false;
  })).toBe(true);
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator("idea-auth-field")).toHaveAttribute("data-motion","static");
});

test("saved draft edits preserve snapshots and save split payments only on issue", async ({page}) => {
  const p=await newPatient("QA draft correction patient");
  const service=ok(await clinic.api.action("service.save",{name:"QA saved draft treatment",unit:"procedure",unitPrice:100})).id;
  const inv=ok(await clinic.api.action("invoice.create",{patientId:p,lines:[{serviceId:service,quantity:1}],payments:[{method:"Cash",amount:20}],nextAppointment:{date:bookingDate,doctorUserId:doctorId,time:"15:00"}})).id;
  const appointment=(await clinic.api.state()).invoices.find(i=>i.invoiceId===inv).nextAppointmentId;
  ok(await clinic.api.action("service.save",{serviceId:service,name:"QA renamed treatment",unit:"tooth",unitPrice:500,active:"N"}));
  await openAsOwner(page,`billing/invoices/${inv}`);
  await page.getByRole("button",{name:"Edit draft",exact:true}).click();
  await expect(page.locator("#bill-form")).toBeVisible();
  await expect(page.getByLabel("Item description",{exact:true})).toHaveValue("QA saved draft treatment");
  await expect(page.getByLabel("Unit price",{exact:true})).toHaveValue("100");
  await expect.poll(()=>page.evaluate(()=>document.querySelector(".app-shell").getBoundingClientRect().left >= document.querySelector(".sidebar").getBoundingClientRect().right)).toBe(true);
  await page.screenshot({path:"output/qa/draft-editor-desktop.png",fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await expect.poll(()=>page.evaluate(()=>document.querySelector(".sidebar").getBoundingClientRect().right <= 0)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:"output/qa/draft-editor-mobile.png",fullPage:true});
  await page.setViewportSize({width:1280,height:720});
  await page.getByLabel("Quantity",{exact:true}).fill("2");
  await page.getByLabel("Unit price",{exact:true}).fill("90");
  await page.getByLabel("Amount received now (₹)",{exact:true}).fill("50");
  await page.getByRole("button",{name:"Split payment",exact:true}).click();
  await page.getByLabel("Amount received now (₹) 2",{exact:true}).fill("30");
  await page.getByRole("button",{name:"Save draft changes",exact:true}).click();
  await expect(page.locator(".bill-preview")).toContainText("₹180.00");
  let state=await clinic.api.state();
  expect(state.invoices.find(i=>i.invoiceId===inv).status).toBe("Draft");
  expect(state.receipts.filter(r=>r.patientId===p)).toEqual([]);
  expect(state.appointments.filter(a=>a.appointmentId===appointment)).toHaveLength(1);
  await page.getByRole("button",{name:"Edit draft",exact:true}).click();
  await page.getByRole("button",{name:"Save & issue bill",exact:true}).click();
  await expect(page.locator(".bill-preview")).toContainText("Due: ₹100.00");
  state=await clinic.api.state();const issued=state.invoices.find(i=>i.invoiceId===inv);
  expect(issued.status).toBe("Issued");expect(Number(issued.total)).toBe(180);expect(Number(issued.paid)).toBe(80);
  expect(state.receipts.filter(r=>r.patientId===p)).toHaveLength(2);
  expect(state.appointments.filter(a=>a.appointmentId===appointment)).toHaveLength(1);
  const noted=ok(await clinic.api.action("invoice.create",{patientId:p,lines:[{description:"QA dated follow-up",quantity:1,unitPrice:10}],nextAppointment:{date:bookingDate,doctorUserId:doctorId,reason:"QA original note"}})).id;
  await page.goto(`${baseURL}/#/billing/invoices/${noted}/edit`);
  await page.reload(); // Fetch the draft just created through the separate API client.
  await expect(page.getByLabel("Next appointment doctor",{exact:true})).toHaveValue(doctorId);
  await page.getByRole("textbox",{name:/^Next appointment note/}).fill("QA corrected note");
  await page.getByRole("button",{name:"Save draft changes",exact:true}).click();
  await expect(page.locator(".bill-preview")).toBeVisible();
  const note=JSON.parse((await clinic.api.state()).invoices.find(i=>i.invoiceId===noted).nextAppointmentJson);
  expect(note.doctorUserId).toBe(doctorId);expect(note.reason).toBe("QA corrected note");
});

test("draft updates enforce permissions, versioning, patient ownership and issued locks", async () => {
  const p=await newPatient("QA guarded draft patient"), other=await newPatient("QA replacement patient");
  const inv=ok(await clinic.api.action("invoice.create",{patientId:p,lines:[{description:"QA draft item",quantity:1,unitPrice:100}]})).id;
  let state=await clinic.api.state(), row=state.invoices.find(i=>i.invoiceId===inv),line=state.lines.find(l=>l.invoiceId===inv);
  const payload={invoiceId:inv,draftVersion:row.draftVersion,patientId:p,lines:[{invoiceLineId:line.invoiceLineId,description:line.description,unit:line.unit,quantity:2,unitPrice:100}],payments:[]};
  const username=prefix+"-draft-reader";
  ok(await clinic.api.action("staff.create",{username,password,displayName:"QA draft reader",role:"RECEPTION",permissions:["billing.view"]}));
  denied(await (await client(username)).action("invoice.update",payload));
  const foreign=await tenant("foreign");denied(await foreign.api.action("invoice.update",payload));
  const results=await Promise.all([clinic.api.action("invoice.update",payload),clinic.api.action("invoice.update",payload)]);
  expect(results.filter(r=>r.ok)).toHaveLength(1);expect(results.filter(r=>!r.ok)).toHaveLength(1);
  state=await clinic.api.state();row=state.invoices.find(i=>i.invoiceId===inv);line=state.lines.find(l=>l.invoiceId===inv);
  denied(await clinic.api.action("invoice.update",{...payload,draftVersion:row.draftVersion,lines:[{invoiceLineId:line.invoiceLineId,description:line.description,unit:line.unit,quantity:1,unitPrice:-1}]}));
  expect(Number((await clinic.api.state()).invoices.find(i=>i.invoiceId===inv).total)).toBe(200);
  ok(await clinic.api.action("invoice.update",{invoiceId:inv,draftVersion:row.draftVersion,patientId:other,lines:[{description:"QA replacement",quantity:1,unitPrice:150}],payments:[],issue:true}));
  denied(await clinic.api.action("invoice.update",{...payload,draftVersion:row.draftVersion+1}));
  expect((await clinic.api.state()).invoices.find(i=>i.invoiceId===inv).patientId).toBe(other);
});


test("draft charge changes roll back safely and keep booked appointment history", async ({page}) => {
  const p=await newPatient("QA draft charge patient"), other=await newPatient("QA other charge patient");
  const charge=ok(await clinic.api.action("charge.create",{patientId:p,lines:[{description:"QA reserved charge",quantity:1,unitPrice:100}]})).id;
  const inv=ok(await clinic.api.action("invoice.create",{patientId:p,chargeIds:[charge],nextAppointment:{date:bookingDate,doctorUserId:doctorId,time:"16:00"}})).id;
  let state=await clinic.api.state(), row=state.invoices.find(i=>i.invoiceId===inv);
  const appointment=row.nextAppointmentId;
  const update={invoiceId:inv,draftVersion:row.draftVersion,patientId:other,lines:[{description:"QA replacement charge",quantity:1,unitPrice:150}],payments:[]};
  denied(await clinic.api.action("invoice.update",update));
  expect((await clinic.api.state()).charges.find(c=>c.chargeId===charge).invoiceId).toBe(inv);
  const invalid={...update,nextAppointment:null,lines:[{description:"QA bad line",quantity:0,unitPrice:150}]};
  denied(await clinic.api.action("invoice.update",invalid));
  expect((await clinic.api.state()).invoices.find(i=>i.invoiceId===inv).patientId).toBe(p);
  ok(await clinic.api.action("invoice.update",{...update,nextAppointment:null}));
  state=await clinic.api.state();row=state.invoices.find(i=>i.invoiceId===inv);
  expect(state.charges.find(c=>c.chargeId===charge)).toMatchObject({status:"Billable",invoiceId:null});
  expect(row.nextAppointmentId).toBeNull();
  expect(state.appointments.find(a=>a.appointmentId===appointment).status).toBe("Booked");
  denied(await clinic.api.action("invoice.issue",{invoiceId:inv,draftVersion:update.draftVersion}));
  const otherInvoice=ok(await clinic.api.action("invoice.create",{patientId:p,lines:[{description:"QA unrelated line",quantity:1,unitPrice:1}]})).id;
  const foreignLine=(await clinic.api.state()).lines.find(l=>l.invoiceId===otherInvoice);
  denied(await clinic.api.action("invoice.update",{...update,draftVersion:row.draftVersion,nextAppointment:null,lines:[{invoiceLineId:foreignLine.invoiceLineId,description:"QA wrong line",unit:"item",quantity:1,unitPrice:150}]}));
  await openAsOwner(page,`billing/invoices/${inv}/edit`);
  await expect(page.getByLabel("Amount received now (₹)",{exact:true})).toBeVisible();
  await page.getByLabel("Amount received now (₹)",{exact:true}).fill("25");
  await page.getByRole("button",{name:"Save draft changes",exact:true}).click();
  await expect(page.locator(".bill-preview")).toBeVisible();
  state=await clinic.api.state();row=state.invoices.find(i=>i.invoiceId===inv);
  expect(JSON.parse(row.draftPaymentsJson)).toEqual([{amount:25,method:"Cash",reference:""}]);
  const cancelled=ok(await clinic.api.action("invoice.create",{patientId:other,lines:[{description:"QA cancelled draft",quantity:1,unitPrice:1}]})).id;
  ok(await clinic.api.action("invoice.cancel",{invoiceId:cancelled,reason:"QA cancelled draft"}));
  denied(await clinic.api.action("invoice.update",{...update,invoiceId:cancelled,draftVersion:1}));
});

test("schedule collisions and restricted removals preserve hours, and revoked access closes the editor", async ({page}) => {
  const next=weekday===7?1:weekday+1;
  ok(await clinic.api.action("schedule.save",{doctorUserId:ownerId,weekday:next,opensAt:"10:00",closesAt:"12:00",slotMinutes:30}));
  denied(await clinic.api.action("schedule.save",{doctorUserId:ownerId,weekday:next,originalDoctorUserId:ownerId,originalWeekday:weekday,opensAt:"11:00",closesAt:"13:00",slotMinutes:30}));
  const state=await clinic.api.state();
  expect(state.schedules.filter(s=>s.doctorUserId===ownerId)).toHaveLength(2);
  expect(state.schedules.find(s=>s.doctorUserId===ownerId&&Number(s.weekday)===next).opensAt).toBe("10:00");
  const username=prefix+"-revoke";
  const staff=ok(await clinic.api.action("staff.create",{username,password,displayName:"QA revoked biller",role:"RECEPTION",permissions:["billing.manage"]})).id;
  const restricted=await client(username);
  denied(await restricted.action("schedule.remove",{doctorUserId:ownerId,weekday}));
  const foreign=await tenant("edge");
  const foreignOwner=sql(`SELECT user_id FROM membership WHERE organization_party_id=${q(foreign.org)} AND role='OWNER'`);
  denied(await clinic.api.action("schedule.remove",{doctorUserId:foreignOwner,weekday}));
  await page.clock.install({time:new Date()});
  await page.context().addCookies((await restricted.context.storageState()).cookies);
  await page.goto(`${baseURL}/#/billing/invoices/new`);
  await expect(page.locator("#bill-form")).toBeVisible();
  ok(await clinic.api.action("staff.update",{userId:staff,displayName:"QA revoked biller",role:"RECEPTION",permissions:["patients.view"]}));
  const refreshed=page.waitForResponse(r=>new URL(r.url()).pathname==="/state");
  await page.clock.fastForward(31000);await refreshed;
  await expect(page.locator("#bill-form")).toHaveCount(0);
});

test("one payment clears the pending balance from the oldest bill and keeps only the extra as advance", async ({page}) => {
  const p=await newPatient("QA balance patient"),other=await newPatient("QA other balance patient"),bills=[];
  for(const amount of [100,150,200])bills.push(ok(await clinic.api.action("invoice.checkout",{patientId:p,lines:[{description:"QA care",quantity:1,unitPrice:amount}]})).id);
  const untouched=ok(await clinic.api.action("invoice.checkout",{patientId:other,lines:[{description:"QA care",quantity:1,unitPrice:70}]})).id;
  const draft=ok(await clinic.api.action("invoice.create",{patientId:p,lines:[{description:"QA draft",quantity:1,unitPrice:90}]})).id;
  const dues=async()=>{const s=await clinic.api.state();return {due:bills.map(id=>Number(s.invoices.find(i=>i.invoiceId===id).due)),advance:Number(s.balances[p].advance),s};};
  await openAsOwner(page,`billing/accounts/${p}`);
  await expect(page.getByRole("button",{name:"Record advance",exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Collect balance",exact:true}).click();
  await expect(page.getByRole("dialog")).toContainText("₹450.00 pending");
  await page.getByLabel("Amount received (₹)",{exact:true}).fill("120.50");
  await expect(page.locator("#payment-after")).toHaveText("₹329.50");
  await page.screenshot({path:"output/qa/collect-balance.png"});
  await page.getByLabel("Amount received (₹)",{exact:true}).fill("500");
  await expect(page.getByText("Kept as advance",{exact:true})).toBeVisible();
  await expect(page.locator("#payment-after")).toHaveText("₹50.00");
  await page.getByLabel("Amount received (₹)",{exact:true}).fill("120.50");
  await page.getByRole("button",{name:"Record payment",exact:true}).click();
  await expect(page.locator(".bill-preview")).toContainText("₹120.50");
  expect(await dues()).toMatchObject({due:[0,129.5,200],advance:0});
  // Two methods in one payment, a retry with the same key, then more than is owed.
  const split={patientId:p,toBalance:true,payments:[{amount:100,method:"Cash"},{amount:50,method:"UPI",reference:"QA"}]},key=crypto.randomUUID();
  ok(await clinic.api.action("receipt.create",split,key));ok(await clinic.api.action("receipt.create",split,key));
  expect(await dues()).toMatchObject({due:[0,0,179.5],advance:0});
  ok(await clinic.api.action("receipt.create",{patientId:p,toBalance:true,amount:200,method:"Cash"}));
  const end=await dues();expect(end).toMatchObject({due:[0,0,0],advance:20.5});
  expect(Number(end.s.invoices.find(i=>i.invoiceId===untouched).due)).toBe(70);
  expect(Number(end.s.invoices.find(i=>i.invoiceId===draft).paid)).toBe(0);
  expect((await clinic.api.action("receipt.create",{patientId:p,toBalance:"yes",amount:1,method:"Cash"})).ok).not.toBe(true);
  await page.reload();
  await expect(page.getByRole("button",{name:"Record advance",exact:true})).toBeVisible();
});

test("a patient removed or skipped in the queue can rejoin for the same appointment, but not once finished", async ({page}) => {
  const p=await newPatient("QA rejoin patient");
  const appointmentId=ok(await clinic.api.action("appointment.book",{patientId:p,doctorUserId:doctorId,startsAt:`${bookingDate}T10:00`,reason:"QA rejoin"})).id;
  await openAsOwner(page,`patients/${p}/appointments`);
  await expect(page.getByRole("button",{name:"Reschedule",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Start visit",exact:true})).toHaveCount(0);
  sql(`UPDATE appointment SET starts_at=now(), ends_at=now()+interval '15 minutes' WHERE appointment_id=${q(appointmentId)}`);
  await page.reload();
  await expect(page.getByRole("button",{name:"Start visit",exact:true})).toBeVisible();
  const join=()=>clinic.api.action("queue.join",{patientId:p,arrivalType:"Appointment",appointmentId});
  const first=ok(await join()).id;
  ok(await clinic.api.action("queue.cancel",{queueEntryId:first}));
  const second=ok(await join()).id;
  expect(second).not.toBe(first);
  sql(`UPDATE queue_entry SET status='Called' WHERE queue_entry_id=${q(second)}`);
  ok(await clinic.api.action("queue.skip",{queueEntryId:second}));
  const third=ok(await join()).id;
  sql(`UPDATE queue_entry SET status='Called' WHERE queue_entry_id=${q(third)}`);
  ok(await clinic.api.action("queue.finish",{queueEntryId:third}));
  expect((await join()).error).toContain("already recorded");
});

test("patient and amount mistakes are refused with the real reason", async () => {
  const valid={name:"QA checked patient",phone:"9876543210",birthDate:"1990-01-15",sex:"Unknown"};
  for(const phone of ["------","987654321","98765432101","+91 98765","98765abcde"])
    expect((await clinic.api.action("patient.save",{...valid,phone})).error).toContain("10-digit mobile");
  expect((await clinic.api.action("patient.save",{...valid,birthDate:"0199-01-15"})).error).toContain("birth year");
  const p=ok(await clinic.api.action("patient.save",{...valid,phone:"+91 (98765) 43210"})).id;
  // An older record with another kind of number can still be edited, but not given a new short one.
  sql(`UPDATE patient SET phone='044-12345' WHERE patient_id=${q(p)}`);
  ok(await clinic.api.action("patient.save",{...valid,patientId:p,phone:"044-12345",address:"QA street"}));
  expect((await clinic.api.action("patient.save",{...valid,patientId:p,phone:"12345"})).error).toContain("10-digit mobile");
  expect((await clinic.api.action("receipt.create",{patientId:p,amount:100000000,method:"Cash"})).error).toContain("99,999,999");
  expect((await clinic.api.action("receipt.create",{patientId:p,amount:"abc",method:"Cash"})).error).toContain("valid amount");
});

test("the same patient cannot be registered twice, and a likely match warns first", async ({page}) => {
  const phone="9811122233",person={name:"QA Twin <b>One</b>",phone,birthDate:"1988-04-09",sex:"Female"};
  const existing=ok(await clinic.api.action("patient.save",person)).id;
  const count=async()=>(await clinic.api.state()).patients.length,before=await count();
  // Refused by the service from both registration routes, however it is typed. Editing the record still works.
  for(const action of ["patient.save","queue.register"])
    expect((await clinic.api.action(action,{...person,name:"  qa twin  <B>one</B>",phone:"+91 98111 22233",birthDate:"1991-01-01"})).error).toContain("already registered as IH-");
  ok(await clinic.api.action("patient.save",{...person,patientId:existing,address:"QA street"}));
  const other=await newPatient("QA Renamed");
  expect((await clinic.api.action("patient.save",{...person,patientId:other})).error).toContain("already registered as IH-");
  // Two desks at once create one record.
  const both=await Promise.all([1,2].map(()=>clinic.api.action("patient.save",{...person,name:"QA Same Moment"})));
  expect(both.filter(r=>r.ok).length).toBe(1);
  expect(await count()).toBe(before+2);
  await openAsOwner(page,"patients");
  const dialog=page.getByRole("dialog"),save=dialog.locator("button[type=submit]"),alert=dialog.getByRole("alert");
  const fill=async(name,number,birth)=>{
    await page.locator(".page-head").getByRole("button",{name:"Register patient",exact:true}).click();
    await dialog.locator('[name="name"]').fill(name);await dialog.locator('[name="phone"]').fill(number);
    await dialog.locator('[name="birthDate"]').fill(birth);await dialog.locator('[name="sex"]').selectOption("Female");
    await save.click();
  };
  await fill("QA Short Number","98111",person.birthDate);
  expect(await dialog.locator('[name="phone"]').evaluate(e=>e.validity.patternMismatch)).toBe(true);
  await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
  await fill("qa twin <b>one</b>","+91 98111-22233","1991-01-01");
  await expect(alert).toContainText("This patient is already registered");
  await expect(alert).toContainText("QA Twin <b>One</b>");
  await page.screenshot({path:"output/qa/duplicate-patient.png"});
  await save.click();
  await expect(alert).toContainText("This patient is already registered");
  await expect(save).toHaveText("Save patient");
  await alert.getByRole("link").first().click();
  await expect(page).toHaveURL(new RegExp(`patients/${existing}/profile`));
  await expect(dialog).toHaveCount(0);
  // A twin shares phone and birth date: warn, then allow.
  await page.goto(`${baseURL}/#/patients`);
  await fill("QA Twin Two",phone,person.birthDate);
  await expect(alert).toContainText("may already be registered");
  await expect(save).toHaveText("Save as new patient");
  await save.click();
  await expect(dialog).toHaveCount(0);
  // A relative sharing only the phone number is not flagged.
  await page.goto(`${baseURL}/#/patients`);
  await fill("QA Relative",phone,"2015-06-07");
  await expect(dialog).toHaveCount(0);
  expect(await count()).toBe(before+4);
});
