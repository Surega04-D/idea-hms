// idea HMS: a small Moqui-backed clinic workspace. All records come from the server.
import "./loading.js?v=0.2.0-r1";
import { createAuthViews } from "./auth-ui.js?v=0.2.0-r1";
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (v = "") =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icons = {
  overview:
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  patients:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18m-12 5 2 2 4-4"/>',
  history:
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  billing:
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>',
  settings:
    '<path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  back: '<path d="m12 5-7 7 7 7M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  logout:
    '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9"/>',
  clinic: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  rupee: '<path d="M6 4h12M6 8h12M7 4a5 5 0 0 1 0 10l9 7"/>',
  shield:
    '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
  print:
    '<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6zM18 12h.01"/>',
  edit: '<path d="m16 3 5 5-12 12-6 1 1-6ZM13 6l5 5"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  heart: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4m.1 3h.01"/>',
};
const icon = (name, size = 17) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.history}</svg>`;
const diamond = (cls = "") =>
  `<img class="diamond ${cls}" src="/assets/diamond.svg" alt="" width="31" height="31">`;
const brand = () =>
  `<div class="wordmark"><idea-diamond aria-hidden="true"></idea-diamond><span class="brand-name">idea<span class="brand-product">HMS</span></span></div>`;
const initials = (name) =>
  String(name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
const avatar = (name, cls = "") =>
  `<span class="avatar ${cls}">${esc(initials(name))}</span>`;
const money = (v) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(Number(v || 0));
const number = (v) => new Intl.NumberFormat("en-IN").format(v || 0);
const CLINIC_TZ = "Asia/Kolkata";
const localDate = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
const toDate = (v) => (v ? new Date(v) : null);
const day = (v) =>
  v
    ? toDate(v).toLocaleDateString("en-IN", {
        timeZone: CLINIC_TZ,
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const time = (v) =>
  v
    ? toDate(v).toLocaleTimeString("en-IN", {
        timeZone: CLINIC_TZ,
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const stamp = (v) => (v ? `${day(v)}, ${time(v)}` : "—");
const age = (birth) => {
  if (!birth) return "";
  const d = new Date(birth);
  let a = new Date().getFullYear() - d.getFullYear();
  const m = new Date().getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && new Date().getDate() < d.getDate())) a--;
  return `${a}y`;
};
const roleLabel = (role) =>
  ({
    PLATFORM_ADMIN: "SaaS administrator",
    OWNER: "Owner / Administrator",
    RECEPTION: "Reception / Cashier",
    DOCTOR: "Doctor",
  })[role] || role;
const pill = (text) =>
  `<span class="pill ${["Completed", "Paid", "Checked in", "Active"].includes(text) ? "green" : ["Booked", "Issued", "In consultation"].includes(text) ? "blue" : ["Part-paid", "Unpaid", "In progress", "Draft"].includes(text) ? "amber" : ["Cancelled", "No show", "Suspended"].includes(text) ? "red" : ""}"><span class="dot"></span>${esc(text)}</span>`;
const button = (label, action, id = "", variant = "", ico = "") =>
  `<button type="button" class="btn ${variant}" data-action="${esc(action)}" data-id="${esc(id)}">${ico ? icon(ico) : ""}${esc(label)}</button>`;
const heading = (title, subtitle, actions = "") =>
  `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div><div class="row">${actions}</div></div>`;
const empty = (title, description, actions = "", ico = "patients") =>
  `<div class="empty"><div class="empty-icon">${icon(ico, 23)}</div><h3>${esc(title)}</h3><p>${esc(description)}</p>${actions}</div>`;
const stat = (label, value, hint, ico, due = false) =>
  `<div class="stat"><div class="stat-top">${esc(label)}<span class="stat-icon">${icon(ico, 17)}</span></div><div class="value ${due ? "due" : ""}">${esc(value)}</div><div class="hint">${esc(hint)}</div></div>`;
const patientName = (p) =>
  `<div class="patient-cell">${avatar(p?.name, "tiny")}<div><strong>${esc(p?.name || "Patient")}</strong><small>${esc(p?.mrn || "")}${p?.birthDate ? ` · ${esc(age(p.birthDate))}, ${esc(p.sex)}` : ""}</small></div></div>`;
const field = (
  label,
  name,
  value = "",
  type = "text",
  extra = "",
  full = false,
) =>
  `<label class="${full ? "full" : ""}">${esc(label)}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const clinicAddress = () =>
  [state.clinic.address, state.clinic.pincode].filter(Boolean).join(" - ");
const area = (label, name, value = "", extra = "", full = true) =>
  `<label class="${full ? "full" : ""}">${esc(label)}<textarea name="${name}" ${extra}>${esc(value)}</textarea></label>`;
