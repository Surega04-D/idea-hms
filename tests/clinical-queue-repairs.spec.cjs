const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `repairs3-${Date.now()}`;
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




let clinic, date, visitCount=0;
test.setTimeout(180000);
test.beforeAll(async()=>{clinic=await tenant("a");date=(await clinic.api.state()).queueDate;});
const clinicDay=(value)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
const nextDate=(offset)=>sql(`SELECT (DATE ${q(date)}+${Number(offset)})::text`);
async function patient(name){return ok(await clinic.api.action("patient.save",{name,phone:"0000000000",birthDate:"1990-01-01",sex:"Unknown"})).id;}
async function appointment(p,time="11:00:00"){
 const id=crypto.randomUUID(), owner=(await clinic.api.state()).user.userId;
 sql(`INSERT INTO appointment (appointment_id,organization_party_id,patient_id,doctor_user_id,starts_at,ends_at,status,created_at) VALUES (${q(id)},${q(clinic.org)},${q(p)},${q(owner)},${q(date+" "+time)},(${q(date+" "+time)}::timestamp+interval '15 minutes'),'Booked',${q(date+" 08:00:00")})`);
 return id;
}
async function visit(name,p){
 p=p||await patient(name);
 const minutes=9*60+visitCount++*15, time=String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0")+":00";
 const appt=await appointment(p,time), id=ok(await clinic.api.action("visit.start",{appointmentId:appt})).id;
 const opened=(await clinic.api.state()).visits.find(v=>v.visitId===id);
 return {id,p,appt,revision:opened.revision||1};
}
const savedVisit=async(id)=>(await clinic.api.state()).visits.find(v=>v.visitId===id);
async function open(page,path,api=clinic.api){
 await page.context().addCookies((await api.context.storageState()).cookies);
 await page.goto(`${baseURL}/#/${path}`);
 await page.reload();
}
async function hours(day){
 const weekday=Number(sql(`SELECT extract(isodow FROM DATE ${q(day)})`));
 ok(await clinic.api.action("schedule.save",{doctorUserId:(await clinic.api.state()).user.userId,weekday,opensAt:"09:00",closesAt:"13:00",slotMinutes:15}));
}

test("stale API consultation saves cannot erase a newer diagnosis or complete an old revision",async()=>{
 const v=await visit("QA versioned consultation");
 const payload={visitId:v.id,revision:v.revision,complaints:"QA complaint",diagnosis:"QA current diagnosis",plan:"QA current advice",complete:false};
 const key=crypto.randomUUID();
 ok(await clinic.api.action("visit.save",payload,key));
 expect((await clinic.api.action("visit.save",payload,key)).replayed).toBe(true);
 denied(await clinic.api.action("visit.save",{...payload,diagnosis:"",plan:""}));
 denied(await clinic.api.action("visit.save",{...payload,complete:true}));
 denied(await clinic.api.action("visit.save",{visitId:v.id,complaints:"No revision",diagnosis:"Do not overwrite"}));
 let current=await savedVisit(v.id);
 expect(current).toMatchObject({diagnosis:"QA current diagnosis",plan:"QA current advice",status:"In progress",revision:2});
 const racing=await Promise.all([
  clinic.api.action("visit.save",{...payload,revision:current.revision,diagnosis:"QA concurrent A"}),
  clinic.api.action("visit.save",{...payload,revision:current.revision,diagnosis:"QA concurrent B"})
 ]);
 expect(racing.filter(r=>r.ok)).toHaveLength(1);
 current=await savedVisit(v.id);expect(current.revision).toBe(3);
 ok(await clinic.api.action("visit.save",{...payload,revision:current.revision,diagnosis:current.diagnosis,complete:true}));
 denied(await clinic.api.action("visit.save",{...payload,revision:4}));
 expect((await savedVisit(v.id)).status).toBe("Completed");
});