const select = (label, name, options, value = "", extra = "", full = false) =>
  `<label class="${full ? "full" : ""}">${esc(label)}<select name="${name}" aria-label="${esc(label)}" ${extra}>${options
    .map((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`;
    })
    .join("")}</select></label>`;
let csrf = $('meta[name="csrf-token"]')?.content || "";
let state = null;
let busy = 0;
let toastTimer;
let patientQuery = "";
let appointmentDate = localDate();
let appointmentStatus = "";
let appointmentDoctor = "";
let billingFilter = "all";
let drawerFocus;
const hasPermission = (permission) =>
  state?.user.role === "OWNER" || state?.user.permissions?.includes(permission);
const canView = (module) => hasPermission(`${module}.view`);
const canManage = (module) => hasPermission(`${module}.manage`);
const canClinical = () => canView("clinical");
const canBilling = () => canView("billing");
const accessModules = [
  [
    "overview",
    "Overview",
    "Daily clinic summary. Figures follow the other modules you can view.",
  ],
  ["patients", "Patients", "Patient directory and contact details."],
  [
    "appointments",
    "Appointments",
    "Bookings, check-in and appointment changes.",
  ],
  [
    "clinical",
    "Clinical history",
    "Consultations, treatment notes and prescriptions.",
  ],
  [
    "billing",
    "Billing & dues",
    "Bills, payments, advances and pending balances.",
  ],
];
const rolePermissions = {
  DOCTOR: [
    "overview.view",
    "patients.view",
    "appointments.view",
    "clinical.view",
    "clinical.manage",
  ],
  RECEPTION: [
    "overview.view",
    "patients.view",
    "patients.manage",
    "appointments.view",
    "appointments.manage",
    "billing.view",
    "billing.manage",
  ],
};
const homePage = () =>
  ["overview", "patients", "appointments", "history", "billing"].find((page) =>
    canView(page === "history" ? "clinical" : page),
  ) || "access";
const owner = () => state?.user.role === "OWNER";
const patient = (id) => state.patients.find((p) => p.patientId === id);
const memberName = (id) =>
  state.members.find((m) => m.userId === id)?.displayName || "Clinician";
const doctors = () =>
  state.members.filter((m) => ["OWNER", "DOCTOR"].includes(m.role));
const balance = (id) =>
  state.balances[id] || { due: 0, advance: 0, billed: 0, received: 0 };
const invoiceStatus = (inv) =>
  inv.status === "Issued"
    ? Number(inv.due) === 0
      ? "Paid"
      : Number(inv.paid) > 0
        ? "Part-paid"
        : "Unpaid"
    : inv.status;

async function api(path, body) {
  busy++;
  $("#page-progress").classList.add("busy");
  try {
    const response = await fetch(`/${path}`, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      method: body ? "POST" : "GET",
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error(
        response.status === 429
          ? "Too many sign-in attempts. Please wait a minute."
          : "The server is starting or your session expired. Refresh and try again.",
      );
    }
    if (!response.ok || !result.ok) {
      if (
        (response.status === 401 ||
          (response.status === 403 && path === "state")) &&
        path !== "login"
      ) {
        state = null;
        renderLogin(result.error);
      }
      throw new Error(result.error || "This action could not be completed.");
    }
    if (result.csrf) csrf = result.csrf;
    return result;
  } finally {
    if (--busy === 0) $("#page-progress").classList.remove("busy");
  }
}
function notify(message) {
  clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 4000);
}
async function refresh() {
  state = await api("state");
  render();
}
async function mutate(action, payload, key = crypto.randomUUID()) {
  const out = await api("action", { action, payload, requestKey: key });
  await refresh();
  return out;
}
function route() {
  return location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
}
function go(path) {
  if (location.hash === `#/${path}`) render();
  else location.hash = `/${path}`;
}
const authViews = createAuthViews({
  api,
  brand,
  icon,
  field,
  escape: esc,
  onSignedIn: async () => {
    await refresh();
    go(state.mode === "platform" ? "platform" : homePage());
  },
});
const mobileSidebar = matchMedia("(max-width: 760px)");
let mobileNavOpen = false;
let sidebarCollapsed = false;
try {
  sidebarCollapsed = localStorage.getItem("idea.sidebarCollapsed") === "1";
} catch {}
function applySidebarState() {
  const mobile = mobileSidebar.matches;
  document.documentElement.classList.toggle(
    "sidebar-collapsed",
    Boolean(state) && !mobile && sidebarCollapsed,
  );
  document.body.classList.toggle(
    "mobile-navigation-open",
    Boolean(state) && mobile && mobileNavOpen,
  );
  const sidebar = $(".sidebar");
  if (!sidebar) return;
  sidebar.classList.toggle("open", mobile && mobileNavOpen);
  sidebar.inert = mobile && !mobileNavOpen;
  sidebar.setAttribute("aria-hidden", String(mobile && !mobileNavOpen));
  $(".sidebar-scrim")?.classList.toggle("active", mobile && mobileNavOpen);
  $$('[data-action="sidebar-toggle"]').forEach((button) => {
    button.setAttribute(
      "aria-expanded",
      String(mobile ? mobileNavOpen : !sidebarCollapsed),
    );
    if (button.classList.contains("desktop-menu")) {
      const label = sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar";
      button.setAttribute("aria-label", label);
      button.title = label;
    }
  });
}
function closeNavigation() {
  mobileNavOpen = false;
  applySidebarState();
}
mobileSidebar.addEventListener("change", () => {
  mobileNavOpen = false;
  applySidebarState();
});
function layout(body, active) {
  document.body.classList.remove("auth-page");
  const platform = state.mode === "platform";
  const home = platform ? "platform" : homePage();
  const links = platform
    ? [
        ["platform", "Overview", "overview"],
        ["tenants", "Clinics", "clinic"],
      ]
    : [
        ...(canView("overview") ? [["overview", "Overview", "overview"]] : []),
        ...(canView("patients") ? [["patients", "Patients", "patients"]] : []),
        ...(canView("appointments")
          ? [["appointments", "Appointments", "calendar"]]
          : []),
        ...(canClinical() ? [["history", "Clinical history", "history"]] : []),
        ...(canBilling() ? [["billing", "Billing & dues", "billing"]] : []),
      ];
  document.title = `${platform ? "SaaS admin" : state.clinic.name} · idea HMS`;
  $("#app").innerHTML =
    `<button class="sidebar-scrim" data-action="close-navigation" tabindex="-1" aria-label="Close navigation"></button>
    <aside class="sidebar" id="clinic-sidebar" aria-label="Workspace navigation">
      <a class="brand" href="#/${home}" aria-label="idea HMS overview">${brand()}<p class="powered">IDEASTONE TECHNOLOGIES</p></a>
      <button class="btn ghost icon sidebar-close" data-action="close-navigation" aria-label="Close navigation">${icon("close", 17)}</button>
      <div class="nav-heading">${platform ? "SaaS administration" : "Clinic workspace"}</div>
      <nav aria-label="Main navigation">${links.map(([id, label, ico]) => `<a class="nav-link ${id === active ? "active" : ""}" href="#/${id}" title="${label}" aria-label="${label}" ${id === active ? 'aria-current="page"' : ""}>${icon(ico)}<span class="nav-label">${label}</span>${id === "appointments" ? `<span class="count">${state.appointments.filter((a) => localDate(toDate(a.startsAt)) === localDate() && !["Cancelled", "No show", "Completed"].includes(a.status)).length}</span>` : ""}</a>`).join("")}</nav>
      <div class="sidebar-bottom">${!platform && owner() ? `<div class="nav-heading">Administration</div><a href="#/settings" class="nav-link ${active === "settings" ? "active" : ""}" title="Clinic settings" aria-label="Clinic settings">${icon("settings")}<span class="nav-label">Clinic settings</span></a>` : ""}
      ${state.user.isPlatformAdmin ? button(platform ? "Internal workspace" : "SaaS admin", "workspace-switch", platform ? "clinic" : "platform", "small ghost platform-return", platform ? "clinic" : "overview") : ""}
      <div class="sidebar-footnote">A simpler day at your clinic.<br><span class="small">idea HMS · v0.2.0</span></div>
      <div class="user-menu"><button class="account-menu" data-action="change-password" aria-label="Change password" title="${esc(state.user.name)} · Change password">${avatar(state.user.name, "tiny")}<span class="account-copy"><strong>${esc(state.user.name)}</strong><small>${esc(roleLabel(state.user.role))}</small></span></button><button class="btn ghost icon" data-action="logout" aria-label="Sign out" title="Sign out">${icon("logout", 15)}</button></div></div>
    </aside>
    <main class="app-shell"><header class="topbar">
      <button class="btn ghost icon mobile-menu" data-action="sidebar-toggle" aria-label="Toggle navigation" aria-controls="clinic-sidebar">${icon("menu")}</button>
      <button class="btn ghost icon desktop-menu" data-action="sidebar-toggle" aria-label="Collapse sidebar" aria-controls="clinic-sidebar">${icon("panel", 17)}</button>
      <span class="top-divider"></span><a class="clinic-switcher" href="#/${home}">${icon(platform ? "shield" : "clinic", 18)}${esc(state.clinic.name)}${icon("down", 13)}</a>
      ${!platform && canView("patients") ? `<button class="global-search" data-action="search" aria-label="Search patients">${icon("search", 15)}<span>Search patients…</span><kbd>Ctrl K</kbd></button>` : '<span class="spacer"></span>'}
      <span class="today">${day(new Date())}</span>${avatar(state.user.name, "tiny")}
    </header><div class="content">${body}</div></main>`;
  applySidebarState();
}
function platformPage(page = "platform") {
  const tenants = state.tenants || [];
  const totalStaff = tenants.reduce(
    (total, t) => total + Number(t.staffCount),
    0,
  );
  const table = tenants.length
    ? `<div class="table-wrap"><table><thead><tr><th>Clinic / workspace</th><th>Owner email</th><th>Created</th><th>Staff</th><th>Status</th><th class="right">Actions</th></tr></thead><tbody>${tenants.map((t) => `<tr><td><div class="tenant-name">${esc(t.name)}</div><div class="tenant-meta">${esc(t.workspaceCode)}</div></td><td>${esc(t.ownerEmail)}</td><td>${day(t.createdAt)}</td><td>${t.staffCount}</td><td>${pill(t.status)}</td><td class="right">${button("Details", "tenant-details", t.tenantId, "small")}${t.status === "Active" ? button("Suspend", "tenant-suspend", t.tenantId, "small ghost") : button("Reactivate", "tenant-activate", t.tenantId, "small primary")}</td></tr>`).join("")}</tbody></table></div>`
    : empty(
        "Your first clinic starts here",
        "Share the create-account link with a clinic owner. Their own workspace and owner account are created together.",
        button("Get signup link", "signup-link", "", "primary", "plus"),
        "clinic",
      );
  layout(
    `${heading(page === "tenants" ? "Clinics" : "SaaS overview", "Manage tenant clinics and their workspace access.", button("Signup link", "signup-link", "", "primary", "plus"))}
    ${page !== "tenants" ? `<div class="stats">${stat("Registered clinics", tenants.length, "Independent clinic workspaces", "clinic")}${stat("Active clinics", tenants.filter((t) => t.status === "Active").length, "Open to their own staff", "check")}${stat("Suspended clinics", tenants.filter((t) => t.status === "Suspended").length, "Workspace access paused", "shield")}${stat("Clinic staff", totalStaff, "Owners and their clinic teams", "patients")}</div><div class="platform-banner"><div><h2>One platform. Independent clinics.</h2><p>Each owner manages their staff, appointments, patient histories and billing within their own workspace.</p></div>${pill("SaaS administrator")}</div>` : ""}
    <section class="card"><div class="card-head"><h2>Tenant clinics</h2><span class="muted small">${tenants.length} clinics</span></div>${table}<div class="table-footer"><span>Account details and access controls</span><span>Clinical records remain inside each clinic</span></div></section>`,
    page,
  );
}

function appointmentTable(list, compact = false) {
  if (!list.length)
    return empty(
      "No appointments here yet",
      compact
        ? "Your appointments for today will appear here."
        : "Choose a date or book a new appointment to get started.",
      canManage("appointments")
        ? button("Book appointment", "book", "", "primary", "plus")
        : "",
      "calendar",
    );
  return `<div class="table-wrap"><table><thead><tr><th>Patient</th><th>Time</th>${compact ? "" : "<th>Doctor</th>"}<th>Status</th><th class="right">Actions</th></tr></thead><tbody>${list
    .sort((a, b) => toDate(a.startsAt) - toDate(b.startsAt))
    .map(
      (a) =>
        `<tr><td><a href="#/patients/${esc(a.patientId)}/appointments">${patientName(patient(a.patientId))}</a></td><td><span class="strong">${esc(time(a.startsAt))}</span><div class="muted small">${compact ? "" : esc(day(a.startsAt))}</div></td>${compact ? "" : `<td>${esc(memberName(a.doctorUserId))}</td>`}<td>${pill(a.status)}</td><td class="right"><div class="row justify-end">${canManage("appointments") && a.status === "Booked" ? button("Check in", "checkin", a.appointmentId, "small") : ""}${canManage("clinical") && (owner() || state.user.role !== "DOCTOR" || a.doctorUserId === state.user.userId) && ["Booked", "Checked in", "In consultation"].includes(a.status) ? button(a.status === "In consultation" ? "Open visit" : "Start visit", "visit-start", a.appointmentId, "small primary") : ""}${canManage("appointments") && a.status === "Booked" ? button("Reschedule", "reschedule", a.appointmentId, "small ghost") : ""}${canManage("appointments") && ["Booked", "Checked in"].includes(a.status) ? button("Cancel", "appointment-cancel", a.appointmentId, "small ghost") : ""}${canManage("appointments") && a.status === "Booked" ? button("No show", "no-show", a.appointmentId, "small ghost") : ""}${canClinical() && !["Booked", "Checked in", "In consultation"].includes(a.status) ? `<a class="text-btn" href="#/patients/${esc(a.patientId)}/history">Open patient ${icon("chevron", 12)}</a>` : ""}</div></td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}