test("a stale clinical drawer keeps typed notes and reports a conflict",async({page})=>{
 const v=await visit("QA two clinical editors");
 await open(page,`patients/${v.p}/history`);
 await page.getByRole("button",{name:"Open consultation",exact:true}).click();
 await page.getByLabel("Presenting complaints",{exact:true}).fill("QA locally typed complaint");
 await page.getByLabel("Plan & advice",{exact:true}).fill("QA unsaved local advice");
 ok(await clinic.api.action("visit.save",{visitId:v.id,revision:v.revision,complaints:"QA colleague complaint",diagnosis:"QA colleague diagnosis",plan:"QA colleague advice",complete:false}));
 await page.getByRole("button",{name:"Save draft",exact:true}).click();
 await expect(page.getByRole("dialog")).toBeVisible();
 await expect(page.getByRole("alert")).toContainText("changed");
 await expect(page.getByLabel("Plan & advice",{exact:true})).toHaveValue("QA unsaved local advice");
 expect((await savedVisit(v.id)).diagnosis).toBe("QA colleague diagnosis");
 await page.screenshot({path:"output/qa/clinical-conflict-kept-notes.png",fullPage:true});
 await page.getByRole("button",{name:"Close dialog",exact:true}).click();
});

test("a second check-in cannot replace an active booking link, and walk-ins can link their first booking",async()=>{
 const p=await patient("QA protected queue booking"), first=await appointment(p), second=await appointment(p,"12:00:00");
 ok(await clinic.api.action("appointment.status",{appointmentId:first,status:"Checked in"}));
 const token=(await clinic.api.state()).queue.find(e=>e.patientId===p);
 denied(await clinic.api.action("appointment.status",{appointmentId:second,status:"Checked in"}));
 denied(await clinic.api.action("queue.join",{patientId:p,arrivalType:"Walk-in"}));
 ok(await clinic.api.action("appointment.status",{appointmentId:second,status:"Cancelled"}));
 let state=await clinic.api.state();
 expect(state.queue.find(e=>e.queueEntryId===token.queueEntryId)).toMatchObject({appointmentId:first,status:"Waiting",arrivedAt:token.arrivedAt});
 ok(await clinic.api.action("queue.callNext",{queueDate:date}));
 denied(await clinic.api.action("queue.join",{patientId:p,arrivalType:"Appointment",appointmentId:second}));
 ok(await clinic.api.action("queue.skip",{queueEntryId:token.queueEntryId}));
 const walk=await patient("QA walk-in promotion"), booking=await appointment(walk,"12:30:00");
 const id=ok(await clinic.api.action("queue.join",{patientId:walk})).id;
 expect(ok(await clinic.api.action("queue.join",{patientId:walk,arrivalType:"Appointment",appointmentId:booking})).id).toBe(id);
 state=await clinic.api.state();expect(state.queue.find(e=>e.queueEntryId===id).appointmentId).toBe(booking);
 ok(await clinic.api.action("queue.cancel",{queueEntryId:id}));
});

test("a saved follow-up-only draft shows the date in clinical history",async({page})=>{
 const v=await visit("QA visible clinical follow-up"), follow=nextDate(7);
 ok(await clinic.api.action("visit.save",{visitId:v.id,revision:v.revision,followUp:follow,complete:false}));
 await open(page,`patients/${v.p}/history`);
 await expect(page.locator(".visit-card").getByText("Follow-up",{exact:true})).toBeVisible();
 await expect(page.locator(".visit-card")).not.toContainText("Clinical notes have not been saved yet");
 await page.screenshot({path:"output/qa/clinical-followup-visible.png",fullPage:true});
});

test("Not here skips the called token without counting it as completed",async({page})=>{
 const a=await patient("QA absent queued patient"), b=await patient("QA next queued patient");
 const first=ok(await clinic.api.action("queue.join",{patientId:a})).id, second=ok(await clinic.api.action("queue.join",{patientId:b})).id;
 ok(await clinic.api.action("queue.callNext",{queueDate:date}));
 const before=(await clinic.api.state()).queueSummary.completed;
 await open(page,"queue");
 await page.locator("#queue-current").getByRole("button",{name:"Not here",exact:true}).click();
 await expect(page.locator("#toast")).toContainText("skipped");
 let state=await clinic.api.state();expect(state.queue.find(e=>e.queueEntryId===first).status).toBe("Skipped");expect(state.queueSummary.completed).toBe(before);
 await page.getByRole("button",{name:"Call next",exact:true}).click();
 await expect(page.locator("#queue-current")).toContainText("QA next queued patient");
 await page.screenshot({path:"output/qa/queue-not-here.png",fullPage:true});
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator("#queue-current").getByRole("button",{name:"Done",exact:true}).click();
 await expect(page.locator("#queue-current").getByRole("button",{name:"Done",exact:true})).toHaveCount(0);
 expect((await clinic.api.state()).queue.find(e=>e.queueEntryId===second).status).toBe("Completed");
});