function overview() {
  const today = state.appointments.filter(
    (a) => localDate(toDate(a.startsAt)) === localDate(),
  );
  const completed = today.filter((a) => a.status === "Completed").length;
  const due = Object.values(state.balances).reduce(
    (s, b) => s + Number(b.due),
    0,
  );
  const received = state.receipts
    .filter((r) => localDate(toDate(r.createdAt)) === localDate())
    .reduce((s, r) => s + Number(r.amount), 0);
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const quick = (label, desc, ico, action) =>
    `<a class="quick-action" href="#" data-action="${action}"><span class="action-icon">${icon(ico)}</span><div><strong>${label}</strong><small>${desc}</small></div>${icon("chevron", 14)}</a>`;
  const hasDoctor = state.members.some((m) => m.role === "DOCTOR");
  layout(
    `${heading("Overview", "A clear view of your clinic, all in one place.", canManage("appointments") ? button("Book appointment", "book", "", "primary", "plus") : "")}
    <section class="welcome"><div><div class="eyebrow">YOUR CLINIC, CONNECTED</div><h2>${greeting}, ${esc(state.user.name.split(" ")[0])}.</h2><p>Patients, appointments, care and billing.<br>Everything you need for the day ahead.</p></div><idea-diamond class="diamond-art" aria-hidden="true"></idea-diamond></section>
    <div class="stats">${canView("appointments") ? stat("Today's appointments", number(today.filter((a) => !["Cancelled", "No show"].includes(a.status)).length), `${completed} consultations completed`, "calendar") : ""}${canView("patients") ? stat("Registered patients", number(state.patients.length), "One record, a complete care history", "patients") : ""}${canBilling() ? stat("Payments today", money(received), "Receipts collected today", "billing") + stat("Outstanding dues", money(due), "Unpaid amounts on issued bills", "rupee", due > 0) : canClinical() ? stat("Completed visits", number(state.visits.filter((v) => v.status === "Completed").length), "Saved in patient history", "history") : ""}</div>
    <div class="grid-main">${canView("appointments") ? `<section class="card"><div class="card-head"><h2>Today's appointments <span class="pill">${today.length}</span></h2><a href="#/appointments" class="text-btn small">View all ${icon("chevron", 12)}</a></div>${appointmentTable(today, true)}</section>` : `<section class="card"><div class="card-body"><h2>Your clinic workspace</h2><p class="muted mt">Use the modules assigned by your clinic owner from the sidebar.</p></div></section>`}<div class="stack side-stack"><section class="card"><div class="card-head"><h2>Quick actions</h2>${icon("plus", 15)}</div><div class="card-body">${canManage("patients") ? quick("Register patient", "Create a patient record", "patients", "patient-new") : ""}${canManage("appointments") ? quick("Book appointment", "Find a time with your doctor", "calendar", "book") : ""}${canManage("billing") ? quick("Create a bill", "Bill items, payments and dues", "billing", "invoice-new") : ""}${canClinical() ? quick("Patient history", "Find a previous consultation", "history", "open-history") : ""}</div></section>${owner() ? `<section class="card"><div class="card-head"><h2>Get your clinic ready</h2><span class="pill blue">${[state.clinic.name !== "Your clinic", hasDoctor, state.schedules.length > 0].filter(Boolean).length}/3</span></div><div class="card-body"><a href="#/settings" class="setup-step"><span class="step-num">1</span><div>Set up your clinic<p>Name and contact details for bills.</p></div></a><a href="#/settings" class="setup-step"><span class="step-num">2</span><div>Add your team<p>Choose roles and module permissions.</p></div></a><a href="#/settings" class="setup-step"><span class="step-num">3</span><div>Set doctor availability<p>Choose working hours and slot length.</p></div></a></div></section>` : `<div class="info-box">${icon("shield", 15)} Your owner controls which modules you can view and manage.</div>`}</div></div>`,
    "overview",
  );
}
function patientsPage(historyOnly = false) {
  const list = state.patients.filter((p) =>
    `${p.name} ${p.phone} ${p.mrn}`
      .toLowerCase()
      .includes(patientQuery.toLowerCase()),
  );
  layout(
    `${heading(historyOnly ? "Clinical history" : "Patients", historyOnly ? "Every consultation, connected to the patient." : "One patient record for appointments, care and billing.", !historyOnly && canManage("patients") ? button("Register patient", "patient-new", "", "primary", "plus") : "")}<section class="card"><div class="toolbar"><div class="search-input">${icon("search", 15)}<input id="patient-search" type="search" placeholder="Search name, phone or patient ID" value="${esc(patientQuery)}" aria-label="Search patient records"></div><span class="spacer"></span><span class="muted small">${list.length} patients</span></div><div id="patient-results">${patientRows(list, historyOnly)}</div><div class="table-footer"><span>Your clinic's patient directory</span><span>Patient records are shared across visits</span></div></section>`,
    historyOnly ? "history" : "patients",
  );
}
function patientRows(list, historyOnly) {
  if (!list.length)
    return empty(
      patientQuery ? "No matching patients" : "Start with your first patient",
      patientQuery
        ? "Try another name, phone number or patient ID."
        : "Register a patient once. Book visits, record care and handle bills from their profile.",
      canManage("patients")
        ? button("Register patient", "patient-new", "", "primary", "plus")
        : "",
    );
  return `<div class="table-wrap"><table><thead><tr><th>Patient</th><th>Phone</th>${historyOnly || canView("appointments") ? `<th>Last ${historyOnly ? "consultation" : "appointment"}</th>` : ""}${canBilling() ? '<th class="right">Amount due</th>' : ""}<th class="right">Actions</th></tr></thead><tbody>${[
    ...list,
  ]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => {
      const last = (historyOnly ? state.visits : state.appointments)
        .filter((a) => a.patientId === p.patientId)
        .sort(
          (a, b) =>
            toDate(b.startedAt || b.startsAt) -
            toDate(a.startedAt || a.startsAt),
        )[0];
      return `<tr><td><a href="#/patients/${p.patientId}/${historyOnly ? "history" : "profile"}">${patientName(p)}</a></td><td>${esc(p.phone)}</td>${historyOnly || canView("appointments") ? `<td>${last ? esc(day(last.startedAt || last.startsAt)) : '<span class="muted">No visits yet</span>'}</td>` : ""}${canBilling() ? `<td class="right mono">${money(balance(p.patientId).due)}</td>` : ""}<td class="right">${canManage("appointments") && !historyOnly ? button("Book", "book", p.patientId, "small", "calendar") : ""} <a class="text-btn" href="#/patients/${p.patientId}/${historyOnly ? "history" : "profile"}">${historyOnly ? "View history" : "Open patient"} ${icon("chevron", 12)}</a></td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}
function appointmentsPage() {
  let list = state.appointments.filter(
    (a) =>
      !appointmentDate || localDate(toDate(a.startsAt)) === appointmentDate,
  );
  if (appointmentStatus)
    list = list.filter((a) => a.status === appointmentStatus);
  if (appointmentDoctor)
    list = list.filter((a) => a.doctorUserId === appointmentDoctor);
  layout(
    `${heading("Appointments", "Book, check in and start a consultation from one place.", canManage("appointments") ? button("Book appointment", "book", "", "primary", "plus") : "")}<section class="card"><div class="toolbar">${field("Date", "filter-date", appointmentDate, "date", 'id="appointment-date"')}${select("Doctor", "filter-doctor", [["", "All doctors"], ...doctors().map((d) => [d.userId, d.displayName])], appointmentDoctor, 'id="appointment-doctor"')}${select("Status", "filter-status", [["", "All statuses"], "Booked", "Checked in", "In consultation", "Completed", "Cancelled", "No show"], appointmentStatus, 'id="appointment-status"')}<span class="spacer"></span>${button("Today", "today", "", "small ghost", "calendar")}</div>${appointmentTable(list)}<div class="table-footer"><span>${list.length} appointments</span><span>Set availability in Clinic settings</span></div></section>`,
    "appointments",
  );
}
function invoiceTable(list, showPatient = true) {
  if (!list.length)
    return empty(
      "No bills here yet",
      "Create a draft bill, review the items, then issue it to collect payment.",
      canManage("billing")
        ? button("Create bill", "invoice-new", "", "primary", "plus")
        : "",
      "billing",
    );
  return `<div class="table-wrap"><table><thead><tr><th>Bill number</th>${showPatient ? "<th>Patient</th>" : ""}<th>Date</th><th>Status</th><th class="right">Total</th><th class="right">Due</th><th class="right">Actions</th></tr></thead><tbody>${[
    ...list,
  ]
    .sort((a, b) => toDate(b.createdAt) - toDate(a.createdAt))
    .map(
      (inv) =>
        `<tr><td><button class="text-btn" data-action="invoice-view" data-id="${inv.invoiceId}">${esc(inv.invoiceNumber || "Draft bill")}</button></td>${showPatient ? `<td><a href="#/patients/${inv.patientId}/billing">${patientName(patient(inv.patientId))}</a></td>` : ""}<td>${esc(day(inv.issuedAt || inv.createdAt))}</td><td>${pill(invoiceStatus(inv))}</td><td class="right mono">${money(inv.total)}</td><td class="right mono">${inv.status === "Issued" ? money(inv.due) : "—"}</td><td class="right">${inv.status === "Draft" && canManage("billing") ? button("Review & issue", "invoice-view", inv.invoiceId, "small primary") : canManage("billing") && inv.status === "Issued" && Number(inv.due) > 0 ? button("Collect payment", "payment", inv.invoiceId, "small primary") : button("View bill", "invoice-view", inv.invoiceId, "small")}</td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}