test("reception books deduplicated clinical follow-ups without reading notes, and rescheduling preserves the source date",async({page})=>{
 const v=await visit("QA clinical follow-up booking"), follow=nextDate(9), moved=nextDate(10);
 ok(await clinic.api.action("visit.save",{visitId:v.id,revision:v.revision,complaints:"QA PRIVATE complaint",diagnosis:"QA PRIVATE diagnosis",plan:"QA PRIVATE advice",followUp:follow,complete:true}));
 const duplicate=await visit("QA duplicate date",v.p);
 ok(await clinic.api.action("visit.save",{visitId:duplicate.id,revision:duplicate.revision,followUp:follow,complete:false}));
 const original=await savedVisit(v.id);
 let state=await clinic.api.state();expect(state.followUps.filter(f=>f.patientId===v.p&&f.date===follow)).toHaveLength(1);
 const pending=state.followUps.find(f=>f.patientId===v.p&&f.date===follow);
 const username=prefix+"-reception";
 ok(await clinic.api.action("staff.create",{username,password,displayName:"QA follow-up receptionist",role:"RECEPTION"}));
 const reception=await client(username), desk=await reception.state();
 expect(desk.visits).toEqual([]);expect(desk.amendments).toEqual([]);expect(JSON.stringify(desk.followUps)).not.toContain("PRIVATE");
 const presented=desk.followUps.find(f=>f.followUpId===pending.followUpId);
 expect(Object.keys(presented).sort()).toEqual(["date","doctorUserId","followUpId","patientId","reason","status"].sort());
 await hours(follow);await hours(moved);
 await open(page,"appointments",reception);
 await page.getByLabel("Date",{exact:true}).fill(follow);
 await page.locator("tr").filter({hasText:"QA clinical follow-up booking"}).getByRole("button",{name:"Set time",exact:true}).click();
 await page.getByRole("button",{name:"Confirm appointment",exact:true}).click();
 await expect(page.getByRole("dialog")).toHaveCount(0);
 state=await clinic.api.state();const booking=state.appointments.find(a=>a.patientId===v.p&&clinicDay(a.startsAt)===follow);
 expect(booking).toBeTruthy();expect(state.followUps.some(f=>f.patientId===v.p&&f.date===follow)).toBe(false);
 denied(await reception.action("appointment.book",{patientId:v.p,doctorUserId:state.user.userId,startsAt:follow+"T10:00",followUpId:pending.followUpId,followUpDate:follow}));
 const owner=state.user.userId;
 ok(await reception.action("appointment.reschedule",{appointmentId:booking.appointmentId,patientId:v.p,doctorUserId:owner,startsAt:moved+"T09:00"}));
 expect((await clinic.api.state()).followUps.some(f=>f.patientId===v.p&&f.date===follow)).toBe(false);
 expect(await savedVisit(v.id)).toEqual(original);
 ok(await reception.action("appointment.status",{appointmentId:booking.appointmentId,status:"Cancelled"}));
 expect((await clinic.api.state()).followUps.filter(f=>f.patientId===v.p&&f.date===follow)).toHaveLength(1);
 const bill=ok(await clinic.api.action("invoice.checkout",{patientId:v.p,lines:[{description:"QA charge",quantity:1,unitPrice:10}],nextAppointment:{date:follow},payments:[]}));
 state=await clinic.api.state();expect(state.followUps.filter(f=>f.patientId===v.p&&f.date===follow)).toHaveLength(1);
 const merged=state.followUps.find(f=>f.patientId===v.p&&f.date===follow);
 const booked=ok(await reception.action("appointment.book",{patientId:v.p,doctorUserId:owner,startsAt:follow+"T09:00",followUpId:merged.followUpId,followUpDate:follow}));
 state=await clinic.api.state();expect(state.followUps.some(f=>f.patientId===v.p&&f.date===follow)).toBe(false);
 expect(state.invoices.find(i=>i.invoiceId===bill.id).nextAppointmentId).toBe(booked.id);
 await open(page,"appointments",reception);await page.getByLabel("Date",{exact:true}).fill(follow);
 await page.screenshot({path:"output/qa/clinical-followup-booked.png",fullPage:true});
});

test("clinical follow-up booking rejects stale dates, foreign patients and missing appointment grants",async()=>{
 const v=await visit("QA guarded follow-up"), follow=nextDate(12), changed=nextDate(13);
 ok(await clinic.api.action("visit.save",{visitId:v.id,revision:v.revision,followUp:follow,complete:false}));
 const note=(await clinic.api.state()).followUps.find(f=>f.patientId===v.p&&f.date===follow);
 await hours(follow);
 ok(await clinic.api.action("visit.save",{visitId:v.id,revision:(await savedVisit(v.id)).revision,followUp:changed,complete:false}));
 const owner=(await clinic.api.state()).user.userId;
 const payload={patientId:v.p,doctorUserId:owner,startsAt:follow+"T10:00",followUpId:note.followUpId,followUpDate:follow};
 denied(await clinic.api.action("appointment.book",payload));
 const foreign=await tenant("foreign");denied(await foreign.api.action("appointment.book",payload));
 const other=await patient("QA wrong patient");denied(await clinic.api.action("appointment.book",{...payload,patientId:other}));
 const username=prefix+"-viewer";
 ok(await clinic.api.action("staff.create",{username,password,displayName:"QA appointment viewer",role:"RECEPTION",permissions:["appointments.view"]}));
 const viewer=await client(username);denied(await viewer.action("appointment.book",payload));denied(await viewer.action("queue.skip",{queueEntryId:"none"}));
 expect((await clinic.api.state()).appointments.some(a=>a.patientId===v.p&&clinicDay(a.startsAt)===follow)).toBe(false);
});

test("billing and regular bookings retain clinical reminder coverage when moved",async()=>{
 const v=await visit("QA follow-up across booking flows"), follow=nextDate(15), moved=nextDate(16);
 ok(await clinic.api.action("visit.save",{visitId:v.id,revision:v.revision,complaints:"QA complaint",diagnosis:"QA diagnosis",followUp:follow,complete:true}));
 const original=await savedVisit(v.id), doctor=(await clinic.api.state()).user.userId;
 await hours(follow);await hours(moved);
 const bill=ok(await clinic.api.action("invoice.checkout",{patientId:v.p,lines:[{description:"QA linked booking charge",quantity:1,unitPrice:10}],nextAppointment:{date:follow,time:"09:00",doctorUserId:doctor},payments:[]}));
 let state=await clinic.api.state(), booking=state.invoices.find(i=>i.invoiceId===bill.id).nextAppointmentId;
 ok(await clinic.api.action("appointment.reschedule",{appointmentId:booking,patientId:v.p,doctorUserId:doctor,startsAt:moved+"T09:00"}));
 expect((await clinic.api.state()).followUps.some(f=>f.patientId===v.p&&f.date===follow)).toBe(false);
 ok(await clinic.api.action("appointment.status",{appointmentId:booking,status:"Cancelled"}));
 booking=ok(await clinic.api.action("appointment.book",{patientId:v.p,doctorUserId:doctor,startsAt:follow+"T09:00"})).id;
 // Simulate a pre-upgrade booking by clearing only this generated metadata field.
 sql(`UPDATE appointment SET follow_up_date=NULL WHERE organization_party_id=${q(clinic.org)} AND appointment_id=${q(booking)}`);
 ok(await clinic.api.action("appointment.reschedule",{appointmentId:booking,patientId:v.p,doctorUserId:doctor,startsAt:moved+"T09:00"}));
 expect((await clinic.api.state()).followUps.some(f=>f.patientId===v.p&&f.date===follow)).toBe(false);
 expect(await savedVisit(v.id)).toEqual(original);
});