function billingPage() {
  if (!canBilling()) return go("overview");
  const totals = Object.values(state.balances).reduce(
    (s, b) => ({
      due: s.due + Number(b.due),
      advance: s.advance + Number(b.advance),
      received: s.received + Number(b.received),
      billed: s.billed + Number(b.billed),
    }),
    { due: 0, advance: 0, received: 0, billed: 0 },
  );
  let list = state.invoices;
  if (billingFilter === "due")
    list = list.filter((i) => i.status === "Issued" && Number(i.due) > 0);
  if (billingFilter === "draft")
    list = list.filter((i) => i.status === "Draft");
  layout(
    `${heading("Billing & dues", "Clear bills, recorded payments and a balance for every patient.", canManage("billing") ? button("Record advance", "advance-new", "", "", "plus") + button("Create bill", "invoice-new", "", "primary", "plus") : "")}<div class="stats">${stat("Issued bills", money(totals.billed), "Total of active issued bills", "history")}${stat("Net payments", money(totals.received), "Receipts less recorded refunds", "billing")}${stat("Outstanding dues", money(totals.due), "Still to be collected", "rupee", totals.due > 0)}${stat("Available advances", money(totals.advance), "Patient credit available to apply", "patients")}</div><section class="card"><div class="toolbar"><div class="row">${button("All bills", "bill-filter", "all", `small ${billingFilter === "all" ? "primary" : ""}`)}${button("Unpaid / part-paid", "bill-filter", "due", `small ${billingFilter === "due" ? "primary" : ""}`)}${button("Drafts", "bill-filter", "draft", `small ${billingFilter === "draft" ? "primary" : ""}`)}</div><span class="spacer"></span><span class="muted small">${list.length} bills</span></div>${invoiceTable(list)}<div class="table-footer"><span>Drafts do not add to patient dues</span><span>Payments and advances stay in the patient ledger</span></div></section>`,
    "billing",
  );
}
function patientPage(id, tab = "profile") {
  const p = patient(id);
  if (!p) {
    layout(
      empty(
        "Patient not found",
        "Choose a patient from your clinic directory.",
        `<a class="btn primary" href="#/patients">Back to patients</a>`,
      ),
      "patients",
    );
    return;
  }
  const b = balance(id);
  const visits = state.visits.filter((v) => v.patientId === id);
  const bills = state.invoices.filter((i) => i.patientId === id);
  const tabs = [
    ["profile", "Patient details"],
    ...(canView("appointments") ? [["appointments", "Appointments"]] : []),
    ...(canClinical() ? [["history", "Visits & clinical history"]] : []),
    ...(canBilling() ? [["billing", "Bills & balance"]] : []),
  ];
  if (!tabs.some(([t]) => t === tab)) tab = "profile";
  let body = "";
  if (tab === "profile") {
    const next = state.appointments
      .filter(
        (a) =>
          a.patientId === id &&
          ["Booked", "Checked in"].includes(a.status) &&
          toDate(a.startsAt) >= new Date(),
      )
      .sort((a, b) => toDate(a.startsAt) - toDate(b.startsAt))[0];
    body = `<div class="grid-main"><section class="card"><div class="card-head"><h2>Patient details</h2>${canManage("patients") ? button("Edit details", "patient-edit", id, "small ghost", "edit") : ""}</div><div class="card-body"><dl class="detail-grid"><div class="detail"><dt>Full name</dt><dd>${esc(p.name)}</dd></div><div class="detail"><dt>Patient ID</dt><dd>${esc(p.mrn)}</dd></div><div class="detail"><dt>Date of birth</dt><dd>${esc(day(p.birthDate))} · ${esc(age(p.birthDate))}</dd></div><div class="detail"><dt>Sex</dt><dd>${esc(p.sex)}</dd></div><div class="detail"><dt>Phone number</dt><dd>${esc(p.phone)}</dd></div><div class="detail"><dt>Registered on</dt><dd>${esc(day(p.createdAt))}</dd></div><div class="detail"><dt>Address</dt><dd>${esc(p.address || "Not recorded")}</dd></div></dl></div></section><div class="stack">${canView("appointments") ? `<section class="card"><div class="card-head"><h2>Next appointment</h2>${icon("calendar", 16)}</div><div class="card-body">${next ? `<div class="strong">${esc(day(next.startsAt))} · ${esc(time(next.startsAt))}</div><p class="muted small mt">${esc(memberName(next.doctorUserId))}</p><div class="mt">${pill(next.status)}</div>` : `<p class="muted small mb">No upcoming appointment.</p>${canManage("appointments") ? button("Book appointment", "book", id, "small primary", "plus") : ""}`}</div></section>` : ""}<div class="info-box">${icon("shield", 15)} One patient record connects appointments, consultation history and billing.</div></div></div>`;
  } else if (tab === "appointments")
    body = `<section class="card"><div class="card-head"><h2>Appointment history</h2>${canManage("appointments") ? button("Book appointment", "book", id, "small primary", "plus") : ""}</div>${appointmentTable(state.appointments.filter((a) => a.patientId === id))}</section>`;
  else if (tab === "history")
    body = visits.length
      ? `<div class="timeline">${[...visits]
          .sort((a, b) => toDate(b.startedAt) - toDate(a.startedAt))
          .map((v) => visitCard(v))
          .join("")}</div>`
      : `<section class="card">${empty("A care history starts with a visit", "Book an appointment, then choose Start visit on the appointment date. Completed consultations appear here.", canManage("appointments") ? button("Book appointment", "book", id, "primary", "plus") : canView("appointments") ? `<a class="btn primary" href="#/appointments">Open appointments</a>` : "", "history")}</section>`;
  else if (tab === "billing")
    body = `<section class="card mb"><div class="card-head"><h2>Patient bills</h2>${canManage("billing") ? button("Create bill", "invoice-new", id, "small primary", "plus") : ""}</div>${invoiceTable(bills, false)}</section><section class="card"><div class="card-head"><h2>Receipts & refunds</h2><div class="row">${owner() && Number(b.advance) > 0 ? button("Refund advance", "refund", id, "small") : ""}${canManage("billing") ? button("Record advance", "advance-new", id, "small", "plus") : ""}</div></div><div class="card-body">${ledger(id)}</div></section>`;
  layout(
    `<div class="breadcrumb"><a href="#/patients">Patients</a>${icon("chevron", 11)}<span>${esc(p.name)}</span></div><section class="patient-hero">${avatar(p.name, "large")}<div><h1>${esc(p.name)}</h1><div class="meta"><span>${esc(age(p.birthDate))}, ${esc(p.sex)}</span><span>${esc(p.mrn)}</span><span>${esc(p.phone)}</span></div></div><div class="actions">${canManage("billing") ? button("Create bill", "invoice-new", id, "", "billing") : ""}${canManage("appointments") ? button("Book appointment", "book", id, "primary", "plus") : ""}</div></section>${canBilling() ? `<div class="patient-summary"><div><div class="summary-label">Amount due</div><div class="summary-value">${money(b.due)}</div></div><div><div class="summary-label">Advance available</div><div class="summary-value">${money(b.advance)}</div></div><div><div class="summary-label">Total billed</div><div class="summary-value">${money(b.billed)}</div></div><div><div class="summary-label">Net payments</div><div class="summary-value">${money(b.received)}</div></div><div class="status-note">${Number(b.due) > 0 ? "An outstanding balance is carried forward." : "The patient account is up to date."}</div></div>` : ""}<div class="tabs" role="tablist">${tabs.map(([t, l]) => `<a role="tab" aria-selected="${t === tab}" href="#/patients/${id}/${t}" class="tab ${t === tab ? "active" : ""}">${l}</a>`).join("")}</div>${body}`,
    "patients",
  );
}
function visitCard(v) {
  const fields = [
    ["Complaints", "complaints"],
    ["Diagnosis", "diagnosis"],
    ["Relevant history", "history"],
    ["Allergies", "allergies"],
    ["Vitals", "vitals"],
    ["Prescription / treatment", "prescription"],
    ["Plan & advice", "plan"],
  ].filter(([, key]) => v[key]);
  const canEdit =
    canManage("clinical") &&
    (owner() ||
      state.user.role !== "DOCTOR" ||
      v.doctorUserId === state.user.userId);
  return `<article class="visit-card"><div class="visit-head between"><div><h3>${esc(day(v.startedAt))} <span class="muted small">· ${esc(time(v.startedAt))}</span></h3><p class="muted small gap-top-5">${esc(memberName(v.doctorUserId))}</p></div><div class="row">${pill(v.status)}${canEdit ? button(v.status === "Completed" ? "Add amendment" : "Open consultation", v.status === "Completed" ? "visit-amend" : "visit-edit", v.visitId, "small", v.status === "Completed" ? "plus" : "edit") : ""}</div></div>${fields.length ? `<dl class="visit-fields">${fields.map(([label, key]) => `<div><dt>${label}</dt><dd>${esc(v[key])}</dd></div>`).join("")}${v.followUp ? `<div><dt>Follow-up</dt><dd>${esc(day(v.followUp))}</dd></div>` : ""}</dl>` : '<div class="card-body muted small">Consultation in progress. Clinical notes have not been saved yet.</div>'}${state.amendments
    .filter((a) => a.visitId === v.visitId)
    .map(
      (a) =>
        `<div class="amendment"><strong>Amendment · ${esc(stamp(a.createdAt))}</strong><br>${esc(a.note)}<br><span class="muted small">${esc(memberName(a.userId))}</span></div>`,
    )
    .join("")}</article>`;
}
function ledger(id) {
  const rows = [
    ...state.receipts
      .filter((r) => r.patientId === id)
      .map((r) => ({
        ...r,
        type: "Payment",
        number: r.receiptNumber,
        detail: [r.method, r.reference].filter(Boolean).join(" · "),
      })),
    ...state.refunds
      .filter((r) => r.patientId === id)
      .map((r) => ({
        ...r,
        type: "Refund",
        number: "Refund",
        detail: r.reason,
      })),
  ].sort((a, b) => toDate(b.createdAt) - toDate(a.createdAt));
  return rows.length
    ? rows
        .map(
          (r) =>
            `<div class="receipt-item between"><div><span class="strong">${esc(r.number)}</span> ${pill(r.type)}<p class="muted small gap-top-5">${esc(stamp(r.createdAt))} · ${esc(r.detail)}</p></div><div class="mono">${r.type === "Refund" ? "−" : ""}${money(r.amount)} ${r.type === "Payment" ? button("Receipt", "receipt-view", r.receiptId, "small ghost", "print") : ""}</div></div>`,
        )
        .join("")
    : '<p class="muted small">No payments recorded yet.</p>';
}
const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
function settingsPage() {
  if (!owner()) return go("overview");
  layout(
    `${heading("Clinic settings", "A little setup keeps the rest of your day simple.")}<div class="settings-grid"><section class="card"><div class="card-head"><h2>Clinic details</h2>${button("Edit", "clinic-edit", "", "small ghost", "edit")}</div><div class="card-body"><h2>${esc(state.clinic.name)}</h2><p class="muted small mt">${esc(state.clinic.phone || "Add your clinic phone number")}</p><p class="muted small mt">${esc(clinicAddress() || "Add an address to appear on bills")}</p>${state.clinic.clinicType ? `<p class="muted small mt">${esc(state.clinic.clinicType)}</p>` : ""}${state.clinic.gstNumber ? `<p class="muted small mt">GSTIN: ${esc(state.clinic.gstNumber)}</p>` : ""}${state.clinic.description ? `<p class="muted small mt">${esc(state.clinic.description)}</p>` : ""}<div class="info-box mt">Currency: INR (₹). Times follow Asia/Kolkata on the server. Enter your actual clinic details and service prices before using real bills.</div></div></section><section class="card"><div class="card-head"><h2>Your team</h2>${button("Add staff", "staff-new", "", "small primary", "plus")}</div><div class="card-body"><p class="muted small mb">The owner always has full access. Choose module permissions for each staff member.</p>${state.members.map((m) => `<div class="quick-action">${avatar(m.displayName, "tiny")}<div><strong>${esc(m.displayName)}</strong><small>${esc(roleLabel(m.role))}</small></div><span class="spacer"></span>${m.role !== "OWNER" ? `<div class="team-actions">${button("Edit access", "staff-access", m.userId, "small", "shield")}${button("Disable", "staff-disable", m.userId, "small ghost")}</div>` : `<span class="pill green">Full access</span>`}</div>`).join("")}</div></section><section class="card"><div class="card-head"><h2>Doctor availability</h2>${button("Add hours", "schedule-new", "", "small primary", "plus")}</div><div class="card-body">${
      state.schedules.length
        ? state.schedules
            .sort((a, b) => a.weekday - b.weekday)
            .map(
              (s) =>
                `<div class="schedule-item"><div><strong>${esc(memberName(s.doctorUserId))}</strong><div class="muted small gap-top-5">${weekdays[s.weekday - 1]} · ${esc(s.opensAt)} – ${esc(s.closesAt)}</div></div><span class="spacer"></span><span class="pill">${s.slotMinutes} min</span>${button("Edit", "schedule-edit", `${s.doctorUserId}:${s.weekday}`, "small ghost", "edit")}</div>`,
            )
            .join("")
        : empty(
            "Set your appointment hours",
            "Add working hours for each doctor. Bookings will use these slots.",
            button("Add availability", "schedule-new", "", "primary", "plus"),
            "calendar",
          )
    }</div></section><section class="card"><div class="card-head"><h2>Recent activity</h2>${icon("shield", 16)}</div><div class="card-body">${
      state.audit.length
        ? state.audit
            .slice(0, 12)
            .map(
              (a) =>
                `<div class="receipt-item"><div class="between"><span>${esc(a.action.replaceAll(".", " · "))}</span><span class="small muted">${esc(time(a.createdAt))}</span></div><p class="small muted gap-top-5">${esc(memberName(a.userId))} · ${esc(day(a.createdAt))}</p></div>`,
            )
            .join("")
        : '<p class="muted small">Clinic activity will appear here.</p>'
    }</div></section></div>`,
    "settings",
  );
}
function render() {
  if (!state) {
    mobileNavOpen = false;
    return route()[0] === "create-account" ? authViews.signUp() : renderLogin();
  }
  if (state.mode === "platform")
    return platformPage(route()[0] === "tenants" ? "tenants" : "platform");
  const [page = homePage(), id, tab] = route();
  const requested = page === "history" ? "clinical" : page;
  if (
    (page === "settings" && !owner()) ||
    (accessModules.some(([key]) => key === requested) && !canView(requested)) ||
    (page === "patients" &&
      tab &&
      ["appointments", "history", "billing"].includes(tab) &&
      !canView(tab === "history" ? "clinical" : tab))
  ) {
    return layout(
      empty(
        "Module access restricted",
        "Your clinic owner has not enabled this module for your account.",
        `<a class="btn" href="#/${homePage()}">Go to my workspace</a>`,
        "shield",
      ),
      "",
    );
  }
  if (page === "access")
    return layout(
      empty(
        "No modules assigned",
        "Ask your clinic owner to enable the modules you need. You can still change your password or sign out.",
        "",
        "shield",
      ),
      "",
    );
  if (page === "patients" && id) patientPage(id, tab);
  else if (page === "patients") patientsPage();
  else if (page === "history" && canClinical()) patientsPage(true);
  else if (page === "appointments") appointmentsPage();
  else if (page === "billing") billingPage();
  else if (page === "settings") settingsPage();
  else if (page === "overview") overview();
  else go(homePage());
}
function renderLogin(error = "") {
  mobileNavOpen = false;
  authViews.signIn(error);
}
function closeDrawer() {
  $("#overlay").innerHTML = "";
  document.body.classList.remove("dialog-open");
  drawerFocus?.focus?.();
}
function drawer(
  title,
  subtitle,
  body,
  submitLabel,
  onSubmit,
  wide = false,
  footerExtra = "",
) {
  drawerFocus = document.activeElement;
  $("#overlay").innerHTML =
    `<div class="modal-backdrop"><section class="drawer ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="drawer-title"><div class="drawer-head"><div><h2 id="drawer-title">${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="btn ghost icon" data-action="close" aria-label="Close dialog">${icon("close", 19)}</button></div>${onSubmit ? '<form id="drawer-form">' : ""}<div class="drawer-body"><div id="form-error"></div>${body}</div><div class="drawer-footer">${footerExtra}${button(onSubmit ? "Cancel" : "Close", "close")}${submitLabel ? `<button class="btn primary" ${onSubmit ? 'type="submit"' : 'type="button" data-action="print"'}>${submitLabel}</button>` : ""}</div>${onSubmit ? "</form>" : ""}</section></div>`;
  document.body.classList.add("dialog-open");
  const form = $("#drawer-form");
  const key = crypto.randomUUID();
  if (form)
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const btn = $("button[type=submit]", form);
      btn.disabled = true;
      $("#form-error").innerHTML = "";
      try {
        await onSubmit(
          Object.fromEntries(new FormData(form)),
          key,
          event.submitter,
        );
      } catch (e) {
        if ($("#form-error")) {
          $("#form-error").innerHTML =
            `<div class="form-error" role="alert">${esc(e.message)}</div>`;
          $(".drawer-body").scrollTop = 0;
        } else notify(e.message);
      } finally {
        if (btn.isConnected) btn.disabled = false;
      }
    });
  const openedDrawer = $(".drawer");
  requestAnimationFrame(() => {
    // Do not steal focus from a person (or password manager) already filling the form.
    if (
      !openedDrawer.isConnected ||
      openedDrawer.contains(document.activeElement)
    )
      return;
    (
      $("input,select,textarea", openedDrawer) ||
      $(".drawer-head button", openedDrawer)
    ).focus();
  });
}
function patientForm(id) {
  const p = id ? patient(id) : {};
  drawer(
    id ? "Edit patient" : "Register patient",
    "A single patient record for all future visits.",
    `<div class="form-grid">${field("Full name", "name", p.name, "text", 'required maxlength="200" autocomplete="name"', true)}${field("Date of birth", "birthDate", p.birthDate ? localDate(toDate(p.birthDate)) : "", "date", `required max="${localDate()}"`)}${select("Sex", "sex", [["", "Select sex"], "Female", "Male", "Other", "Unknown"], p.sex, "required")}${field("Phone number", "phone", p.phone, "tel", 'required maxlength="30" autocomplete="tel"', true)}${area("Address · optional", "address", p.address, 'maxlength="2000"')}</div><div class="info-box mt">A patient ID is assigned automatically. Search existing patients before registering to avoid duplicate records.</div>`,
    "Save patient",
    async (data, key) => {
      const out = await mutate(
        "patient.save",
        { ...data, ...(id ? { patientId: id } : {}) },
        key,
      );
      closeDrawer();
      go(`patients/${out.id}/profile`);
      notify(id ? "Patient details updated." : "Patient registered.");
    },
  );
}
function appointmentForm(patientId = "", appointmentId = "") {
  if (!state.patients.length) {
    return canManage("patients")
      ? patientForm()
      : notify(
          "Ask a staff member with patient management access to register the patient first.",
        );
  }
  const a = state.appointments.find((a) => a.appointmentId === appointmentId);
  const pId = a?.patientId || patientId;
  const min = localDate();
  const selectedDate = a
    ? localDate(toDate(a.startsAt))
    : appointmentDate || min;
  const selectedDoctor = a?.doctorUserId || doctors()[0]?.userId || "";
  const body = `<div class="form-stack">${select("Patient", "patientId", [["", "Select patient"], ...state.patients.map((p) => [p.patientId, `${p.name} · ${p.mrn} · ${p.phone}`])], pId, "required")}${select(
    "Doctor",
    "doctorUserId",
    doctors().map((d) => [d.userId, d.displayName]),
    selectedDoctor,
    'required id="booking-doctor"',
  )}${field("Appointment date", "date", selectedDate, "date", `required min="${min}" id="booking-date"`)}<label>Available time<select name="slot" id="booking-slot" required></select></label><div class="schedule-hint" id="booking-hint"></div>${area("Reason for appointment · optional", "reason", a?.reason, 'maxlength="500"')}</div>`;
  drawer(
    a ? "Reschedule appointment" : "Book appointment",
    "Choose a patient, doctor and an available time.",
    body,
    a ? "Save new time" : "Confirm appointment",
    async (data, key) => {
      const payload = {
        patientId: data.patientId,
        doctorUserId: data.doctorUserId,
        startsAt: `${data.date}T${data.slot}`,
        reason: data.reason,
        ...(a ? { appointmentId: a.appointmentId } : {}),
      };
      await mutate(
        a ? "appointment.reschedule" : "appointment.book",
        payload,
        key,
      );
      appointmentDate = data.date;
      closeDrawer();
      go("appointments");
      notify(a ? "Appointment rescheduled." : "Appointment confirmed.");
    },
  );
  const slots = () => {
    const d = $("#booking-date").value,
      doctorId = $("#booking-doctor").value;
    const dateObj = new Date(`${d}T12:00:00`);
    const weekday = dateObj.getDay() === 0 ? 7 : dateObj.getDay();
    const s = state.schedules.find(
      (s) => s.doctorUserId === doctorId && Number(s.weekday) === weekday,
    );
    const options = [];
    if (s) {
      const [h, m] = s.opensAt.split(":").map(Number);
      const [ch, cm] = s.closesAt.split(":").map(Number);
      for (
        let minute = h * 60 + m;
        minute + Number(s.slotMinutes) <= ch * 60 + cm;
        minute += Number(s.slotMinutes)
      ) {
        const t = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
        const start = new Date(`${d}T${t}:00+05:30`);
        const end = new Date(start.getTime() + Number(s.slotMinutes) * 60000);
        const occupied = state.appointments.some(
          (b) =>
            b.doctorUserId === doctorId &&
            b.appointmentId !== appointmentId &&
            !["Cancelled", "No show"].includes(b.status) &&
            toDate(b.startsAt) < end &&
            toDate(b.endsAt) > start,
        );
        if (!occupied && start > new Date()) options.push([t, time(start)]);
      }
    }
    $("#booking-slot").innerHTML = options.length
      ? options.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")
      : '<option value="">No available slots</option>';
    if (a) {
      const old = toDate(a.startsAt).toLocaleTimeString("en-GB", {
        timeZone: CLINIC_TZ,
        hour: "2-digit",
        minute: "2-digit",
      });
      if (options.some(([v]) => v === old)) $("#booking-slot").value = old;
    }
    $("#booking-hint").innerHTML = s
      ? `${icon("clock", 14)} ${esc(s.opensAt)} – ${esc(s.closesAt)} · ${s.slotMinutes}-minute appointments. ${options.length} slots available.`
      : `${icon("calendar", 14)} No working hours on this day. ${owner() ? '<a class="text-btn" href="#/settings" data-action="close">Add availability in Clinic settings</a>.' : "Ask the clinic owner to set doctor availability."}`;
  };
  $("#booking-date").addEventListener("change", slots);
  $("#booking-doctor").addEventListener("change", slots);
  slots();
}
function visitForm(id) {
  const v = state.visits.find((v) => v.visitId === id);
  if (!v) return;
  drawer(
    `Consultation · ${patient(v.patientId)?.name || "Patient"}`,
    `${day(v.startedAt)} · ${memberName(v.doctorUserId)}`,
    `<div class="form-grid">${area("Presenting complaints", "complaints", v.complaints, 'maxlength="10000"')}${area("Relevant history", "history", v.history, 'maxlength="10000"')}${area("Allergies", "allergies", v.allergies, 'maxlength="10000"', false)}${area("Vitals", "vitals", v.vitals, 'placeholder="BP, pulse, temperature, weight…" maxlength="10000"', false)}${area("Diagnosis", "diagnosis", v.diagnosis, 'maxlength="10000"')}${area("Prescription / treatment", "prescription", v.prescription, 'placeholder="Medicine, dose, frequency and duration" maxlength="10000"')}${area("Plan & advice", "plan", v.plan, 'maxlength="10000"')}${field("Follow-up date · optional", "followUp", v.followUp ? localDate(toDate(v.followUp)) : "", "date")}</div><div class="info-box mt">Save a draft while consulting. Complete the visit to lock the record into the patient's history. Corrections can be added as amendments.</div>`,
    "Complete visit",
    async (data, key, submitter) => {
      const complete = submitter?.value !== "draft";
      await mutate("visit.save", { ...data, visitId: id, complete }, key);
      closeDrawer();
      go(`patients/${v.patientId}/history`);
      notify(
        complete
          ? "Visit completed and saved to clinical history."
          : "Consultation draft saved.",
      );
    },
    true,
    '<button class="btn" type="submit" name="saveMode" value="draft">Save draft</button>',
  );
}
function patientSelect(id = "") {
  return select(
    "Patient",
    "patientId",
    [
      ["", "Select patient"],
      ...state.patients.map((p) => [p.patientId, `${p.name} · ${p.mrn}`]),
    ],
    id,
    "required",
  );
}
function invoiceForm(id = "") {
  if (!state.patients.length) {
    return canManage("patients")
      ? patientForm()
      : notify(
          "Ask a staff member with patient management access to register the patient first.",
        );
  }
  drawer(
    "Create bill",
    "Start a draft, review the total, then issue the bill.",
    `<div class="form-stack">${patientSelect(id)}${field("Due date · optional", "dueDate", "", "date")}<div><div class="section-label">Bill items</div><div class="line-editor"><div class="bill-line header"><span>Description</span><span>Qty</span><span>Rate (₹)</span><span></span></div><div id="bill-lines"></div>${button("Add item", "line-add", "", "small ghost", "plus")}</div></div><div class="between ledger-balance"><span>Draft total</span><strong id="draft-total">${money(0)}</strong></div><div class="info-box">Enter your actual clinic service prices. A draft does not add to dues. Issue the bill after review.</div></div>`,
    "Save draft bill",
    async (data, key) => {
      const lines = $$(".bill-line.item").map((el) => ({
        description: $("[name=description]", el).value,
        quantity: $("[name=quantity]", el).value,
        unitPrice: $("[name=unitPrice]", el).value,
      }));
      const out = await mutate(
        "invoice.create",
        { patientId: data.patientId, dueDate: data.dueDate, lines },
        key,
      );
      closeDrawer();
      invoiceView(out.id);
      notify("Draft bill created. Review and issue when ready.");
    },
    true,
  );
  addLine();
}
function addLine() {
  $("#bill-lines").insertAdjacentHTML(
    "beforeend",
    `<div class="bill-line item"><input name="description" placeholder="e.g. Consultation" required maxlength="200" aria-label="Item description"><input name="quantity" type="number" min="0.01" step="0.01" max="10000" value="1" required aria-label="Quantity"><input name="unitPrice" type="number" min="0" step="0.01" max="99999999" placeholder="0.00" required aria-label="Unit price"><button class="btn small ghost" type="button" data-action="line-remove" aria-label="Remove item">${icon("close", 14)}</button></div>`,
  );
  $$(".bill-line.item input").forEach(
    (input) => (input.oninput = updateDraftTotal),
  );
}
function updateDraftTotal() {
  if ($("#draft-total"))
    $("#draft-total").textContent = money(
      $$(".bill-line.item").reduce(
        (s, r) =>
          s +
          Number($("[name=quantity]", r).value) *
            Number($("[name=unitPrice]", r).value),
        0,
      ),
    );
}
function invoiceView(id) {
  const inv = state.invoices.find((i) => i.invoiceId === id);
  if (!inv) return;
  const p = patient(inv.patientId);
  const lines = state.lines.filter((l) => l.invoiceId === id);
  const b = balance(inv.patientId);
  drawer(
    inv.invoiceNumber || "Draft bill",
    "Review, issue, collect payment or print a copy.",
    `<section class="bill-preview"><div class="print-head between"><div>${brand()}<p class="small muted mt">${esc(state.clinic.name)}<br>${esc(clinicAddress())}<br>${esc(state.clinic.phone || "")}${state.clinic.gstNumber ? `<br>GSTIN: ${esc(state.clinic.gstNumber)}` : ""}</p></div><div class="right"><h2>${esc(inv.invoiceNumber || "DRAFT")}</h2><p class="small muted mt">${esc(day(inv.issuedAt || inv.createdAt))}</p><div class="mt">${pill(invoiceStatus(inv))}</div></div></div><div class="between mb"><div><div class="eyebrow mb">BILL TO</div><strong>${esc(p.name)}</strong><p class="small muted gap-top-5">${esc(p.mrn)} · ${esc(p.phone)}</p></div>${inv.dueDate ? `<div class="small muted">Due: ${day(inv.dueDate)}</div>` : ""}</div><table><thead><tr><th>Item</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr></thead><tbody>${lines.map((l) => `<tr><td>${esc(l.description)}</td><td class="right">${esc(Number(l.quantity))}</td><td class="right">${money(l.unitPrice)}</td><td class="right">${money(l.amount)}</td></tr>`).join("")}</tbody></table><div class="print-total"><span>Total</span><strong>${money(inv.total)}</strong></div>${inv.status === "Issued" ? `<div class="ledger-balance between"><span>Paid: ${money(inv.paid)}</span><strong>Due: ${money(inv.due)}</strong></div>` : ""}${inv.status === "Cancelled" ? `<div class="info-box">Cancelled: ${esc(inv.cancelReason)}</div>` : ""}<p class="small muted mt">Thank you for choosing ${esc(state.clinic.name)}.</p></section><div class="row mt no-print">${canManage("billing") && inv.status === "Draft" ? button("Issue bill", "invoice-issue", id, "primary", "check") : ""}${canManage("billing") && inv.status === "Issued" && Number(inv.due) > 0 ? button("Collect payment", "payment", id, "primary", "billing") : ""}${canManage("billing") && inv.status === "Issued" && Number(inv.due) > 0 && Number(b.advance) > 0 ? button("Apply advance", "advance-apply", id, "", "rupee") : ""}${owner() && inv.status !== "Cancelled" ? button("Cancel bill", "invoice-cancel", id, "danger") : ""}</div>`,
    "Print bill",
    null,
    true,
  );
}
function paymentForm(invoiceId = "", patientId = "") {
  const inv = state.invoices.find((i) => i.invoiceId === invoiceId);
  const id = inv?.patientId || patientId;
  if (!state.patients.length) {
    return canManage("patients")
      ? patientForm()
      : notify(
          "Ask a staff member with patient management access to register the patient first.",
        );
  }
  drawer(
    inv ? "Collect payment" : "Record patient advance",
    inv
      ? `${patient(id).name} · ${inv.invoiceNumber} · ${money(inv.due)} due`
      : "Record money received before a bill, or a credit to the patient ledger.",
    `<div class="form-stack">${id ? `<div class="info-box">Patient: <strong>${esc(patient(id).name)}</strong> · ${esc(patient(id).mrn)}</div>` : patientSelect()}${field("Amount received (₹)", "amount", inv ? Number(inv.due) : "", "number", 'required min="0.01" step="0.01" max="99999999"')}${select("Payment method", "method", ["Cash", "UPI", "Card", "Bank transfer"], "Cash", "required")}${field("Reference · optional", "reference", "", "text", 'maxlength="200" placeholder="UPI / bank reference or a short note"')}<div class="info-box">${inv ? "The payment is applied to this bill. Any excess remains available as a patient advance." : "The amount stays as advance until it is applied to an issued bill."}</div></div>`,
    "Record payment",
    async (data, key) => {
      const out = await mutate(
        "receipt.create",
        {
          ...data,
          patientId: id || data.patientId,
          ...(inv ? { invoiceId: inv.invoiceId } : {}),
        },
        key,
      );
      closeDrawer();
      go(`patients/${id || data.patientId}/billing`);
      receiptView(out.id);
      notify("Payment recorded. Receipt is ready.");
    },
  );
}
function receiptView(id) {
  const r = state.receipts.find((r) => r.receiptId === id);
  if (!r) return;
  const p = patient(r.patientId);
  drawer(
    r.receiptNumber,
    "Payment receipt",
    `<section class="bill-preview"><div class="print-head between"><div>${brand()}<p class="muted small mt">${esc(state.clinic.name)}<br>${esc(clinicAddress())}<br>${esc(state.clinic.phone || "")}${state.clinic.gstNumber ? `<br>GSTIN: ${esc(state.clinic.gstNumber)}` : ""}</p></div><h2>RECEIPT</h2></div><dl class="detail-grid"><div class="detail"><dt>Receipt number</dt><dd>${esc(r.receiptNumber)}</dd></div><div class="detail"><dt>Received on</dt><dd>${esc(stamp(r.createdAt))}</dd></div><div class="detail"><dt>Patient</dt><dd>${esc(p.name)} · ${esc(p.mrn)}</dd></div><div class="detail"><dt>Payment method</dt><dd>${esc(r.method)}</dd></div><div class="detail"><dt>Reference</dt><dd>${esc(r.reference || "—")}</dd></div></dl><div class="print-total"><span>Amount received</span><strong>${money(r.amount)}</strong></div><p class="muted small">Received with thanks. This receipt records money received; bill balances are shown in the patient's account.</p></section>`,
    "Print receipt",
    null,
    true,
  );
}
function simpleAction(title, subtitle, body, label, action, extra = {}) {
  drawer(title, subtitle, body, label, async (data, key) => {
    await mutate(action, { ...data, ...extra }, key);
    closeDrawer();
    notify("Saved successfully.");
  });
}
function permissionsEditor(grants) {
  return `<fieldset class="module-access"><legend>Module permissions</legend><p class="muted small">View shows records. Manage also allows adding and updating them. Clinic settings, refunds and bill cancellations stay with the owner.</p><div class="row mt mb">${button("Select all", "permissions-all", "", "small")}${button("Clear all", "permissions-clear", "", "small ghost")}${button("Use role defaults", "permissions-defaults", "", "small ghost")}</div><div class="permission-grid"><div class="permission-head"><span>Module</span><span>View</span><span>Manage</span></div>${accessModules.map(([key, label, help]) => `<div class="permission-row"><div><strong>${label}</strong><p class="muted small">${help}</p></div>${["view", "manage"].map((level) => (key === "overview" && level === "manage" ? '<span class="muted permission-na">Not applicable</span>' : `<label class="permission-check"><input type="checkbox" name="permissions" value="${key}.${level}" aria-label="${label}: ${level === "view" ? "View" : "Manage"}" ${grants.includes(`${key}.${level}`) ? "checked" : ""}></label>`)).join("")}</div>`).join("")}</div><p class="muted small mt">Appointments, clinical history and billing also need View access to Patients. Existing staff sessions use the updated permissions.</p></fieldset>`;
}
function setPermissionChecks(grants) {
  $$('#drawer-form input[name="permissions"]').forEach((input) => {
    input.checked = grants.includes(input.value);
  });
}
function staffForm(id = "") {
  const staff = state.members.find((m) => m.userId === id);
  if (!owner() || (id && (!staff || staff.role === "OWNER"))) return;
  drawer(
    staff ? "Edit staff access" : "Add staff",
    staff
      ? `Choose what ${staff.displayName} can view and manage.`
      : "Create a separate account and choose its module permissions.",
    `<div class="form-stack">${field("Full name", "displayName", staff?.displayName || "", "text", 'required maxlength="200"')}${staff ? "" : field("Username", "username", "", "text", 'required minlength="3" maxlength="60" pattern="[a-zA-Z0-9_.-]{3,60}" autocomplete="off"')}${select(
      "Role",
      "role",
      [
        ["DOCTOR", "Doctor"],
        ["RECEPTION", "Reception / Cashier"],
      ],
      staff?.role || "DOCTOR",
      'required id="staff-role"',
    )}${staff ? "" : field("Initial password", "password", "", "password", 'required maxlength="200" autocomplete="new-password"')}${permissionsEditor(staff?.permissions || rolePermissions.DOCTOR)}<div class="info-box">The role identifies the person's clinic duties. Module permissions control access. Doctors can change only their own consultations; staff granted clinical management can enter notes for a doctor.</div></div>`,
    staff ? "Save access" : "Create staff account",
    async (data, key) => {
      const permissions = $$(
        '#drawer-form input[name="permissions"]:checked',
      ).map((input) => input.value);
      await mutate(
        staff ? "staff.update" : "staff.create",
        { ...data, ...(staff ? { userId: id } : {}), permissions },
        key,
      );
      closeDrawer();
      notify(staff ? "Staff access updated." : "Staff account created.");
    },
  );
  if (!staff)
    $("#staff-role").addEventListener("change", (event) =>
      setPermissionChecks(rolePermissions[event.target.value]),
    );
}
function scheduleForm(key = "") {
  const [doctorId, weekday] = key.split(":");
  const s = state.schedules.find(
    (s) => s.doctorUserId === doctorId && String(s.weekday) === weekday,
  );
  simpleAction(
    s ? "Edit availability" : "Add doctor availability",
    "Appointments are offered only within these working hours.",
    `<div class="form-grid">${select(
      "Doctor",
      "doctorUserId",
      doctors().map((d) => [d.userId, d.displayName]),
      doctorId || doctors()[0]?.userId,
      "required",
      true,
    )}${select(
      "Weekday",
      "weekday",
      weekdays.map((d, i) => [i + 1, d]),
      s?.weekday || 1,
      "required",
    )}${select(
      "Slot length",
      "slotMinutes",
      [10, 15, 20, 30, 45, 60].map((n) => [n, `${n} minutes`]),
      s?.slotMinutes || 15,
      "required",
    )}${field("Opens at", "opensAt", s?.opensAt || "09:00", "time", "required")}${field("Closes at", "closesAt", s?.closesAt || "17:00", "time", "required")}</div><div class="info-box mt">Saving the same doctor and weekday updates that day's hours. Existing bookings remain in place.</div>`,
    "Save working hours",
    "schedule.save",
  );
}
document.addEventListener("click", async (event) => {
  const navLink = event.target.closest(".sidebar .nav-link,.sidebar .brand");
  if (navLink && mobileSidebar.matches) closeNavigation();
  const el = event.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action,
    id = el.dataset.id || "";
  if (el.tagName === "A" && el.getAttribute("href") === "#")
    event.preventDefault();
  try {
    switch (action) {
      case "menu":
      case "sidebar-toggle":
        if (mobileSidebar.matches) mobileNavOpen = !mobileNavOpen;
        else {
          sidebarCollapsed = !sidebarCollapsed;
          try {
            localStorage.setItem(
              "idea.sidebarCollapsed",
              sidebarCollapsed ? "1" : "0",
            );
          } catch {}
        }
        applySidebarState();
        if (mobileNavOpen) $(".sidebar .nav-link")?.focus();
        break;
      case "close-navigation":
        closeNavigation();
        break;
      case "workspace-switch":
        await api("workspace", { mode: id });
        await refresh();
        go(state.mode === "platform" ? "platform" : homePage());
        break;
      case "signup-link":
        drawer(
          "Clinic signup link",
          "Share this with a new clinic owner.",
          `${field("Create account URL", "signupUrl", `${location.origin}/#/create-account`, "text", "readonly")}<div class="info-box mt">Open this link while signed out to create a separate clinic and owner account.</div>`,
          null,
          null,
        );
        break;
      case "tenant-details": {
        const tenant = state.tenants.find((t) => t.tenantId === id);
        drawer(
          tenant.name,
          "Tenant clinic account",
          `<dl class="detail-grid"><div class="detail"><dt>Workspace ID</dt><dd>${esc(tenant.workspaceCode)}</dd></div><div class="detail"><dt>Status</dt><dd>${pill(tenant.status)}</dd></div><div class="detail"><dt>Owner email</dt><dd>${esc(tenant.ownerEmail)}</dd></div><div class="detail"><dt>Phone</dt><dd>${esc(tenant.phone)}</dd></div><div class="detail"><dt>Created</dt><dd>${day(tenant.createdAt)}</dd></div><div class="detail"><dt>Staff accounts</dt><dd>${tenant.staffCount}</dd></div></dl>${tenant.statusReason ? `<div class="info-box mt">${esc(tenant.statusReason)}</div>` : ""}`,
          null,
          null,
        );
        break;
      }
      case "tenant-suspend":
        simpleAction(
          "Suspend clinic",
          "This pauses access for the clinic's owner and all staff.",
          area("Reason", "reason", "", 'required maxlength="200"'),
          "Suspend clinic",
          "tenant.status",
          { tenantId: id, status: "Suspended" },
        );
        break;
      case "tenant-activate":
        await mutate("tenant.status", { tenantId: id, status: "Active" });
        notify("Clinic reactivated.");
        break;
      case "close":
        closeDrawer();
        break;
      case "logout":
        await api("logout", {});
        state = null;
        closeDrawer();
        renderLogin();
        break;
      case "search":
        patientQuery = "";
        go("patients");
        setTimeout(() => $("#patient-search")?.focus(), 0);
        break;
      case "patient-new":
        patientForm();
        break;
      case "patient-edit":
        patientForm(id);
        break;
      case "book":
        appointmentForm(id);
        break;
      case "reschedule":
        appointmentForm("", id);
        break;
      case "today":
        appointmentDate = localDate();
        render();
        break;
      case "checkin":
        await mutate("appointment.status", {
          appointmentId: id,
          status: "Checked in",
        });
        notify("Patient checked in.");
        break;
      case "appointment-cancel":
        simpleAction(
          "Cancel appointment",
          "The appointment stays in the patient history.",
          '<div class="info-box">Cancel this booking and release the slot?</div>',
          "Cancel appointment",
          "appointment.status",
          { appointmentId: id, status: "Cancelled" },
        );
        break;
      case "no-show":
        simpleAction(
          "Mark as no show",
          "Record that the patient did not attend.",
          '<div class="info-box">This appointment will remain in the patient history.</div>',
          "Mark no show",
          "appointment.status",
          { appointmentId: id, status: "No show" },
        );
        break;
      case "visit-start": {
        const out = await mutate("visit.start", { appointmentId: id });
        visitForm(out.id);
        break;
      }
      case "visit-edit":
        visitForm(id);
        break;
      case "visit-amend":
        simpleAction(
          "Add clinical amendment",
          "The original completed visit remains unchanged.",
          area("Amendment note", "note", "", 'required maxlength="10000"'),
          "Save amendment",
          "visit.amend",
          { visitId: id },
        );
        break;
      case "open-history":
        go("history");
        break;
      case "invoice-new":
        invoiceForm(id);
        break;
      case "invoice-view":
        invoiceView(id);
        break;
      case "invoice-issue":
        await mutate("invoice.issue", { invoiceId: id });
        invoiceView(id);
        notify("Bill issued. Payment can now be recorded.");
        break;
      case "invoice-cancel":
        simpleAction(
          "Cancel bill",
          "The original bill and its number are retained.",
          `${area("Reason for cancellation", "reason", "", 'required maxlength="1000"')}<div class="info-box mt">Payments allocated to this bill become patient advance. Refunds require a separate recorded action.</div>`,
          "Cancel bill",
          "invoice.cancel",
          { invoiceId: id },
        );
        break;
      case "payment":
        paymentForm(id);
        break;
      case "advance-new":
        paymentForm("", id);
        break;
      case "advance-apply": {
        const inv = state.invoices.find((i) => i.invoiceId === id);
        const b = balance(inv.patientId);
        simpleAction(
          "Apply patient advance",
          `${money(b.advance)} available · ${money(inv.due)} bill balance`,
          field(
            "Amount to apply (₹)",
            "amount",
            Math.min(Number(b.advance), Number(inv.due)),
            "number",
            `required min="0.01" max="${Math.min(Number(b.advance), Number(inv.due))}" step="0.01"`,
          ),
          "Apply advance",
          "advance.apply",
          { invoiceId: id },
        );
        break;
      }
      case "receipt-view":
        receiptView(id);
        break;
      case "refund":
        simpleAction(
          "Refund patient advance",
          `Available advance: ${money(balance(id).advance)}`,
          `<div class="form-stack">${field("Refund amount (INR)", "amount", "", "number", `required min="0.01" step="0.01" max="${Number(balance(id).advance)}"`)}${area("Reason", "reason", "", 'required maxlength="1000"')}<div class="info-box">Record this after returning money to the patient. Original receipts remain unchanged.</div></div>`,
          "Record refund",
          "refund.create",
          { patientId: id },
        );
        break;
      case "line-add":
        addLine();
        break;
      case "line-remove":
        if ($$(".bill-line.item").length > 1) el.closest(".bill-line").remove();
        updateDraftTotal();
        break;
      case "bill-filter":
        billingFilter = id;
        render();
        break;
      case "print":
        window.print();
        break;
      case "clinic-edit":
        simpleAction(
          "Clinic details",
          "These details appear on printed bills and receipts.",
          `<div class="form-stack">${field("Clinic name", "name", state.clinic.name, "text", 'required maxlength="200"')}${field("Phone number", "phone", state.clinic.phone, "tel", 'maxlength="30"')}${select("Clinic type", "clinicType", [["", "Not set"], "Clinic", "Private Hospital", "TeleMedicine", "Private Labs", "Other"], state.clinic.clinicType || "")}${area("Clinic address", "address", state.clinic.address, 'maxlength="2000"')}${field("Pincode", "pincode", state.clinic.pincode || "", "text", 'inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" title="6-digit pincode"')}${field("GST number", "gstNumber", state.clinic.gstNumber || "", "text", 'pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z]" maxlength="15" autocomplete="off" title="15-character GSTIN, e.g. 33ABCDE1234F1Z5"')}${area("Description", "description", state.clinic.description || "", 'maxlength="2000"')}</div>`,
          "Save clinic details",
          "clinic.save",
        );
        break;
      case "permissions-all":
        setPermissionChecks(
          accessModules.flatMap(([key]) =>
            key === "overview"
              ? ["overview.view"]
              : [`${key}.view`, `${key}.manage`],
          ),
        );
        break;
      case "permissions-clear":
        setPermissionChecks([]);
        break;
      case "permissions-defaults":
        setPermissionChecks(rolePermissions[$("#staff-role").value]);
        break;
      case "staff-access":
        staffForm(id);
        break;
      case "staff-new":
        staffForm();
        break;
      case "change-password":
        simpleAction(
          "Change password",
          "Choose a unique password for your clinic account.",
          `<div class="form-stack">${field("Current password", "oldPassword", "", "password", 'required autocomplete="current-password"')}${field("New password", "newPassword", "", "password", `required ${owner() ? 'minlength="14" ' : ""}maxlength="200" autocomplete="new-password"`)}${field("Confirm new password", "confirmPassword", "", "password", 'required maxlength="200" autocomplete="new-password"')}<div class="info-box">${owner() ? "Use at least 14 characters including a number and a symbol. " : ""}Keep the new password private.</div></div>`,
          "Update password",
          "password.change",
        );
        break;
      case "staff-disable":
        simpleAction(
          "Disable staff access",
          "Existing clinical and billing records remain attributed to this person.",
          '<div class="info-box">This staff member will lose clinic access immediately. Future appointments remain; reschedule them to another doctor as needed.</div>',
          "Disable account",
          "staff.disable",
          { userId: id },
        );
        break;
      case "schedule-new":
        scheduleForm();
        break;
      case "schedule-edit":
        scheduleForm(id);
        break;
    }
  } catch (e) {
    notify(e.message);
  }
});
document.addEventListener("input", (event) => {
  if (event.target.id === "patient-search") {
    patientQuery = event.target.value;
    const list = state.patients.filter((p) =>
      `${p.name} ${p.phone} ${p.mrn}`
        .toLowerCase()
        .includes(patientQuery.toLowerCase()),
    );
    $("#patient-results").innerHTML = patientRows(
      list,
      route()[0] === "history",
    );
  }
});
document.addEventListener("change", (event) => {
  if (event.target.name === "permissions") {
    const input = event.target;
    const [module, level] = input.value.split(".");
    const find = (value) =>
      $(`#drawer-form input[name="permissions"][value="${value}"]`);
    if (input.checked) {
      if (level === "manage") find(`${module}.view`).checked = true;
      if (["appointments", "clinical", "billing"].includes(module))
        find("patients.view").checked = true;
    } else if (level === "view") {
      const manage = find(`${module}.manage`);
      if (manage) manage.checked = false;
      if (module === "patients")
        ["appointments", "clinical", "billing"].forEach((dependent) => {
          find(`${dependent}.view`).checked = false;
          find(`${dependent}.manage`).checked = false;
        });
    }
  }

  if (event.target.id === "appointment-date") {
    appointmentDate = event.target.value;
    render();
  }
  if (event.target.id === "appointment-doctor") {
    appointmentDoctor = event.target.value;
    render();
  }
  if (event.target.id === "appointment-status") {
    appointmentStatus = event.target.value;
    render();
  }
});
document.addEventListener("keydown", (event) => {
  if (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === "k" &&
    state &&
    canView("patients")
  ) {
    event.preventDefault();
    go("patients");
    setTimeout(() => $("#patient-search")?.focus(), 0);
  }
  if (event.key === "Escape") {
    if ($(".drawer")) closeDrawer();
    else if (mobileNavOpen) {
      closeNavigation();
      $(".mobile-menu")?.focus();
    }
  }
  if (event.key === "Tab" && mobileNavOpen && !$(".drawer")) {
    const items = $$("a[href],button:not(:disabled)", $(".sidebar")).filter(
      (item) => item.getClientRects().length,
    );
    if (event.shiftKey && document.activeElement === items[0]) {
      event.preventDefault();
      items.at(-1)?.focus();
    } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
      event.preventDefault();
      items[0]?.focus();
    }
  }
  if (event.key === "Tab" && $(".drawer")) {
    const focusable = $$(
      "button:not(:disabled),a[href],input,select,textarea",
      $(".drawer"),
    ).filter((el) => el.getClientRects().length);
    const first = focusable[0],
      last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }
});
window.addEventListener("hashchange", () => {
  mobileNavOpen = false;
  closeDrawer();
  render();
  window.scrollTo(0, 0);
});
setInterval(() => {
  if (state && document.visibilityState === "visible" && !$(".drawer") && !busy)
    refresh().catch((e) => notify(e.message));
}, 30000);
window.addEventListener("focus", () => {
  if (state && !$(".drawer")) refresh().catch((e) => notify(e.message));
});
try {
  const session = await api("session");
  if (session.signedIn) await refresh();
  else if (session.reason) renderLogin(session.reason);
  else render();
} catch (e) {
  renderLogin(e.message);
} finally {
  $("#boot").remove();
}
