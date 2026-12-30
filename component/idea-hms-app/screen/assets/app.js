import { billSection, createClinicalWorkflow } from "./clinical.js?v=0.2.0-prescription-sheet1";
// Idea HMS: a small Moqui-backed clinic workspace. All records come from the server.
import { initSpeech } from "./speech.js?v=0.2.0-billing11";
import "./loading.js?v=0.2.0-r1";
import { createAuthViews } from "./auth-ui.js?v=0.2.0-logo15";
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
  medicine:
    '<g transform="rotate(45 12 12)"><rect x="8" y="2" width="8" height="20" rx="4"/><path d="M8 12h8"/></g>',
  settings:
    '<path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  back: '<path d="m12 5-7 7 7 7M5 12h14"/>',
  undo: '<path d="M9 5 4 10l5 5m-5-5h10a5 5 0 0 1 0 10h-3"/>',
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
  `<div class="wordmark"><idea-diamond aria-hidden="true"></idea-diamond><span class="brand-text"><span class="brand-name">Idea <span class="brand-product">HMS</span></span><span class="brand-company">by Ideastone Technologies</span></span></div>`;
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
const patientAge = (p) => {
  if (p?.ageYears != null) return p.ageYears;
  if (!p?.birthDate) return null;
  const [year, month, date] = localDate(toDate(p.birthDate)).split("-").map(Number);
  const [todayYear, todayMonth, todayDate] = localDate().split("-").map(Number);
  let a = todayYear - year;
  if (todayMonth < month || (todayMonth === month && todayDate < date)) a--;
  return a;
};
const ageLabel = (age) => age == null ? "Age not recorded" : `${age}y`;
const roleLabel = (role) =>
  ({
    PLATFORM_ADMIN: "SaaS administrator",
    OWNER: "Owner / Administrator",
    RECEPTION: "Reception / Cashier",
    DOCTOR: "Doctor",
  })[role] || role;
const pill = (text) =>
  `<span class="pill ${["Completed", "Paid", "Checked in", "Active"].includes(text) ? "green" : ["Booked", "Issued", "In consultation"].includes(text) ? "blue" : ["Part-paid", "Unpaid", "In progress", "Draft", "Urgent"].includes(text) ? "amber" : ["Cancelled", "No show", "Suspended"].includes(text) ? "red" : text === "Not appeared" ? "slate" : ""}"><span class="dot"></span>${esc(text)}</span>`;
const button = (label, action, id = "", variant = "", ico = "") =>
  `<button type="button" class="btn ${variant}" data-action="${esc(action)}" data-id="${esc(id)}">${ico ? icon(ico) : ""}${esc(label)}</button>`;
const heading = (title, subtitle, actions = "") =>
  `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div><div class="row">${actions}</div></div>`;
const empty = (title, description, actions = "", ico = "patients") =>
  `<div class="empty"><div class="empty-icon">${icon(ico, 23)}</div><h3>${esc(title)}</h3><p>${esc(description)}</p>${actions}</div>`;
const stat = (label, value, hint, ico, due = false) =>
  `<div class="stat"><div class="stat-top">${esc(label)}<span class="stat-icon">${icon(ico, 17)}</span></div><div class="value ${due ? "due" : ""}">${esc(value)}</div><div class="hint">${esc(hint)}</div></div>`;
const patientName = (p, details = "") => {
  const years = patientAge(p);
  return `<div class="patient-cell">${avatar(p?.name, "tiny")}<div><strong>${esc(p?.name || "Patient")}</strong><small>${esc(p?.mrn || "")}${years != null ? ` · ${esc(ageLabel(years))}, ${esc(p.sex)}` : ""}</small>${details}</div></div>`;
};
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
// Bills and receipts share one sheet, styled in Clinic settings.
const billPapers = [
  ["a4", "A4"],
  ["a5", "A5"],
  ["80mm", "3 inch roll (80 mm)"],
  ["58mm", "2 inch roll (58 mm)"],
];
const billTemplates = (paper) =>
  paper.endsWith("mm")
    ? [
        ["roll", "Standard"],
        ["rolltext", "Text only, no logo"],
      ]
    : [
        ["classic", "Classic"],
        ["centred", "Centred"],
        ["compact", "Compact"],
        ["letterhead", "Own letterhead"],
      ];
const optionLabel = (options, value) => options.find(([key]) => key === value)?.[1] || "";
// Each paper size has its own templates: fall back to the clinic's choice, then to the first.
const billStyle = (paper, template) => {
  const options = billTemplates(paper).map(([value]) => value);
  return { paper, template: [template, state.clinic.billTemplate, options[0]].find((value) => options.includes(value)) };
};
const clinicStyle = () => billStyle(state.clinic.billPaper || "a4", state.clinic.billTemplate);
// A choice made on a bill lasts until the page is reloaded; then the clinic default returns.
let billChoice = null;
const letterheadImage = (part, value) =>
  value
    ? `<img class="letterhead-image" src="${esc(value.startsWith("data:") ? value : `/letterhead?part=${part}&v=${encodeURIComponent(value)}`)}" alt="">`
    : "";
const billPage = (title, side, body, c, style) =>
  `<section class="bill-preview" data-paper="${esc(style.paper)}" data-template="${esc(style.template)}" data-letterhead="${c.letterheadHeader ? "header" : ""} ${c.letterheadFooter ? "footer" : ""}" data-title="${esc(`${title} · ${c.name}`)}">${letterheadImage("header", c.letterheadHeader)}<div class="print-head"><div class="bill-clinic"><div class="bill-clinic-details">${c.billLogo ? `<img class="bill-logo" src="${esc(c.billLogo)}" alt="">` : ""}<div><h2>${esc(c.name)}</h2><p class="small muted">${[clinicAddress(), c.phone].filter(Boolean).map(esc).join("<br>")}</p></div></div>${c.gstNumber ? `<p class="small muted">GSTIN: ${esc(c.gstNumber)}</p>` : ""}</div><div class="bill-side">${side}</div></div>${body}<p class="small muted mt bill-message">${esc(c.billFooter || `Thank you for choosing ${c.name}.`)}</p><footer class="bill-footer">${letterheadImage("footer", c.letterheadFooter)}<span>Idea HMS by Ideastone Technologies</span></footer></section>`;
const billPicker = (style) =>
  `${select("Paper size", "billPaper", billPapers, style.paper)}${select("Print template", "billTemplate", billTemplates(style.paper), style.template)}`;
const billSheet = (title, side, body) => {
  const style = billChoice || clinicStyle();
  return `<div class="bill-template no-print mb">${billPicker(style)}</div>${billPage(title, side, body, state.clinic, style)}`;
};
// The page size cannot follow an element, so set it for the sheet being printed.
const paperRules = new CSSStyleSheet();
document.adoptedStyleSheets = [...document.adoptedStyleSheets, paperRules];
const printSheet = () => $(".drawer .bill-preview") || $(".bill-preview");
function setPaper() {
  const sheet = printSheet(),
    paper = sheet?.dataset.paper;
  let rule = "";
  if (paper === "a5") rule = "@page{size:A5;margin:10mm}";
  else if (paper?.endsWith("mm")) {
    // A roll has no fixed length: make the page as long as the bill.
    const box = getComputedStyle(sheet),
      margin = paper === "80mm" ? 4 : 5,
      height = sheet.clientHeight - parseFloat(box.paddingTop) - parseFloat(box.paddingBottom);
    rule = `@page{size:${paper} ${Math.ceil((height * 25.4) / 96) + margin * 2 + 3}mm;margin:${margin}mm}`;
  }
  paperRules.replaceSync(rule);
}
// Shrink an image to print size so it stays small enough to save and load.
async function readPrintImage(file, width, height, limit) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10485760)
    throw new Error("Choose a PNG, JPEG or WebP image up to 10 MB.");
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = data;
  await image.decode().catch(() => {
    throw new Error("The image could not be read. Export it again as PNG or JPEG.");
  });
  const canvas = document.createElement("canvas"),
    paint = canvas.getContext("2d");
  for (let fit = Math.min(1, width / image.naturalWidth, height / image.naturalHeight); ; fit *= 0.8) {
    canvas.width = Math.max(1, Math.round(image.naturalWidth * fit));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * fit));
    paint.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL("image/png");
    if (png.length <= limit) return png;
    // Photos compress better as JPEG, which has no transparency.
    paint.globalCompositeOperation = "destination-over";
    paint.fillStyle = "white";
    paint.fillRect(0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL("image/jpeg", 0.85);
    if (jpeg.length <= limit) return jpeg;
  }
}
const billImages = [
  { key: "logo", saved: "billLogo", label: "Clinic logo · optional", name: "logo", size: [600, 300, 80000] },
  { key: "letterheadHeader", saved: "letterheadHeader", label: "Letterhead header image", name: "header", size: [1600, 520, 400000] },
  { key: "letterheadFooter", saved: "letterheadFooter", label: "Letterhead footer image · optional", name: "footer", size: [1600, 300, 400000] },
];
function billDesignForm() {
  const c = state.clinic,
    saved = clinicStyle(),
    changed = {};
  // A colour box cannot be empty, so save its colour only when the owner has chosen one.
  let colour = c.billColor || "";
  drawer(
    "Bill print design",
    "Used on every bill and receipt, on every computer in the clinic.",
    `<div class="form-stack"><div class="form-grid" id="bill-design-style">${select("Default paper size", "paper", billPapers, saved.paper)}${select("Default template", "design", billTemplates(saved.paper), saved.template)}</div>${billImages.map((image) => `<div class="bill-image-field" data-image="${image.key}"><label>${image.label}<input type="file" accept="image/png,image/jpeg,image/webp"></label>${button(`Remove ${image.name}`, "bill-image-remove", image.key, "small ghost")}</div>`).join("")}<p class="muted small" id="bill-letterhead-help">Upload pictures of your letterhead to print them on plain paper. If your paper already has it printed, leave these empty and the space stays blank.</p>${field("Colour", "color", c.billColor || "#306b91", "color")}${area("Message at the end of the bill · optional", "footer", c.billFooter || "", `maxlength="300" rows="2" placeholder="Thank you for choosing ${esc(c.name)}."`)}<div class="section-label">Preview</div><div id="bill-design-preview"></div></div>`,
    "Save print design",
    async (data, key) => {
      await mutate("clinic.print.save", { paper: data.paper, template: data.design, color: colour, footer: data.footer, ...changed }, key);
      billChoice = null;
      closeDrawer();
      notify("Bill print design saved.");
    },
    true,
  );
  const form = $("#drawer-form"),
    preview = $("#bill-design-preview");
  const show = () => {
    const data = Object.fromEntries(new FormData(form)),
      sample = { ...c, billFooter: data.footer.trim() },
      roll = data.paper.endsWith("mm"),
      own = data.design === "letterhead";
    for (const image of billImages) {
      if (image.key in changed) sample[image.saved] = changed[image.key];
      const row = $(`[data-image="${image.key}"]`, form);
      row.hidden = image.key === "logo" ? own || data.design === "rolltext" : !own;
      $("button", row).hidden = !sample[image.saved];
    }
    $("#bill-letterhead-help").hidden = !own;
    $("[name=color]", form).closest("label").hidden = roll;
    preview.innerHTML = billPage("Sample", `<h2>INV-00001</h2><p class="small muted mt">${esc(day(new Date().toISOString()))}</p>`, `<div class="eyebrow mb">BILL TO</div><strong>Sample patient</strong><table class="mt"><thead><tr><th>Item</th><th class="right">Amount</th></tr></thead><tbody><tr><td>Consultation</td><td class="right">${money(500)}</td></tr></tbody></table><div class="print-total"><span>Total</span><strong>${money(500)}</strong></div>`, sample, { paper: data.paper, template: data.design });
    preview.style.setProperty("--bill-color", colour);
  };
  form.addEventListener("input", (event) => {
    if (event.target.type === "file") return;
    if (event.target.name === "color") colour = event.target.value;
    if (event.target.name === "paper") {
      const design = $("[name=design]", form),
        style = billStyle(event.target.value, design.value);
      design.innerHTML = billTemplates(style.paper)
        .map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`)
        .join("");
      design.value = style.template;
    }
    show();
  });
  for (const image of billImages) {
    const row = $(`[data-image="${image.key}"]`, form),
      file = $("input", row);
    file.addEventListener("change", async () => {
      if (!file.files[0]) return;
      const save = $("button[type=submit]", form);
      save.disabled = true;
      try {
        changed[image.key] = await readPrintImage(file.files[0], ...image.size);
        if (!form.isConnected) return;
        $("#form-error").innerHTML = "";
        show();
      } catch (error) {
        file.value = "";
        if (form.isConnected) $("#form-error").innerHTML = `<div class="form-error" role="alert">${esc(error.message)}</div>`;
      } finally {
        save.disabled = false;
      }
    });
    $("button", row).addEventListener("click", () => {
      changed[image.key] = "";
      file.value = "";
      show();
    });
  }
  show();
}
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
let stateLoadedAt = performance.now();
let queueSaving = false;
let queueOutcomeVersion = 0;
let queueRecordsDate = "";
let queueRecordsStatus = "All";
let queueSearch = "";
let queueStatus = "All";
let queueCompletionDraft = {};
let busy = 0;
let toastTimer;
let patientQuery = "";
let careHistoryView = {patientId:null,tab:"visits"};
let appointmentDate = localDate();
let appointmentStatus = "";
let appointmentDoctor = "";
let billingFilter = "all";
let accountQuery = "";
let accountFilter = "all";
let billDraft = null;
let pendingBillStart = null;
let billSaving = false;
let drawerFocus;
const hasPermission = (permission) =>
  state?.user.role === "OWNER" || state?.user.permissions?.includes(permission);
const canView = (module) => hasPermission(`${module}.view`);
const canManage = (module) => hasPermission(`${module}.manage`);
const canClinical = () => canView("clinical");
const canOpenMedicines = () => canView("medicines") || canManage("clinical");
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
    "Bookings, check-in, appointment changes and reception queue.",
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
  ["treatments", "Treatments", "Treatment names, units and rates."],
  ["medicines", "Medicines", "Medicine names, rates, batches and stock."],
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
  [
    "overview",
    "patients",
    "appointments",
    "history",
    "billing",
    "treatments",
    "medicines",
  ].find((page) => canView(page === "history" ? "clinical" : page)) || "access";
const owner = () => state?.user.role === "OWNER";
const patient = (id) => state.patients.find((p) => p.patientId === id);
const memberName = (id) =>
  state.memberNames?.[id] ||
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

initSpeech({ api, enabled: () => Boolean(state?.speechEnabled) });
const clinical = createClinicalWorkflow({
  get state(){return state;},get billDraft(){return billDraft;},
  esc,field,area,select,button,day,memberName,patient,canManage,api,refresh,mutate,
  drawer,closeDrawer,go,notify,simpleAction,render,visitForm,captureBillDraft,startBill,localDate,stamp,clinicAddress
});
async function api(path, body) {
  busy++;
  $("#page-progress").classList.add("busy");
  try {
    // Failed logins, sign-out and expired cookies can invalidate the form's token.
    // Obtain the current token before public authentication POSTs.
    if (body && (path === "login" || path === "signup")) {
      await api("session");
    }
    const response = await fetch(`/${path}`, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      method: body ? "POST" : "GET",
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    // A timed-out session can fail CSRF before the action returns its JSON 401.
    // Check the session without retaining a protected drawer over the sign-in form.
    if (body && response.status === 403 && !["login", "signup"].includes(path)) {
      const session = await api("session");
      if (!session.signedIn) {
        billDraft = null;
        billSaving = false;
        state = null;
        closeDrawer();
        renderLogin("Your session expired. Please sign in again.");
        throw new Error("Your session expired. Please sign in again.");
      }
    }
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error(
        response.status === 413
          ? "This form is too large. Shorten the notes or attach a report."
          : response.status === 429
          ? path === "speech" ? "Too many recordings. Please wait a minute." : "Too many sign-in attempts. Please wait a minute."
          : "The server is starting or your session expired. Refresh and try again.",
      );
    }
    if (!response.ok || !result.ok) {
      if (
        (response.status === 401 ||
          (response.status === 403 && path.split("?")[0] === "state")) &&
        path !== "login"
      ) {
        billDraft = null;
        billSaving = false;
        state = null;
        closeDrawer();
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
  // The sign-in page already shows why the session ended.
  if ($("#auth-error")?.textContent === message) return;
  clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 4000);
}
async function refresh({ preserveBill = false } = {}) {
  const form = $("#bill-form");
  const recordsQuery = route()[0] === "queue" && route()[1] === "records" && queueRecordsDate ? `?queueRecordDate=${encodeURIComponent(queueRecordsDate)}` : "";
  const outcomeVersion = queueOutcomeVersion;
  const snapshot = await api("state" + recordsQuery);
  if (outcomeVersion !== queueOutcomeVersion) return;
  state = snapshot;
  stateLoadedAt = performance.now();
  document.documentElement.style.setProperty("--bill-color", state.clinic?.billColor || "");
  if (!canManage("billing")) billDraft = null;
  if (preserveBill && form?.isConnected && billDraft && canManage("billing")) {
    updateDraftTotal();
    clinical.updateBillSources(form);
    return;
  }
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
    billChoice = null;
    billDraft = null;
    billSaving = false;
    await refresh();
    go(state.mode === "platform" ? "tenants" : homePage());
  },
});
const mobileSidebar = matchMedia("(max-width: 760px)");
let mobileNavOpen = false;
let sidebarCollapsed = false;
let billingMenuOpen = true;
try {
  sidebarCollapsed = localStorage.getItem("idea.sidebarCollapsed") === "1";
} catch {}
function applySidebarState() {
  const mobile = mobileSidebar.matches;
  document.documentElement.classList.toggle(
    "navigation-hidden",
    Boolean(state) && !mobile && sidebarCollapsed,
  );
  document.body.classList.toggle(
    "mobile-navigation-open",
    Boolean(state) && mobile && mobileNavOpen,
  );
  const sidebar = $(".sidebar");
  if (!sidebar) return;
  sidebar.classList.toggle("open", mobile && mobileNavOpen);
  const hidden = mobile ? !mobileNavOpen : sidebarCollapsed;
  sidebar.inert = hidden;
  sidebar.setAttribute("aria-hidden", String(hidden));
  $(".sidebar-scrim")?.classList.toggle("active", mobile && mobileNavOpen);
  $$('[data-action="sidebar-toggle"]').forEach((button) => {
    button.setAttribute(
      "aria-expanded",
      String(mobile ? mobileNavOpen : !sidebarCollapsed),
    );
    if (button.classList.contains("desktop-menu")) {
      const label = sidebarCollapsed ? "Show menu" : "Hide menu";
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
  const billingExpanded = active === "billing" && billingMenuOpen;
  document.body.classList.remove("auth-page");
  const platform = state.mode === "platform";
  const home = platform ? "tenants" : homePage();
  const links = platform
    ? [
        ["tenants", "Clinics", "clinic"],
      ]
    : [
        ...(canView("overview") ? [["overview", "Overview", "overview"]] : []),
        ...(canView("patients") ? [["patients", "Patients", "patients"]] : []),
        ...(canView("appointments")
          ? [["appointments", "Appointments", "calendar"], ["queue", "Queue", "patients"]]
          : []),
        ...(canClinical() ? [["history", "Clinical history", "history"]] : []),
        ...(canBilling() ? [["billing", "Billing", "billing"]] : []),
        ...(canView("treatments")
          ? [["treatments", "Treatments", "clinic"]]
          : []),
        ...(canOpenMedicines()
          ? [["medicines", "Medicines", "medicine"]]
          : []),
      ];
  document.title = `${platform ? "SaaS admin" : state.clinic.name} · Idea HMS`;
  $("#app").innerHTML =
    `<button class="sidebar-scrim" data-action="close-navigation" tabindex="-1" aria-label="Close navigation"></button>
    <aside class="sidebar" id="clinic-sidebar" aria-label="Workspace navigation">
      <a class="brand" href="#/${home}" aria-label="Idea HMS overview">${brand()}</a>
      <button class="btn ghost icon sidebar-close" data-action="close-navigation" aria-label="Close navigation">${icon("close", 17)}</button>
      <div class="nav-heading">${platform ? "SaaS administration" : "Clinic workspace"}</div>
      <nav aria-label="Main navigation">${links.map(([id, label, ico]) => `<a class="nav-link ${id === active ? "active" : ""}" href="#/${id}" title="${label}" aria-label="${label}" ${id === "billing" ? `data-action="billing-toggle" aria-controls="billing-submenu" aria-expanded="${billingExpanded}"` : ""} ${id === active ? 'aria-current="page"' : ""}>${icon(ico)}<span class="nav-label">${label}</span>${id === "billing" ? `<span class="nav-label nav-chevron">${icon(billingExpanded ? "down" : "chevron", 12)}</span>` : ""}${id === "appointments" ? `<span class="count">${state.appointments.filter((a) => localDate(toDate(a.startsAt)) === localDate() && !["Cancelled", "No show", "Completed"].includes(a.status)).length}</span>` : ""}</a>${id === "billing" ? billingNavigation(billingExpanded) : ""}`).join("")}</nav>
      <div class="sidebar-bottom">${!platform && owner() ? `<div class="nav-heading">Administration</div><a href="#/settings" class="nav-link ${active === "settings" ? "active" : ""}" title="Clinic settings" aria-label="Clinic settings">${icon("settings")}<span class="nav-label">Clinic settings</span></a>` : ""}
      ${state.user.isPlatformAdmin ? button(platform ? "Internal workspace" : "SaaS admin", "workspace-switch", platform ? "clinic" : "platform", "small ghost platform-return", platform ? "clinic" : "overview") : ""}
      <div class="sidebar-footnote">A simpler day at your clinic.<br><span class="small">Idea HMS · v0.2.0</span></div>
      <div class="user-menu"><button class="account-menu" data-action="change-password" aria-label="Change password" title="${esc(state.user.name)} · Change password">${avatar(state.user.name, "tiny")}<span class="account-copy"><strong>${esc(state.user.name)}</strong><small>${esc(state.user.roleName || roleLabel(state.user.role))}</small></span></button><button class="btn ghost icon" data-action="logout" aria-label="Sign out" title="Sign out">${icon("logout", 15)}</button></div></div>
    </aside>
    <main class="app-shell"><header class="topbar">
      <button class="btn navigation-menu mobile-menu plain-sidebar-control" data-action="sidebar-toggle" aria-label="Toggle navigation" aria-controls="clinic-sidebar">${icon("chevron", 20)}</button>
      <button class="btn navigation-menu desktop-menu plain-sidebar-control" data-action="sidebar-toggle" aria-label="Hide menu" aria-controls="clinic-sidebar">${icon("chevron", 20)}</button>
      <span class="top-divider"></span><a class="clinic-switcher" href="#/${home}">${icon(platform ? "shield" : "clinic", 18)}${esc(state.clinic.name)}${icon("down", 13)}</a>
      <span class="spacer"></span>
      <span class="today">${day(new Date())}</span>
    </header><div class="content">${body}</div></main>`;
  applySidebarState();
}
const clinicTypes = ["Clinic", "Private Hospital", "TeleMedicine", "Private Labs", "Other"];
const dateDay = (value) => (value ? day(`${value}T12:00:00+05:30`) : "");
const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
const RENEWAL_NOTICE_DAYS = 30;
const renewalDue = (t) => t.daysToRenewal != null && t.daysToRenewal <= RENEWAL_NOTICE_DAYS;
const renewalPill = (t) => {
  const left = t.daysToRenewal;
  if (left == null) return '<span class="pill">Not set</span>';
  const text = left < 0 ? `Overdue by ${plural(-left, "day")}` : left === 0 ? "Due today" : left <= RENEWAL_NOTICE_DAYS ? `Due in ${plural(left, "day")}` : "Up to date";
  return `<span class="pill ${left <= 0 ? "red" : renewalDue(t) ? "amber" : "green"}">${text}</span>`;
};
const loginCount = (t) => (t.loginLimit ? `${number(t.staffCount)} of ${number(t.loginLimit)}` : `${number(t.staffCount)} · no limit`);
const lastActive = (value) => (value ? `${day(value)}, ${time(value)}` : "Never");
const nextYear = (value) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y + 1, m - 1, d)).toISOString().slice(0, 10);
};
const tenantById = (id) => state.tenants.find((t) => t.tenantId === id);
let tenantTab = "all",
  tenantQuery = "";
// What the administrator should do next. Suspended clinics are already dealt with.
const tenantNeeds = (t) =>
  t.status !== "Active"
    ? []
    : [
        ...(t.daysToRenewal == null ? ["Set a renewal date"] : renewalDue(t) ? ["Renewal"] : []),
        ...(t.loginLimit && t.staffCount >= t.loginLimit ? ["Login limit reached"] : []),
      ];
const tenantTabs = [
  ["all", "All", () => true],
  ["attention", "Needs attention", (t) => tenantNeeds(t).length > 0],
  ["suspended", "Suspended", (t) => t.status === "Suspended"],
];
const shownTenants = () =>
  state.tenants
    .filter(tenantTabs.find(([key]) => key === tenantTab)[2])
    .filter((t) =>
      `${t.name} ${t.workspaceCode} ${t.ownerEmail} ${t.phone || ""} ${t.clinicType || ""}`.toLowerCase().includes(tenantQuery.trim().toLowerCase()),
    )
    .sort((a, b) => (b.status === "Active") - (a.status === "Active") || (a.daysToRenewal ?? -Infinity) - (b.daysToRenewal ?? -Infinity) || a.name.localeCompare(b.name));
function tenantRows() {
  const list = shownTenants();
  if (!state.tenants.length)
    return empty("Add your first clinic", "Create its account and owner login together, then share the sign-in details.", button("Add clinic", "tenant-new", "", "primary", "plus"), "clinic");
  if (!list.length)
    return tenantQuery.trim() ? empty("No matching clinics", "Try another name, email or phone number.", "", "clinic") : empty(tenantTab === "attention" ? "Nothing needs attention" : "No suspended clinics", tenantTab === "attention" ? "Renewals and login limits are all in order." : "Every clinic can use the system.", "", "clinic");
  return `<div class="table-wrap tenant-table"><table><thead><tr><th>Clinic</th><th>Active logins</th><th>Last active</th><th>Yearly renewal</th><th class="right">Actions</th></tr></thead><tbody>${list.map((t) => {
    const id = t.tenantId, full = tenantNeeds(t).includes("Login limit reached");
    return `<tr><td><a class="tenant-name" href="#/tenants/${esc(id)}">${esc(t.name)}</a> ${t.status === "Active" ? "" : pill(t.status)}<div class="tenant-meta">${esc([t.clinicType, t.workspaceCode].filter(Boolean).join(" · "))}</div></td><td data-label="Active logins">${loginCount(t)}${full ? '<div class="tenant-meta">Limit reached</div>' : ""}</td><td data-label="Last active">${esc(t.lastActiveAt ? day(t.lastActiveAt) : "Never")}</td><td data-label="Renewal">${renewalPill(t)}<div class="tenant-meta">${esc(dateDay(t.renewalDate))}</div></td><td class="right">${t.status !== "Active" ? "" : t.daysToRenewal == null ? button("Set date", "tenant-date", id, "small primary") : renewalDue(t) ? button("Record renewal", "tenant-renew", id, "small primary") : ""} <a class="btn small" href="#/tenants/${esc(id)}">Manage</a></td></tr>`;
  }).join("")}</tbody></table></div>`;
}
function tenantsPage() {
  layout(
    `${heading("Clinics", `${plural(state.tenants.length, "clinic")} · ${plural(state.tenants.reduce((sum, t) => sum + t.staffCount, 0), "active login")}`, button("Add clinic", "tenant-new", "", "primary", "plus"))}
    <section class="card"><div class="tenant-tabs" role="group" aria-label="Show clinics">${tenantTabs.map(([key, label, test]) => `<button type="button" class="tab ${key === tenantTab ? "active" : ""}" data-action="tenant-tab" data-id="${key}" aria-pressed="${key === tenantTab}">${label} (${number(state.tenants.filter(test).length)})</button>`).join("")}</div>
    <div class="toolbar"><div class="search-input">${icon("search", 15)}<input id="tenant-search" type="search" placeholder="Search name, email or phone" value="${esc(tenantQuery)}" aria-label="Search clinics"></div></div>
    <div id="tenant-results">${tenantRows()}</div>
    <div class="table-footer"><span>You see totals only. Patient records stay inside each clinic.</span><span class="row">${button("Signup link", "signup-link", "", "small ghost")}${button("Download list", "tenant-export", "", "small ghost")}</span></div></section>`,
    "tenants",
  );
}
const adminActionLabels = {
  "tenant.create": "Clinic added",
  "tenant.update": "Clinic details changed",
  "tenant.status": "Clinic reactivated",
  "tenant.suspend": "Clinic suspended",
  "tenant.renew": "Renewal recorded",
  "login.enable": "Login enabled",
  "login.disable": "Login disabled",
  "login.password": "Password reset",
};
function tenantPage(id) {
  const t = tenantById(id);
  if (!t) return go("tenants");
  const card = (title, action, body, attrs = "") => `<section class="card" ${attrs}><div class="card-head"><h2>${title}</h2>${action}</div>${body}</section>`;
  const history = state.adminHistory.filter((h) => h.targetId === id || t.logins.some((l) => l.userId === h.targetId)).slice(0, 20);
  layout(
    `<div class="breadcrumb"><a href="#/tenants">Clinics</a>${icon("chevron", 11)}<span>${esc(t.name)}</span></div>
    ${heading(t.name, [t.clinicType, t.workspaceCode].filter(Boolean).join(" · "), `${button("Edit", "tenant-edit", id, "", "edit")}${t.status === "Active" ? button("Suspend", "tenant-suspend", id) : button("Reactivate", "tenant-activate", id, "primary")}`)}
    ${t.status === "Suspended" ? `<div class="form-error mb">Suspended: nobody at this clinic can sign in. Reason: ${esc(t.statusReason)}</div>` : ""}
    ${card(
      "Logins",
      `<div class="row"><span class="muted small">${t.loginLimit ? `${loginCount(t)} in use` : `${number(t.staffCount)} active, no limit`}</span>${button("Change limit", "tenant-limit", id, "small")}</div>`,
      `<div class="table-wrap tenant-table"><table id="tenant-logins"><thead><tr><th>Name</th><th>Role</th><th>Last active</th><th class="right">Actions</th></tr></thead><tbody>${t.logins.map((l) => `<tr><td><span class="strong">${esc(l.name)}</span> ${l.active ? "" : '<span class="pill">Disabled</span>'}<div class="tenant-meta">${esc(l.username)}</div></td><td data-label="Role">${esc(l.roleName || roleLabel(l.role))}</td><td data-label="Last active">${esc(lastActive(l.lastActiveAt))}</td><td class="right">${l.active ? button("Reset password", "login-password", `${id}:${l.userId}`, "small ghost") : ""}${l.role === "OWNER" ? "" : l.active ? button("Disable", "login-disable", `${id}:${l.userId}`, "small ghost") : button("Enable", "login-enable", `${id}:${l.userId}`, "small")}</td></tr>`).join("")}</tbody></table></div>`,
    )}
    <div class="settings-grid mt"><div>${card(
      "Yearly renewal",
      renewalPill(t),
      `<div class="card-body">${facts([["Renewal date", esc(dateDay(t.renewalDate) || "Not set")]])}<div class="row mt">${button("Record renewal", "tenant-renew", id, "small primary")}${button(t.renewalDate ? "Change date" : "Set date", "tenant-date", id, "small")}</div>${t.renewals.map((x) => `<div class="receipt-item between"><span>Renewed until ${esc(dateDay(x.renewedUntil))}<span class="tenant-meta">${esc(["Paid " + dateDay(x.paidOn), x.method, x.reference].filter(Boolean).join(" · "))}</span></span><strong>${money(x.amount)}</strong></div>`).join("")}</div>`,
      'id="tenant-renewal"',
    )}</div><div>${card(
      "Account",
      "",
      `<div class="card-body">${facts([
        ["Owner email", esc(t.ownerEmail)],
        ["Phone", esc(t.phone || "Not set")],
        ["Address", esc([t.address, t.pincode].filter(Boolean).join(" - "))],
        ["GSTIN", esc(t.gstNumber)],
        ["Created", esc(day(t.createdAt))],
        ["Usage", `${plural(t.patientCount, "patient")}, ${plural(t.appointmentCount, "appointment")}, ${plural(t.invoiceCount, "bill")}`],
        ["Private notes", t.adminNotes ? `<span class="bill-message">${esc(t.adminNotes)}</span>` : ""],
      ])}</div>`,
    )}</div></div>
    ${history.length ? `<details class="card mt tenant-more"><summary>History of your changes</summary><div class="card-body">${history.map((h) => `<div class="receipt-item between"><span>${esc(adminActionLabels[h.action] || h.action)}${h.targetId === id ? "" : ` · ${esc(t.logins.find((l) => l.userId === h.targetId)?.name || "")}`}</span><span class="small muted">${esc(day(h.createdAt))}, ${esc(time(h.createdAt))}</span></div>`).join("")}</div></details>` : ""}`,
    "tenants",
  );
}
// 80 random bits, without letters and digits that look alike. Meets the owner password rule.
function newPassword() {
  let text;
  do text = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => "abcdefghijkmnpqrstuvwxyz23456789"[n % 32]).join("");
  while (!/[0-9]/.test(text));
  return text.match(/.{4}/g).join("-");
}
const passwordField = (label, extra = "") =>
  `<div class="password-new">${field(label, "password", newPassword(), "text", `required maxlength="200" autocomplete="off" spellcheck="false" autocapitalize="off" ${extra}`)}${button("New password", "password-generate")}</div>`;
// Shown once, right after a password is set: nobody can read it again later.
function signInDetails(title, name, username, password) {
  drawer(
    title,
    "Share these details privately. The password cannot be shown again.",
    `${area("Sign-in details", "signInDetails", `${name}\nAddress: ${location.origin}\nUsername: ${username}\nPassword: ${password}`, 'id="sign-in-details" readonly rows="5"')}<div class="row mt">${button("Copy details", "sign-in-copy", "", "primary")}</div>`,
    null,
    null,
  );
}
// "St. Mary's Hospital" becomes st-mary-s-hospital, or st-mary-s-hospital-2 when that is taken.
function workspaceFor(name) {
  const base = name.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 24).replace(/^-+|-+$/g, "") || "clinic";
  const taken = new Set(state.tenants.map((t) => t.workspaceCode));
  const start = base.length < 3 ? `${base}-clinic` : base;
  let code = start;
  for (let n = 2; taken.has(code); n++) code = `${start}-${n}`;
  return code;
}
function tenantForm(id = "") {
  const t = tenantById(id);
  drawer(
    t ? "Edit clinic" : "Add clinic",
    t ? "The clinic's owner can also change its name and contact details." : "Creates the clinic and its owner login together.",
    `<div class="form-stack">${field("Clinic or hospital name", "clinicName", t?.name || "", "text", 'required maxlength="200"')}<div class="form-grid">${select("Type", "clinicType", t && !t.clinicType ? [["", "Not set"], ...clinicTypes] : clinicTypes, t?.clinicType || (t ? "" : "Clinic"))}${field("Phone number", "phone", t?.phone || "", "tel", `${t ? "" : "required"} maxlength="30"`)}</div>${
      t ? "" : `<div class="form-grid">${field("Owner name", "ownerName", "", "text", 'required maxlength="200" autocomplete="off"')}${field("Owner email (used to sign in)", "email", "", "email", 'required maxlength="200" autocomplete="off"')}</div>${passwordField("Owner password", 'minlength="14"')}`
    }<div class="form-grid">${field("Login limit · empty for no limit", "loginLimit", t?.loginLimit || "", "number", 'min="1" max="9999" step="1"')}${field("Yearly renewal date", "renewalDate", t ? t.renewalDate || "" : nextYear(state.today), "date", 'min="2000-01-01" max="2100-12-31"')}</div>
    <details class="tenant-more" ${t ? "open" : ""}><summary>More details · optional</summary><div class="form-stack">${t ? "" : field("Workspace ID · made from the name", "workspaceCode", "", "text", 'maxlength="30" autocomplete="off"')}${area("Address", "address", t?.address || "", 'maxlength="2000" rows="2"')}<div class="form-grid">${field("Pincode", "pincode", t?.pincode || "", "text", 'inputmode="numeric" maxlength="6"')}${field("GST number", "gstNumber", t?.gstNumber || "", "text", 'maxlength="15" autocomplete="off"')}</div>${area("Private notes · only you see these", "adminNotes", t?.adminNotes || "", 'maxlength="2000" rows="3"')}</div></details></div>`,
    t ? "Save clinic" : "Create clinic",
    async (data, key) => {
      if (t) {
        const changed = Object.fromEntries(Object.entries(data).filter(([name, value]) => value !== String((name === "clinicName" ? t.name : t[name]) ?? "")));
        await mutate("tenant.update", { ...changed, tenantId: id }, key);
        closeDrawer();
        return notify("Clinic saved.");
      }
      await mutate("tenant.create", { ...data, workspaceCode: data.workspaceCode.trim() || workspaceFor(data.clinicName), confirmPassword: data.password }, key);
      closeDrawer();
      signInDetails("Clinic created", data.clinicName.trim(), data.email.trim().toLowerCase(), data.password);
    },
    true,
  );
  const form = $("#drawer-form"), code = $('[name="workspaceCode"]', form);
  if (code)
    form.elements.clinicName.addEventListener("input", (event) => {
      code.placeholder = event.target.value.trim() ? workspaceFor(event.target.value) : "";
    });
}
const tenantDateForm = (id) =>
  simpleAction("Yearly renewal date", tenantById(id).name, `${field("Renewal date", "renewalDate", tenantById(id).renewalDate || nextYear(state.today), "date", 'required min="2000-01-01" max="2100-12-31"')}<div class="info-box mt">You get a reminder here from ${RENEWAL_NOTICE_DAYS} days before. The clinic is never blocked automatically.</div>`, "Save date", "tenant.update", { tenantId: id });
const tenantLimitForm = (id) =>
  simpleAction("Login limit", tenantById(id).name, `${field("Most active logins · empty for no limit", "loginLimit", tenantById(id).loginLimit || "", "number", 'min="1" max="9999" step="1"')}<div class="info-box mt">${plural(tenantById(id).staffCount, "login")} active now, the owner included. A lower limit stops new logins; it does not disable existing ones.</div>`, "Save limit", "tenant.update", { tenantId: id });
function renewalForm(id) {
  const t = tenantById(id);
  // Continue from the old date when it is recent, so a late payment does not move the clinic's year.
  let next = nextYear(t.renewalDate || state.today);
  if (next <= state.today) next = nextYear(state.today);
  simpleAction(
    "Record renewal",
    `${t.name} · current renewal date: ${dateDay(t.renewalDate) || "not set"}`,
    `<div class="form-grid">${field("Paid on", "paidOn", state.today, "date", "required")}${field("Next renewal date", "renewedUntil", next, "date", 'required max="2100-12-31"')}${field("Amount received", "amount", "", "number", 'required min="0" max="99999999" step="0.01"')}${select("Payment method", "method", ["UPI", "Bank transfer", "Card", "Cash", "Other"])}${field("Reference · optional", "reference", "", "text", 'maxlength="200"', true)}</div><div class="info-box mt">This is your own record. The clinic does not see it, and no money is collected here.</div>`,
    "Record renewal",
    "tenant.renew",
    { tenantId: id },
  );
}
function loginPasswordForm(tenantId, userId) {
  const t = tenantById(tenantId), login = t.logins.find((l) => l.userId === userId);
  drawer(
    "Reset password",
    `${login.name} · ${login.username}`,
    `<div class="form-stack">${passwordField("New password", login.role === "OWNER" ? 'minlength="14"' : "")}<div class="info-box">This person is signed out everywhere and must use the new password.</div></div>`,
    "Reset password",
    async (data, key) => {
      await mutate("login.password", { tenantId, userId, newPassword: data.password, confirmPassword: data.password }, key);
      closeDrawer();
      signInDetails("Password reset", t.name, login.username, data.password);
    },
  );
}
function exportTenants() {
  // A leading apostrophe stops a spreadsheet from running a name as a formula.
  const cell = (value) => {
    const text = String(value ?? "");
    return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
  };
  const rows = [
    ["Clinic", "Workspace ID", "Type", "Owner email", "Phone", "Status", "Created", "Renewal date", "Active logins", "Login limit", "Patients", "Appointments", "Bills", "Last active"],
    ...shownTenants().map((t) => [t.name, t.workspaceCode, t.clinicType, t.ownerEmail, t.phone, t.status, localDate(toDate(t.createdAt)), t.renewalDate, t.staffCount, t.loginLimit, t.patientCount, t.appointmentCount, t.invoiceCount, t.lastActiveAt ? localDate(toDate(t.lastActiveAt)) : ""]),
  ];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  link.download = `idea-hms-clinics-${state.today}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const queueNumber = (entry) => String(entry.tokenNumber).padStart(3, "0");
const queueSearchField = () => field("Search queue", "queueSearch", queueSearch, "search",
  'id="queue-search" placeholder="Name, patient ID, phone or token"');
const queueStatuses = ["All", "Waiting", ["Skipped", "Not appeared"], "Completed"];
function queueSearchMatches(entry) {
  const query = queueSearch.trim().toLowerCase();
  if (!query) return true;
  const person = patient(entry.patientId);
  const fields = [person?.name, person?.mrn, person?.phone, String(entry.tokenNumber), queueNumber(entry)];
  const phoneQuery = /^[+\d()\s.-]+$/.test(query) ? query.replace(/\D/g, "") : "";
  return fields.some(value => String(value ?? "").toLowerCase().includes(query))
    || (Boolean(phoneQuery) && String(person?.phone ?? "").replace(/\D/g, "").includes(phoneQuery));
}
function queueToken(entry) {
  const card = patient(entry.patientId)?.hasHospitalCard === "Y";
  return `${card ? '<span class="queue-card-dot" role="img" aria-label="Has hospital card" title="Has hospital card"></span>' : ""}${queueNumber(entry)}`;
}
const hospitalCardField = (checked = false) => `<label class="advance-option"><input type="checkbox" name="hasHospitalCard" value="yes"${checked ? " checked" : ""}> Has hospital card</label>`;
function queueArrivalMessage(id) {
  const entry = state?.queue?.find((item) => item.queueEntryId === id);
  if (!entry) return "Arrival recorded.";
  return `Token ${queueNumber(entry)} ${entry.status === "Called" ? "is already called" : "is waiting"}.`;
}
function queueNow() {
  return Number(toDate(state.serverNow)) + Math.max(0, performance.now() - stateLoadedAt);
}
function queueDuration(arrival, stop = "") {
  if(!arrival || !Number.isFinite(Number(toDate(arrival))) || (stop && !Number.isFinite(Number(toDate(stop)))))return "Not recorded";
  const seconds = Math.max(0, Math.floor(((stop ? Number(toDate(stop)) : queueNow()) - Number(toDate(arrival))) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
}
function updateQueueTimers() {
  if (!state || route()[0] !== "queue") return;
  $$('[data-queue-wait]').forEach((el) => {
    const value = queueDuration(el.dataset.queueWait, el.dataset.queueStop);
    if (el.textContent !== value) el.textContent = value;
  });
}
const queueReasonField = (value="") => area("Reason for visit · optional", "reason", value, 'aria-label="Reason for visit · optional" maxlength="1000" rows="2" placeholder="What the patient came for, e.g. consultation or follow-up"');
function queueReasonView(entry,edit=false) {
  return `<div>${entry.reason?esc(entry.reason):'<span class="muted small">Not recorded</span>'}${edit?button(entry.reason?'Edit reason':'Add reason','queue-reason',entry.queueEntryId,'small ghost'):''}</div>`;
}
function queueTime(entry,kind) {
  // Dataset values are strings; normalize epoch timestamps before storing them in HTML.
  const timestamp=value=>{const date=toDate(value);return date&&Number.isFinite(date.getTime())?date.toISOString():'';};
  const stop=entry.calledAt||entry.finishedAt;
  if(kind==='wait')return `<span data-queue-wait="${timestamp(entry.arrivedAt)}" data-queue-stop="${timestamp(stop)}">${queueDuration(entry.arrivedAt,stop)}</span>`;
  if(kind==='after')return entry.calledAt?`<span data-queue-wait="${timestamp(entry.calledAt)}" data-queue-stop="${timestamp(entry.finishedAt)}">${queueDuration(entry.calledAt,entry.finishedAt)}</span>`:'Not called';
  return `<span data-queue-wait="${timestamp(entry.arrivedAt)}" data-queue-stop="${timestamp(entry.finishedAt)}">${queueDuration(entry.arrivedAt,entry.finishedAt)}</span>`;
}
function queueRecordPatient(entry,showDetails=false) {
  return `${patientName(patient(entry.patientId))}<p class="small queue-record-reason"><strong>Reason:</strong> ${esc(entry.reason||'Not recorded')}</p>${entry.completionNote?`<p class="small queue-record-reason"><strong>Completed:</strong> ${esc(entry.completionNote)}</p>`:''}${showDetails?queueRecordDetails(entry):''}`;
}
function queueCompletedPanel(entries) {
  const completed = entries.filter(entry => entry.status === "Completed")
    .sort((a, b) => Number(toDate(b.finishedAt)) - Number(toDate(a.finishedAt)));
  if (!completed.length) return "";

  return `<section class="card mt" id="queue-completed">
    <div class="card-head">
      <h2>Completed today (${completed.length})</h2>
      <a class="text-btn" href="#/queue/records">All queue records</a>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Token</th><th>Patient / reason</th><th>Finished</th><th>Time in queue</th></tr></thead>
      <tbody>${completed.map(entry => `<tr>
        <td class="mono">${queueToken(entry)}</td><td>${queueRecordPatient(entry)}</td>
        <td>${esc(time(entry.finishedAt))}</td><td>${queueTime(entry, "total")}</td>
      </tr>`).join("")}</tbody>
    </table></div>
  </section>`;
}
function queueOutcomeButtons(entry) {
  const id = entry.queueEntryId;
  const actions = entry.status === "Skipped"
    ? button("Return to queue", "queue-return", id, "small primary")
    : `${button("Done", "queue-done", id, "small primary", "check")}${button("Not appeared", "queue-skip", id, "small")}`;
  return `<div class="queue-outcomes">${actions}${button("Cancel", "queue-cancel", id, "small danger")}</div>`;
}
async function saveQueueOutcome(action, payload) {
  const out = await api("action", { action, payload, requestKey: crypto.randomUUID() });
  const entry = state?.queue?.find(row => row.queueEntryId === out.id);
  if (!entry || !out.queueOutcome) {
    await refresh();
    return out;
  }

  // Apply the saved result before waiting for another full clinic snapshot.
  queueOutcomeVersion++;
  Object.assign(entry, out.queueOutcome);
  const record = state.queueRecords?.find(row => row.queueEntryId === out.id);
  if (record) {
    const previousStatus = record.status;
    Object.assign(record, out.queueOutcome);
    const summary = state.queueSummary;
    if (summary && ["Waiting", "Called"].includes(previousStatus)) {
      summary.waiting--;
      if (previousStatus === "Called") summary.called--;
      summary[record.status === "Completed" ? "completed" : "skipped"]++;
    }
  }
  render();
  return out;
}
function queuePatientControls(entry, atFront) {
  const id = entry.queueEntryId;
  const moved = entry.priorityOrder > 0;
  const urgent = entry.isUrgent === "Y";
  const move = moved && atFront
    ? '<button type="button" class="btn small queue-already-front" title="Already at the front" disabled>Move to front</button>'
    : button("Move to front", "queue-prioritize", id, "small");
  const urgency = button(urgent ? "Mark as normal" : "Mark as urgent", urgent ? "queue-mark-normal" : "queue-mark-urgent", id, "small");
  const undo = moved ? `<button type="button" class="btn small ghost queue-undo" data-action="queue-priority-undo" data-id="${esc(id)}" aria-label="Undo priority" title="Undo priority">${icon("undo", 15)}</button>` : "";
  return `<div class="queue-patient-controls">${move}${urgency}${undo}</div>`;
}
const todayQueueEntries = () => [...(state.queue || [])].sort((a, b) => Number(a.tokenNumber) - Number(b.tokenNumber));
const queueWaiting = entries => entries.filter(entry => entry.status === "Waiting").sort((a, b) =>
  (Number(b.priorityOrder || 0) - Number(a.priorityOrder || 0)) ||
  (Number(toDate(a.arrivedAt)) - Number(toDate(b.arrivedAt))) ||
  (Number(a.tokenNumber) - Number(b.tokenNumber))
);
function updateQueueResults() {
  const results = $("#queue-results");
  if (!results) return;
  const section = route()[1];
  if (section === "records") { results.innerHTML = queueRecordResults(); return; }
  const entries = todayQueueEntries();
  results.innerHTML = queueWorklists(entries, queueWaiting(entries), canManage("appointments"));
}
function queuePage() {
  const section = route()[1];
  if (section === "records") return queueRecordsPage();
  if (section) return go("queue");
  const entries = todayQueueEntries();
  const waiting = queueWaiting(entries);
  const current = entries.find((entry) => entry.status === "Called");
  const manage = canManage("appointments");
  if(queueCompletionDraft.entryId!==current?.queueEntryId||queueCompletionDraft.userId!==state.user.userId)queueCompletionDraft={entryId:current?.queueEntryId,userId:state.user.userId,note:""};
  const wait = (entry) => queueTime(entry,'wait');
  layout(`${heading("Queue", `${day(state.queueDate + "T12:00:00+05:30")}`, manage ? button("Add patient", "queue-add", "", "primary", "plus") : "")}${queueTabs()}
    <section class="card queue-current" id="queue-current" aria-live="polite"><div class="card-head"><h2>Now calling</h2>${!current && manage ? `<button type="button" class="btn primary" data-action="queue-next" ${waiting.length ? "" : "disabled"}>Call next</button>` : ""}</div><div class="card-body">${current ? `<div class="queue-current-patient"><strong class="queue-token">${queueToken(current)}</strong><div><div class="row"><h2>${esc(patient(current.patientId).name)}</h2>${pill(current.isUrgent === "Y" ? "Urgent" : "Normal")}</div><p class="muted">${esc(patient(current.patientId).phone)} · Arrived ${esc(time(current.arrivedAt))}</p><p class="muted small">Called ${esc(time(current.calledAt))} · Waited ${wait(current)}</p><p class="small"><strong>Reason for visit:</strong></p>${queueReasonView(current,manage)}<p class="muted small">After call: ${queueTime(current,'after')}</p>${manage?field('Completion note · optional','queueCompletionNote',queueCompletionDraft.note,'text','id="queue-completion-note" maxlength="1000" placeholder="After the visit, e.g. consultation completed"'):''}</div>${manage ? queueOutcomeButtons(current) : ""}</div>` : '<p class="muted">No patient is being called.</p>'}</div></section>
    <div class="card toolbar queue-filters mt">${queueSearchField()}
      ${select("Queue status", "queueStatus", queueStatuses, queueStatus, 'id="queue-status"')}
    </div>
    <div id="queue-results">${queueWorklists(entries, waiting, manage)}</div>`, "queue");
}
function queueWorklists(entries, waiting, manage) {
  const show = status => queueStatus === "All" || queueStatus === status;
  const skipped = entries.filter(entry => entry.status === "Skipped");
  const patients = [...waiting, ...skipped].filter(entry => show(entry.status) && queueSearchMatches(entry));
  return `${queueStatus !== "Completed" ? `<section class="card mt" id="queue-waiting">
      <div class="card-head"><h2>Queue list (${patients.length})</h2></div>
      ${patients.length ? `<div class="table-wrap"><table class="queue-waiting-table">
        <thead><tr><th>Token</th><th>Patient</th><th>Reason for visit</th><th>Wait time</th><th>Status</th>${manage ? '<th class="queue-outcome-cell">Actions</th>' : ""}</tr></thead>
        <tbody>${patients.map(entry => {
          const p = patient(entry.patientId);
          const absent = entry.status === "Skipped";
          const canEdit = manage && !absent;
          const details = `<span class="muted small queue-row-detail">${esc(p?.phone)}</span>${canEdit ? queuePatientControls(entry, waiting[0] === entry) : ""}`;
          return `<tr data-queue-id="${esc(entry.queueEntryId)}" data-queue-status="${esc(entry.status)}">
            <td class="strong mono">${queueToken(entry)}</td>
            <td class="queue-waiting-patient">${patientName(p, details)}</td>
            <td class="queue-waiting-reason">${queueReasonView(entry, canEdit)}</td>
            <td>${queueTime(entry, "wait")}<span class="muted small queue-row-detail">${absent ? `Marked ${esc(time(entry.finishedAt))}` : `Arrived ${esc(time(entry.arrivedAt))}`}</span></td>
            <td>${absent ? pill("Not appeared") : entry.isUrgent === "Y" ? pill("Urgent") : '<span class="muted">Normal</span>'}</td>
            ${manage ? `<td class="queue-outcome-cell">${queueOutcomeButtons(entry)}</td>` : ""}
          </tr>`;
        }).join("")}</tbody>
      </table></div>` : '<div class="card-body muted">No patients match this queue view.</div>'}
    </section>` : ""}
    ${show("Completed") ? queueCompletedPanel(entries.filter(queueSearchMatches)) || (queueStatus === "Completed" ? '<section class="card mt"><div class="card-body muted">No completed patients match these filters.</div></section>' : "") : ""}`;
}
function queueTabs() {
  const section = route()[1] || "";
  return `<nav class="tabs" aria-label="Queue sections">${[["", "Queue"], ["records", "Records"]]
    .map(([path, label]) => {
      const active = section === path;
      return `<a class="tab${active ? " active" : ""}"${active ? ' aria-current="page"' : ""} href="#/queue${path ? "/" + path : ""}">${label}</a>`;
    }).join("")}</nav>`;
}
function queueRecordDetails(entry) {
  return `<details class="queue-record-details"><summary>Details</summary><dl><dt>Arrival type</dt><dd>${esc(entry.arrivalType||'Not recorded')}</dd><dt>Called at</dt><dd>${esc(time(entry.calledAt))}</dd><dt>Waiting time</dt><dd>${queueTime(entry,'wait')}</dd><dt>Time after call</dt><dd>${queueTime(entry,'after')}</dd></dl></details>`;
}
function queueRecordResults() {
  const all = state.queueRecords || [];
  const records = all.filter(entry => (queueRecordsStatus === "All" || entry.status === queueRecordsStatus) && queueSearchMatches(entry))
    .sort((a, b) => Number(a.tokenNumber) - Number(b.tokenNumber));
  if (!records.length) return `<div class="card-body muted">${all.length ? "No records match these filters." : "No arrivals recorded for this date."}</div>`;
  return `<div class="table-wrap"><table class="queue-records-table">
    <thead><tr><th>Token</th><th>Patient / reason</th><th>Status</th><th>Arrived</th><th>Finished</th><th>Total time</th></tr></thead>
    <tbody>${records.map(entry => `<tr data-record-id="${esc(entry.queueEntryId)}">
      <td>${queueToken(entry)}</td><td>${queueRecordPatient(entry, true)}</td>
      <td>${pill(entry.status === "Skipped" ? "Not appeared" : entry.status)}</td>
      <td>${esc(time(entry.arrivedAt))}</td><td>${esc(time(entry.finishedAt))}</td><td>${queueTime(entry, "total")}</td>
    </tr>`).join("")}</tbody></table></div>`;
}
function queueRecordsPage() {
  const summary = state.queueSummary || {};
  const date = state.queueRecordDate || state.queueDate;
  layout(`${heading("Queue records", "See who came, why they came and when they finished.")}${queueTabs()}
    <div class="stats">${stat("Total visits",number(summary.total||0),"Arrivals recorded","patients")}${stat("Walk-ins",number(summary.walkIns||0),"Without an appointment","patients")}${stat("Appointment arrivals",number(summary.appointments||0),"Patients who checked in","calendar")}${stat("Completed",number(summary.completed||0),"Finished tokens","check")}</div>
    <section class="card"><div class="toolbar queue-filters">${queueSearchField()}
      ${field("Records date", "queueRecordDate", date, "date", `id="queue-record-date" max="${state.queueDate}"`)}
      ${select("Queue status", "queueStatus", [...queueStatuses, "Called", "Cancelled"], queueRecordsStatus, 'id="queue-record-status"')}
      <span class="spacer"></span><span class="muted small">Waiting / called: ${number(summary.waiting||0)} · Not appeared: ${number(summary.skipped||0)} · Cancelled: ${number(summary.cancelled||0)}${summary.unrecorded?` · Arrival type not recorded: ${number(summary.unrecorded)}`:""}</span>
    </div><div id="queue-results">${queueRecordResults()}</div>
    <div class="table-footer">Open Details for calling and waiting times.</div></section>`, "queue");
}
function queueAddForm() {
  if (!canManage("appointments")) return;
  drawer("Add patient to queue", "Choose an existing patient to give them a token.",
    `<div class="form-stack">${patientSelect()}
      ${canManage("patients") ? `<div>${button("Register new patient", "queue-register", "", "small", "plus")}</div>` : ""}
      ${hospitalCardField()}
      ${select("Arrival type", "arrivalType", ["Walk-in", "Appointment"], "Walk-in")}
      <div id="queue-appointment-row" hidden>${select("Today's appointment", "appointmentId", [["", "Select appointment"]], "")}</div>
      ${queueReasonField()}
      <p class="muted small">Arrival time is recorded automatically. The patient joins the end of today's queue.</p>
    </div>`, "Give token",
    async (data, key) => {
      const hasHospitalCard = data.hasHospitalCard === "yes";
      const cardChanged = hasHospitalCard !== (patient(data.patientId)?.hasHospitalCard === "Y");
      const out = await mutate("queue.join", {
        patientId: data.patientId, arrivalType: data.arrivalType, reason: data.reason,
        ...(cardChanged ? { hasHospitalCard } : {}),
        ...(data.arrivalType === "Appointment" ? { appointmentId: data.appointmentId } : {}),
      }, key);
      closeDrawer();go("queue");
      notify(queueArrivalMessage(out.id));
    });
  const form = $("#drawer-form");
  const patientInput = $('[name="patientId"]', form), typeInput = $('[name="arrivalType"]', form), appointmentInput = $('[name="appointmentId"]', form);
  const showAppointment = () => {
    const booked = typeInput.value === "Appointment";
    $("#queue-appointment-row", form).hidden = !booked;
    appointmentInput.required = booked;
  };
  patientInput.addEventListener("change", () => {
    $('[name="hasHospitalCard"]', form).checked = patient(patientInput.value)?.hasHospitalCard === "Y";
    const bookings = state.appointments.filter((appointment) => appointment.patientId === patientInput.value && localDate(toDate(appointment.startsAt)) === state.queueDate && ["Booked", "Checked in"].includes(appointment.status));
    appointmentInput.innerHTML = '<option value="">Select appointment</option>' + bookings.map((appointment) => `<option value="${esc(appointment.appointmentId)}">${esc(time(appointment.startsAt))} · ${esc(memberName(appointment.doctorUserId))}</option>`).join("");
    const active = state.queue.find((entry) => entry.patientId === patientInput.value && ["Waiting", "Called"].includes(entry.status));
    typeInput.value = active?.arrivalType || (bookings.length ? "Appointment" : "Walk-in");
    appointmentInput.value = active?.appointmentId || bookings[0]?.appointmentId || "";
    showAppointment();
    const reason=$('[name="reason"]',form),value=active?.reason??(typeInput.value==='Appointment'?bookings.find(a=>a.appointmentId===appointmentInput.value)?.reason:'')??'';
    reason.value=value;reason.dataset.defaultReason=value;
  });
  const updateReason=()=>{
    showAppointment();const reason=$('[name="reason"]',form);
    if(!reason.value||reason.value===reason.dataset.defaultReason){const next=typeInput.value==='Appointment'?state.appointments.find(a=>a.appointmentId===appointmentInput.value)?.reason||'':'';reason.value=next;reason.dataset.defaultReason=next;}
  };
  typeInput.addEventListener("change", updateReason);appointmentInput.addEventListener("change",updateReason);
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
    .sort(
      (a, b) =>
        toDate(a.startsAt || a.date + "T23:59:00+05:30") -
        toDate(b.startsAt || b.date + "T23:59:00+05:30"),
    )
    .map((a) =>
      a.followUpId
        ? `<tr><td><a href="#/patients/${esc(a.patientId)}/appointments">${patientName(patient(a.patientId))}</a>${a.reason ? `<p class="muted small">${esc(a.reason)}</p>` : ""}</td><td><span class="strong">Time not set</span><div class="muted small">${esc(day(a.date + "T12:00:00+05:30"))}</div></td>${compact ? "" : `<td>${a.doctorUserId ? esc(memberName(a.doctorUserId)) : "Not assigned"}</td>`}<td>${pill("Time not set")}</td><td class="right">${canManage("appointments") ? button("Set time", "followup-book", a.followUpId, "small primary", "calendar") : ""}</td></tr>`
        : `<tr><td><a href="#/patients/${esc(a.patientId)}/appointments">${patientName(patient(a.patientId))}</a></td><td><span class="strong">${esc(time(a.startsAt))}</span><div class="muted small">${compact ? "" : esc(day(a.startsAt))}</div></td>${compact ? "" : `<td>${esc(memberName(a.doctorUserId))}</td>`}<td>${pill(a.status)}</td><td class="right"><div class="row justify-end">${canManage("appointments") && a.status === "Booked" ? button("Check in", "checkin", a.appointmentId, "small") : ""}${canManage("clinical") && (owner() || state.user.role !== "DOCTOR" || a.doctorUserId === state.user.userId) && (a.status === "In consultation" || (["Booked", "Checked in"].includes(a.status) && localDate(toDate(a.startsAt)) === localDate())) ? button(a.status === "In consultation" ? "Open visit" : "Start visit", "visit-start", a.appointmentId, "small primary") : ""}${canManage("appointments") && a.status === "Booked" ? button("Reschedule", "reschedule", a.appointmentId, "small ghost") : ""}${canManage("appointments") && ["Booked", "Checked in"].includes(a.status) ? button("Cancel", "appointment-cancel", a.appointmentId, "small ghost") : ""}${canManage("appointments") && a.status === "Booked" ? button("No show", "no-show", a.appointmentId, "small ghost") : ""}${canClinical() && !["Booked", "Checked in", "In consultation"].includes(a.status) ? `<a class="text-btn" href="#/patients/${esc(a.patientId)}/history">Open patient ${icon("chevron", 12)}</a>` : ""}</div></td></tr>`,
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
  let actions = "";
  if (historyOnly && canOpenMedicines()) {
    actions = `<a class="btn primary" href="#/medicines">${icon("medicine")}Medicines</a>`;
  } else if (!historyOnly && canManage("patients")) {
    actions = button("Register patient", "patient-new", "", "primary", "plus");
  }
  layout(
    `${heading(historyOnly ? "Clinical history" : "Patients", historyOnly ? "Every consultation, connected to the patient." : "One patient record for appointments, care and billing.", actions)}<section class="card"><div class="toolbar"><div class="search-input">${icon("search", 15)}<input id="patient-search" type="search" placeholder="Search name, phone or patient ID" value="${esc(patientQuery)}" aria-label="Search patient records"></div><span class="spacer"></span><span class="muted small">${list.length} ${list.length === 1 ? "patient" : "patients"}</span></div><div id="patient-results">${patientRows(list, historyOnly)}</div><div class="table-footer"><span>Your clinic's patient directory</span><span>Patient records are shared across visits</span></div></section>`,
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
  return `<div class="table-wrap"><table class="patient-directory-table"><thead><tr><th>Patient</th><th>Phone</th>${historyOnly || canView("appointments") ? `<th>Last ${historyOnly ? "consultation" : "appointment"}</th>` : ""}${canBilling() ? '<th class="right">Amount due</th>' : ""}<th class="patient-actions-heading" scope="col" aria-label="Patient options"></th></tr></thead><tbody>${[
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
      return `<tr><td><a href="#/patients/${p.patientId}/${historyOnly ? "history" : "profile"}">${patientName(p)}</a></td><td>${esc(p.phone)}</td>${historyOnly || canView("appointments") ? `<td>${last ? esc(day(last.startedAt || last.startsAt)) : '<span class="muted">No visits yet</span>'}</td>` : ""}${canBilling() ? `<td class="right mono">${money(balance(p.patientId).due)}</td>` : ""}<td class="patient-actions-cell"><div class="patient-row-actions">${canManage("appointments") && !historyOnly ? button("Book", "book", p.patientId, "small", "calendar") : ""} <a class="text-btn" href="#/patients/${p.patientId}/${historyOnly ? "history" : "profile"}">${historyOnly ? "View history" : "Open patient"} ${icon("chevron", 12)}</a></div></td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}
function appointmentsPage() {
  let list = [...state.appointments, ...(state.followUps || [])].filter(
    (a) =>
      !appointmentDate ||
      (a.date || localDate(toDate(a.startsAt))) === appointmentDate,
  );
  if (appointmentStatus)
    list = list.filter((a) => a.status === appointmentStatus);
  if (appointmentDoctor)
    list = list.filter((a) => a.doctorUserId === appointmentDoctor);
  layout(
    `${heading("Appointments", "Book, check in and start a consultation from one place.", canManage("appointments") ? button("Book appointment", "book", "", "primary", "plus") : "")}<section class="card"><div class="toolbar">${field("Date", "filter-date", appointmentDate, "date", 'id="appointment-date"')}${select("Doctor", "filter-doctor", [["", "All doctors"], ...doctors().map((d) => [d.userId, d.displayName])], appointmentDoctor, 'id="appointment-doctor"')}${select("Status", "filter-status", [["", "All statuses"], "Booked", "Time not set", "Checked in", "In consultation", "Completed", "Cancelled", "No show"], appointmentStatus, 'id="appointment-status"')}<span class="spacer"></span>${button("Today", "today", "", "small ghost", "calendar")}</div>${appointmentTable(list)}<div class="table-footer"><span>${list.length} appointments${list.some((a) => a.followUpId) ? " & follow-ups" : ""}</span><span>Set availability in Clinic settings</span></div></section>`,
    "appointments",
  );
}
function invoiceTable(list, showPatient = true) {
  if (!list.length)
    return empty(
      "No bills here yet",
      "Create a bill and record any payment in one page.",
      "",
      "billing",
    );
  return `<div class="table-wrap"><table><thead><tr><th>Bill number</th>${showPatient ? "<th>Patient</th>" : ""}<th>Date</th><th>Status</th><th class="right">Total</th><th class="right">Paid</th><th class="right">Due</th><th class="right">Actions</th></tr></thead><tbody>${[
    ...list,
  ]
    .sort((a, b) => toDate(b.createdAt) - toDate(a.createdAt))
    .map(
      (inv) =>
        `<tr><td><button class="text-btn" data-action="invoice-view" data-id="${inv.invoiceId}">${esc(inv.invoiceNumber || "Draft bill")}</button><p class="invoice-items muted small">${esc(
          state.lines
            .filter((line) => line.invoiceId === inv.invoiceId)
            .map((line) => line.description)
            .join(", "),
        )}</p></td>${showPatient ? `<td><a href="#/patients/${inv.patientId}/billing">${patientName(patient(inv.patientId))}</a></td>` : ""}<td>${esc(day(inv.issuedAt || inv.createdAt))}</td><td>${pill(invoiceStatus(inv))}</td><td class="right mono">${money(inv.total)}</td><td class="right mono">${inv.status === "Issued" ? money(inv.paid) : "—"}</td><td class="right mono">${inv.status === "Issued" ? money(inv.due) : "—"}</td><td class="right">${inv.status === "Draft" && canManage("billing") ? button("Review & issue", "invoice-view", inv.invoiceId, "small primary") : canManage("billing") && inv.status === "Issued" && Number(inv.due) > 0 ? button("Collect payment", "payment", inv.invoiceId, "small primary") : button("View bill", "invoice-view", inv.invoiceId, "small")}</td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}
function billingNavigation(expanded = true) {
  const section = route()[1] || "invoices";
  return `<div class="billing-subnav" id="billing-submenu" role="group" aria-label="Billing sections" ${expanded ? "" : "hidden"}>${[
    ["invoices", "Invoices", "history"],
    ["accounts", "Accounts", "patients"],
  ]
    .map(
      ([key, label, ico]) =>
        `<a class="nav-link ${section === key ? "active" : ""}" href="#/billing/${key}" aria-label="${label}" title="${label}" ${section === key ? 'aria-current="page"' : ""}>${icon(ico, 15)}<span class="nav-label">${label}</span></a>`,
    )
    .join("")}</div>`;
}
function billingTotals() {
  return Object.values(state.balances).reduce(
    (totals, b) => {
      for (const key of Object.keys(totals)) totals[key] += Number(b[key] || 0);
      return totals;
    },
    { due: 0, advance: 0, billed: 0, received: 0, paid: 0, billable: 0 },
  );
}
function accountStatus(b) {
  if (Number(b.due) > 0) return "Balance due";
  if (Number(b.advance) > 0) return "Advance available";
  if (Number(b.billable) > 0) return "Saved items";
  return Number(b.billed) > 0 ? "Settled" : "No bills";
}
function accountPatients() {
  return state.patients
    .filter((p) => {
      const b = balance(p.patientId);
      return (
        `${p.name} ${p.mrn} ${p.phone}`
          .toLowerCase()
          .includes(accountQuery.toLowerCase()) &&
        (accountFilter === "all" ||
          (accountFilter === "due" && Number(b.due) > 0) ||
          (accountFilter === "unbilled" && Number(b.billable) > 0) ||
          (accountFilter === "advance" && Number(b.advance) > 0))
      );
    })
    .sort(
      (a, b) =>
        Number(balance(b.patientId).due) - Number(balance(a.patientId).due) ||
        a.name.localeCompare(b.name),
    );
}
function accountRows(list) {
  if (!list.length)
    return empty(
      "No accounts found",
      state.patients.length
        ? "Try a different name or account filter."
        : "Register a patient to start their running billing account.",
      canManage("patients") && !state.patients.length
        ? button("Register patient", "patient-new", "", "primary", "plus")
        : "",
      "patients",
    );
  return `<div class="table-wrap"><table><thead><tr><th>Patient account</th><th>Charges / treatments</th><th class="right">Total billed</th><th class="right">Paid on bills</th><th class="right">Balance due</th><th class="right">Advance</th><th>Status</th><th></th></tr></thead><tbody>${list
    .map((p) => {
      const b = balance(p.patientId);
      const billIds = new Set(
        state.invoices
          .filter(
            (i) => i.patientId === p.patientId && i.status !== "Cancelled",
          )
          .map((i) => i.invoiceId),
      );
      const names = [
        ...new Set([
          ...(state.charges || [])
            .filter(
              (c) => c.patientId === p.patientId && c.status !== "Cancelled",
            )
            .map((c) => c.description),
          ...state.lines
            .filter((l) => billIds.has(l.invoiceId))
            .map((l) => l.description),
        ]),
      ];
      return `<tr data-account-id="${esc(p.patientId)}"><td><a href="#/billing/accounts/${p.patientId}">${patientName(p)}</a><div class="muted small">${esc(p.phone)}</div></td><td class="account-treatments">${names.length ? esc(names.slice(0, 3).join(", ")) + (names.length > 3 ? ` +${names.length - 3}` : "") : '<span class="muted">No charges yet</span>'}</td><td class="right mono">${money(b.billed)}</td><td class="right mono">${money(b.paid || 0)}</td><td class="right mono strong">${money(b.due)}</td><td class="right mono">${money(b.advance)}</td><td>${pill(accountStatus(b))}</td><td class="right"><a class="btn small" href="#/billing/accounts/${p.patientId}">Open account</a></td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}
function billingPage(section = "invoices", id = "", tab = "charges") {
  if (!canBilling()) return go(homePage());
  if (section === "invoices" && id === "new") return billEditor();
  if (section === "invoices" && id && tab === "edit" &&
      state.invoices.some((i) => i.invoiceId === id && i.status === "Draft") && canManage("billing")) {
    if (billDraft?.invoiceId !== id) return editBill(id);
    return billEditor();
  }
  if (section === "invoices" && id) return invoiceView(id, true);
  if (section === "accounts" && id) return accountPage(id, tab);
  if (section === "payments") return go("billing/accounts");
  const totals = billingTotals();
  if (section === "invoices") {
    let list = state.invoices;
    if (billingFilter === "due")
      list = list.filter((i) => i.status === "Issued" && Number(i.due) > 0);
    if (billingFilter === "draft")
      list = list.filter((i) => i.status === "Draft");
    return layout(
      `${heading("Invoices", "Create bills, record payments and track what is due.", canManage("billing") ? button("Create bill", "invoice-new", "", "primary", "plus") : "")}<div class="stats">${stat("Issued bills", money(totals.billed), "Total of active issued bills", "history")}${stat("Paid on bills", money(totals.paid), "Payments allocated to issued bills", "billing")}${stat("Pending balance", money(totals.due), "Still to be collected", "rupee", totals.due > 0)}${stat("Available advances", money(totals.advance), "Patient credit available to apply", "patients")}</div>${clinical.pending()}<section class="card"><div class="toolbar"><div class="row">${button("All bills", "bill-filter", "all", `small ${billingFilter === "all" ? "primary" : ""}`)}${button("Unpaid / part-paid", "bill-filter", "due", `small ${billingFilter === "due" ? "primary" : ""}`)}${button("Drafts", "bill-filter", "draft", `small ${billingFilter === "draft" ? "primary" : ""}`)}</div><span class="spacer"></span><span class="muted small">${list.length} invoices</span></div>${invoiceTable(list)}<div class="table-footer">Drafts and unbilled charges do not add to patient dues.</div></section>`,
      "billing",
    );
  }
  const list = accountPatients();
  layout(
    `${heading("Accounts", "A running billing account for every patient.", canManage("billing") ? button("Record payment", "advance-new", "", "", "plus") + button("Create bill", "invoice-new", "", "primary", "plus") : "")}<div class="stats">${stat("Available advances", money(totals.advance), "Patient credit for future bills", "patients")}${stat("Total billed", money(totals.billed), "Active issued invoices", "billing")}${stat("Collected", money(totals.received), "Net payments including advances", "rupee")}${stat("Pending balance", money(totals.due), "Unpaid amounts on issued bills", "rupee", totals.due > 0)}</div><section class="card billing-accounts"><div class="toolbar"><div class="search-input">${icon("search", 15)}<input id="account-search" type="search" value="${esc(accountQuery)}" placeholder="Search patient name, phone or ID" aria-label="Search accounts"></div><span class="spacer"></span>${select(
      "Account filter",
      "accountFilter",
      [
        ["all", "All accounts"],
        ["due", "Balance due"],

        ["advance", "Advance available"],
      ],
      accountFilter,
      'id="account-filter"',
    )}</div><div id="account-results">${accountRows(list)}</div><div class="table-footer"><span id="account-count">${list.length} ${list.length === 1 ? "account" : "accounts"}</span><span>Bills, collected money and balances in one account.</span></div></section>`,
    "billing",
  );
}
function receiptGroup(receipt) {
  return (
    receipt.paymentGroupId
      ? state.receipts.filter(
          (r) => r.paymentGroupId === receipt.paymentGroupId,
        )
      : [receipt]
  ).sort((a, b) =>
    a.receiptNumber.localeCompare(b.receiptNumber, undefined, {
      numeric: true,
    }),
  );
}
function paymentsTable(patientId = "") {
  const seen = new Set(),
    entries = [];
  for (const receipt of state.receipts.filter(
    (r) => !patientId || r.patientId === patientId,
  )) {
    const key = receipt.paymentGroupId || receipt.receiptId;
    if (seen.has(key)) continue;
    seen.add(key);
    const group = receiptGroup(receipt);
    entries.push({
      ...group[0],
      type: "Payment",
      amount: group.reduce((sum, r) => sum + Number(r.amount), 0),
      method: [...new Set(group.map((r) => r.method))].join(" + "),
      reference: group
        .map((r) => (r.reference ? `${r.method}: ${r.reference}` : ""))
        .filter(Boolean)
        .join(" · "),
      split: group.length > 1,
    });
  }
  entries.push(
    ...state.refunds
      .filter((r) => !patientId || r.patientId === patientId)
      .map((r) => ({ ...r, type: "Refund" })),
  );
  entries.sort((a, b) => toDate(b.createdAt) - toDate(a.createdAt));
  if (!entries.length)
    return empty(
      "No payments recorded",
      "Receipts and refunds will appear here.",
      "",
      "rupee",
    );
  return `<div class="table-wrap"><table><thead><tr><th>Receipt / type</th><th>Patient</th><th>Date</th><th>Method / reference</th><th class="right">Amount</th><th></th></tr></thead><tbody>${entries.map((r) => `<tr><td>${esc(r.receiptNumber || "Refund")} ${pill(r.split ? "Split payment" : r.type)}</td><td>${patientName(patient(r.patientId))}</td><td>${esc(stamp(r.createdAt))}</td><td>${esc(r.method || r.reason)}${r.reference ? `<p class="muted small">${esc(r.reference)}</p>` : ""}</td><td class="right mono">${r.type === "Refund" ? "−" : ""}${money(r.amount)}</td><td class="right">${r.receiptId ? button("Receipt", "receipt-view", r.receiptId, "small ghost", "print") : ""}</td></tr>`).join("")}</tbody></table></div>`;
}
function accountPage(id) {
  const p = patient(id);
  if (!p)
    return layout(
      empty(
        "Account not found",
        "Choose a patient in this clinic.",
        '<a class="btn" href="#/billing/accounts">Back to accounts</a>',
      ),
      "billing",
    );
  const b = balance(id),
    bills = state.invoices.filter((i) => i.patientId === id);
  const nextBill = [...bills]
    .filter((i) => i.status !== "Cancelled")
    .map((i) => ({ invoice: i, n: nextAppointmentInfo(i) }))
    .filter(
      ({ n }) =>
        n &&
        n.date >= localDate() &&
        !["Cancelled", "No show", "Completed"].includes(n.status),
    )
    .sort((a, b) => a.n.date.localeCompare(b.n.date))[0]?.invoice;
  layout(
    `<div class="breadcrumb"><a href="#/billing/accounts">Accounts</a>${icon("chevron", 11)}<span>${esc(p.name)}</span></div>${heading(`${p.name} · Account`, `${p.mrn} · ${p.phone}`, canManage("billing") ? (Number(b.due) > 0 ? button("Create bill", "invoice-new", id, "", "plus") + button("Collect balance", "advance-new", id, "primary", "rupee") : button("Record advance", "advance-new", id, "", "plus") + button("Create bill", "invoice-new", id, "primary", "plus")) : "")}<div class="stats account-summary">${stat("Total billed", money(b.billed), "Issued bills only", "billing")}${stat("Collected", money(b.received), "Payments less refunds", "check")}${stat("Pending balance", money(b.due), "Still owed on issued bills", "rupee", Number(b.due) > 0)}${stat("Advance available", money(b.advance), "Available for the next bill", "patients")}</div>${nextBill ? nextAppointmentSummary(nextBill) : ""}${Number(b.billable) > 0 ? `<div class="info-box mb">${money(b.billable)} of saved items can be included when you choose Create bill.</div>` : ""}<section class="card mb"><div class="card-head"><h2>Patient bills</h2>${pill(accountStatus(b))}</div>${invoiceTable(bills, false)}<div class="table-footer">Drafts and cancelled bills do not add to the pending balance.</div></section><section class="card"><div class="card-head"><h2>Payments & receipts</h2>${owner() && Number(b.advance) > 0 ? button("Refund advance", "refund", id, "small") : ""}</div>${paymentsTable(id)}</section><div class="row mt"><a class="text-btn" href="#/patients/${id}/billing">Open patient workspace ${icon("chevron", 12)}</a></div>`,
    "billing",
  );
}
function accountInvoiceForm(id) {
  startBill(id, true);
}
function patientCareHistory(id, visits) {
  const files=(state.attachments || []).filter(file=>file.patientId===id);
  const care=(state.billCareRecords||[]).filter(r=>r.patientId===id);
  const records=[...visits,...care].sort((a,b)=>toDate(b.recordedAt||b.startedAt)-toDate(a.recordedAt||a.startedAt));
  const prescriptions=records.filter(r=>{try{return JSON.parse(r.medicationsJson||'[]').length>0||r.prescription;}catch{return Boolean(r.prescription);}});
  if(careHistoryView.patientId!==id)careHistoryView={patientId:id,tab:'visits'};
  const tabs=[['visits','Visits & treatments',records.length],['prescriptions','Prescriptions',prescriptions.length],['files','Reports & images',files.length]];
  const pane=(key,content)=>`<div id="care-${key}" role="tabpanel" aria-labelledby="care-tab-${key}" ${careHistoryView.tab===key?'':'hidden'}>${content}</div>`;
  const visitsBody=records.length?`<div class="timeline care-timeline">${records.map(r=>r.visitId?visitCard(r):clinical.billingHistoryCard(r)).join('')}</div>`:'<div class="card-body muted">No care notes recorded yet. Add consultation or treatment notes while billing to save them here automatically.</div>';
  return `<section class="card patient-care-history mt"><div class="card-head"><div><h2>Care history</h2><p class="muted small">${records.length} care ${records.length===1?'record':'records'} · ${files.length} reports / images</p></div>${canManage('clinical')?button('Record visit','clinical-patient-start',id,'small primary','plus'):''}</div><div class="care-history-tabs" role="tablist" aria-label="Patient care history">${tabs.map(([key,label,count])=>`<button type="button" role="tab" id="care-tab-${key}" aria-controls="care-${key}" aria-label="${label}" aria-selected="${careHistoryView.tab===key}" class="tab ${careHistoryView.tab===key?'active':''}" data-action="patient-care-tab" data-id="${key}">${label} <span class="muted small">(${count})</span></button>`).join('')}</div>${pane('visits',visitsBody+clinical.billOnlyHistory(id))}${pane('prescriptions',clinical.templateTools()+(prescriptions.length?`<div class="timeline">${prescriptions.map(clinical.prescriptionHistoryCard).join('')}</div>`:'<div class="card-body muted">No prescriptions recorded for this patient.</div>'))}${pane('files',`<div class="timeline">${clinical.filesHistory(id)}</div>`)}</section>`;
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
    body = `${canClinical() ? patientCareHistory(id, visits) : ""}<div class="grid-main mt"><section class="card"><div class="card-head"><h2>Patient details</h2>${canManage("patients") ? button("Edit details", "patient-edit", id, "small ghost", "edit") : ""}</div><div class="card-body"><dl class="detail-grid"><div class="detail"><dt>Full name</dt><dd>${esc(p.name)}</dd></div><div class="detail"><dt>Patient ID</dt><dd>${esc(p.mrn)}</dd></div><div class="detail"><dt>Hospital card</dt><dd>${p.hasHospitalCard === "Y" ? "Card issued" : "Card pending"}</dd></div><div class="detail"><dt>Age</dt><dd>${esc(ageLabel(patientAge(p)))}</dd></div><div class="detail"><dt>Sex</dt><dd>${esc(p.sex)}</dd></div><div class="detail"><dt>Phone number</dt><dd>${esc(p.phone)}</dd></div><div class="detail"><dt>Registered on</dt><dd>${esc(day(p.createdAt))}</dd></div><div class="detail"><dt>Address</dt><dd>${esc(p.address || "Not recorded")}</dd></div></dl>${p.healthHistory ? clinical.healthView(p.healthHistory) : ""}</div></section><div class="stack">${canView("appointments") ? `<section class="card"><div class="card-head"><h2>Next appointment</h2>${icon("calendar", 16)}</div><div class="card-body">${next ? `<div class="strong">${esc(day(next.startsAt))} · ${esc(time(next.startsAt))}</div><p class="muted small mt">${esc(memberName(next.doctorUserId))}</p><div class="mt">${pill(next.status)}</div>` : `<p class="muted small mb">No upcoming appointment.</p>${canManage("appointments") ? button("Book appointment", "book", id, "small primary", "plus") : ""}`}</div></section>` : ""}<div class="info-box">${icon("shield", 15)} One patient record connects appointments, consultation history and billing.</div></div></div>`;
  } else if (tab === "appointments")
    body = `<section class="card"><div class="card-head"><h2>Appointment history</h2>${canManage("appointments") ? button("Book appointment", "book", id, "small primary", "plus") : ""}</div>${appointmentTable([...state.appointments, ...(state.followUps || [])].filter((a) => a.patientId === id))}</section>`;
  else if (tab === "history")
    body = patientCareHistory(id, visits);
  else if (tab === "billing")
    body = `<section class="card mb"><div class="card-head"><h2>Patient bills</h2><div class="row"><a class="btn small" href="#/billing/accounts/${id}">Open account</a>${canManage("billing") && Number(b.due) > 0 ? button("Collect balance", "advance-new", id, "small") : ""}${canManage("billing") ? button("Create bill", "invoice-new", id, "small primary", "plus") : ""}</div></div>${invoiceTable(bills, false)}</section><section class="card"><div class="card-head"><h2>Receipts & refunds</h2><div class="row">${owner() && Number(b.advance) > 0 ? button("Refund advance", "refund", id, "small") : ""}${canManage("billing") ? button("Record advance", "advance-new", id, "small", "plus") : ""}</div></div><div class="card-body">${ledger(id)}</div></section>`;
  layout(
    `<div class="breadcrumb"><a href="#/patients">Patients</a>${icon("chevron", 11)}<span>${esc(p.name)}</span></div><section class="patient-hero">${avatar(p.name, "large")}<div><h1>${esc(p.name)}</h1><div class="meta"><span>${esc(ageLabel(patientAge(p)))}, ${esc(p.sex)}</span><span>${esc(p.mrn)}</span><span>${esc(p.phone)}</span></div></div><div class="actions">${canManage("billing") ? button("Create bill", "invoice-new", id, "", "billing") : ""}${canManage("appointments") ? button("Book appointment", "book", id, "primary", "plus") : ""}</div></section>${canBilling() ? `<div class="patient-summary"><div><div class="summary-label">Amount due</div><div class="summary-value">${money(b.due)}</div></div><div><div class="summary-label">Advance available</div><div class="summary-value">${money(b.advance)}</div></div><div><div class="summary-label">Total billed</div><div class="summary-value">${money(b.billed)}</div></div><div><div class="summary-label">Net payments</div><div class="summary-value">${money(b.received)}</div></div><div class="status-note">${Number(b.due) > 0 ? "An outstanding balance is carried forward." : Number(b.billable) > 0 ? "Unbilled charges are waiting in the patient account." : "The patient account is up to date."}</div></div>` : ""}<div class="tabs" role="tablist">${tabs.map(([t, l]) => `<a role="tab" aria-selected="${t === tab}" href="#/patients/${id}/${t}" class="tab ${t === tab ? "active" : ""}">${l}</a>`).join("")}</div>${body}`,
    "patients",
  );
}
function visitCard(v) {
  const fields = [
    ["Patient note", clinical.visitNote(v)],
    ["Vitals", v.vitals],
  ].filter(([, value]) => value);
  const canEdit =
    canManage("clinical") &&
    (owner() ||
      state.user.role !== "DOCTOR" ||
      v.doctorUserId === state.user.userId);
  return `<article class="visit-card"><div class="visit-head between"><div><h3>${esc(day(v.startedAt))} <span class="muted small">· ${esc(time(v.startedAt))}</span></h3><p class="muted small gap-top-5">${esc(memberName(v.doctorUserId))}</p></div><div class="row">${pill(v.status)}${canEdit ? button(v.status === "Completed" ? "Add amendment" : "Open consultation", v.status === "Completed" ? "visit-amend" : "visit-edit", v.visitId, "small", v.status === "Completed" ? "plus" : "edit") : ""}</div></div>${fields.length || v.followUp ? `<dl class="visit-fields">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}${v.followUp ? `<div><dt>Follow-up</dt><dd>${esc(day(v.followUp))}</dd></div>` : ""}</dl>` : '<div class="card-body muted small">Consultation in progress. Clinical notes have not been saved yet.</div>'}${state.amendments
    .filter((a) => a.visitId === v.visitId)
    .map(
      (a) =>
        `<div class="amendment"><strong>Amendment · ${esc(stamp(a.createdAt))}</strong><br>${esc(a.note)}<br><span class="muted small">${esc(memberName(a.userId))}</span></div>`,
    )
    .join("")}${clinical.visitDetails(v,canEdit,false)}</article>`;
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
function medicineTabs(active) {
  if (!canManage("clinical")) return "";
  const link = (key, href, label) => `<a class="tab ${key === active ? "active" : ""}" href="${href}" ${key === active ? 'aria-current="page"' : ""}>${label}</a>`;
  return `<nav class="tabs" aria-label="Medicine sections">${link("list", "#/medicines", "Medicine list")}${link("templates", "#/medicines/templates", "Prescription templates")}</nav>`;
}
function medicineTemplatesPage() {
  layout(
    `${heading("Prescription templates", "Save medicine lists to reuse while billing.", button("Create template", "clinical-template-new", "", "primary", "plus"))}${medicineTabs("templates")}<section class="card"><div class="card-body">${clinical.templateListContent()}</div></section>`,
    "medicines",
  );
}
function cataloguePage(kind = "service") {
  const medicine = kind === "medicine",
    module = medicine ? "medicines" : "services";
  const prescribingOnly = medicine && !canView("medicines");
  const items = prescribingOnly ? state.prescribingMedicines : state[module];
  const records = [...(items || [])].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const stockMode = medicine && !prescribingOnly && clinical.pharmacy();
  const manage = canManage(medicine ? "medicines" : "treatments"),
    noun = medicine ? "medicine" : "treatment";
  const rows = records
    .map(
      (record) =>
        `<tr><td><strong>${esc(record.name)}</strong>${medicine ? `<div class="muted small">${esc(record.unit || "tablet")}</div>` : ""}${record.description ? `<p class="muted small">${esc(record.description)}</p>` : ""}</td>${medicine ? "" : `<td>${esc(record.unit || "procedure")}</td>`}${!medicine || stockMode ? `<td class="right mono">${medicine && record.unitPrice==null ? '<span class="muted small">Price not set</span>' : money(record.unitPrice)}</td>` : ""}${stockMode ? `<td class="right"><button type="button" class="text-btn" data-action="medicine-stock" data-id="${esc(record.serviceId)}" aria-label="Stock">${esc(Number(record.availableStock || 0))} ${esc(record.unit)}</button>${Number(record.expiredStock) > 0 ? `<div class="small">${esc(Number(record.expiredStock))} expired</div>` : ""}</td>` : ""}<td>${pill(prescribingOnly || record.active === "Y" ? "Active" : "Archived")}</td>${manage ? `<td class="right"><div class="row justify-end">${medicine && clinical.pharmacy() && record.active === "Y" ? button("Add stock", "medicine-stock-add", record.serviceId, "small") : ""}${button("Edit", medicine ? "medicine-edit" : "service-edit", record.serviceId, "small ghost", "edit")}${button(record.active === "Y" ? "Archive" : "Reactivate", medicine ? "medicine-status" : "service-status", record.serviceId, "small ghost")}</div></td>` : ""}</tr>`,
    )
    .join("");
  layout(
    `${heading(medicine ? "Medicines" : "Treatments", medicine ? (prescribingOnly ? "Browse active medicines for prescribing." : stockMode?"Manage medicines, stock, batches and expiry dates.":"Save medicines for prescriptions. No stock or medicine charges.") : "Add treatments and services, choose their units and set billing rates.")}${medicine ? medicineTabs("list") : ""}<section class="card catalogue-card" id="${module}-prices"><div class="card-head"><h2>${medicine ? "Medicine list" : "Treatment list"}</h2>${manage ? button(`Add ${noun}`, medicine ? "medicine-new" : "service-new", "", "small primary", "plus") : ""}</div>${records.length ? `<div class="table-wrap"><table><thead><tr><th>${medicine ? "Medicine" : "Treatment"}</th>${medicine ? "" : "<th>Unit</th>"}${!medicine || stockMode ? '<th class="right">Rate (₹)</th>' : ""}${stockMode ? '<th class="right">Available stock</th>' : ""}<th>Status</th>${manage ? '<th class="right">Actions</th>' : ""}</tr></thead><tbody>${rows}</tbody></table></div>` : empty(`No ${medicine ? "medicines" : "treatments"} added`, manage ? (medicine ? "Add medicine names and units for prescriptions. A selling price is optional." : `Add a ${noun} name, unit and rate once, then select it when creating a bill.`) : `Ask your clinic owner to add ${medicine ? "medicines" : "treatments"} or give you Manage access.`, manage ? button(`Add first ${noun}`, medicine ? "medicine-new" : "service-new", "", "primary", "plus") : "", medicine ? "medicine" : "clinic")}<div class="table-footer"><span>${records.length} ${medicine ? "medicine" : "treatment"}${records.length === 1 ? "" : "s"}</span><span>${medicine ? (prescribingOnly ? "" : stockMode?"Expired batches are excluded. Issued bills reduce stock; cancellations return it.":"Prescription list only. Enable the in-house pharmacy in Clinic settings to supply medicines.") : "Changes apply to new bills. Existing bills retain their saved units and prices."}</span></div></section>`,
    medicine ? "medicines" : "treatments",
  );
}
function medicineStockView(id) {
  const medicine = (state.medicines || []).find((item) => item.serviceId === id);
  if (!medicine || !canView("medicines")) return;
  const batches = (state.medicineBatches || []).filter((batch) => batch.serviceId === id)
    .sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)));
  const status = (batch) => {
    const expires = localDate(toDate(batch.expiryDate));
    if (expires < localDate()) return "Expired";
    if (Number(batch.onHand) <= 0) return "Out of stock";
    const remaining = (toDate(expires + "T12:00:00+05:30") - toDate(localDate() + "T12:00:00+05:30")) / 86400000;
    return remaining <= 30 ? "Expiring soon" : "Available";
  };
  drawer(`${medicine.name} · Stock`, `Available: ${Number(medicine.availableStock || 0)} ${medicine.unit}. Expired stock: ${Number(medicine.expiredStock || 0)}.`,
    `${batches.length ? `<div class="table-wrap"><table><thead><tr><th>Batch</th><th>Expiry</th><th class="right">Opening</th><th class="right">On hand</th><th>Status</th></tr></thead><tbody>${batches.map((batch) => `<tr><td>${esc(batch.batchNumber)}</td><td>${esc(day(batch.expiryDate))}</td><td class="right">${esc(Number(batch.openingQuantity))}</td><td class="right">${esc(Number(batch.onHand))} ${esc(batch.unit)}</td><td>${pill(status(batch))}</td></tr>`).join("")}</tbody></table></div>` : empty("No stock entered", "Add the stock you already have before billing this medicine.")}<p class="muted small mt">Billing uses the earliest-expiring valid batch first. Draft bills do not reserve stock. Expired batches remain recorded and cannot be billed.</p>${canManage("medicines") && clinical.pharmacy() && medicine.active === "Y" ? `<div class="mt">${button("Add stock", "medicine-stock-add", id, "primary", "plus")}</div>` : ""}`,
    null, null, true);
}
function medicineStockForm(id) {
  const medicine = (state.medicines || []).find((item) => item.serviceId === id);
  if (!medicine || !canManage("medicines")) return;
  simpleAction("Add stock", `${medicine.name} · ${medicine.unit}. Use the same unit as billing.`,
    `<div class="form-stack">${field("Quantity to add", "quantity", "", "number", 'required min="0.01" max="99999999" step="0.01"')}${field("Batch number", "batchNumber", "", "text", 'required maxlength="60"')}${field("Expiry date", "expiryDate", "", "date", "required")}<p class="muted small">For an existing batch, enter its same batch number and expiry. Expired stock can be recorded, but cannot be billed.</p></div>`,
    "Add stock", "medicine.stock.add", {serviceId:id});
}
function serviceUnitOptions(current) {
  const units = new Map([
    ["consultation", "Consultation"],
    ["visit", "Visit"],
    ["session", "Session"],
    ["procedure", "Procedure"],
    ["sitting", "Sitting"],
    ["test", "Test"],
    ["scan", "Scan"],
    ["x-ray", "X-ray"],
    ["day", "Day"],
    ["hour", "Hour"],
    ["minute", "Minute"],
    ["item", "Item"],
    ["pcs", "Pieces (pcs)"],
    ["pair", "Pair"],
    ["set", "Set"],
    ["pack", "Pack"],
    ["box", "Box"],
    ["bottle", "Bottle"],
    ["strip", "Strip"],
    ["tablet", "Tablet"],
    ["capsule", "Capsule"],
    ["dose", "Dose"],
    ["ml", "Millilitre (ml)"],
    ["l", "Litre (l)"],
    ["mg", "Milligram (mg)"],
    ["g", "Gram (g)"],
    ["kg", "Kilogram (kg)"],
    ["tooth", "Tooth"],
    ["surface", "Surface"],
    ["root", "Root"],
    ["canal", "Canal"],
    ["quadrant", "Quadrant"],
    ["arch", "Arch"],
    ["jaw", "Jaw"],
  ]);
  for (const unit of [
    current,
    ...[...(state.services || []), ...(state.medicines || [])].map(
      (service) => service.unit,
    ),
  ]) {
    if (unit && !units.has(unit)) units.set(unit, unit);
  }
  return [...units].sort((a, b) => a[1].localeCompare(b[1]));
}
function serviceForm(id = "", kind = "service") {
  const medicine = kind === "medicine",
    module = medicine ? "medicines" : "services";
  if (!canManage(medicine ? "medicines" : "treatments")) return;
  const service = (state[module] || []).find((item) => item.serviceId === id);
  if (id && !service) return;
  const noun = medicine ? "medicine" : "treatment",
    defaultUnit = medicine ? "tablet" : "procedure";
  simpleAction(
    service ? `Edit ${noun}` : `Add ${noun}`,
    medicine
      ? "Save the medicine name and unit for prescriptions. Price is optional."
      : "Set the treatment name, billing unit and rate.",
    `<div class="form-stack">${field(medicine ? "Medicine name" : "Treatment name", "name", service?.name || "", "text", 'required maxlength="200"')}${area(medicine ? "Strength / details · optional" : "Description · optional", "description", service?.description || "", 'maxlength="2000"')}${medicine && service?.hasStockHistory ? `${field("Unit", "unit", service.unit, "text", "readonly")}<p class="muted small">The unit is fixed after stock is entered. Add a separate medicine to use another unit.</p>` : select("Unit", "unit", serviceUnitOptions(service?.unit), service?.unit || defaultUnit, "required")}${medicine && !clinical.pharmacy() ? `<p class="muted small">Prescription list only. No price or stock is required.</p>` : `${field("Rate per unit (₹)", "unitPrice", service?.unitPrice==null ? "" : Number(service.unitPrice), "number", `${medicine ? "" : "required "}min="0" max="99999999" step="0.01"`)}${medicine ? '<p class="muted small">Price is optional for prescriptions. Leave it blank if unknown; enter the selling price when billing medicine supplied here.</p>' : ""}`}${select(
      "Status",
      "active",
      [
        ["Y", "Active"],
        ["N", "Archived"],
      ],
      service?.active || "Y",
    )}${medicine && !service && clinical.pharmacy() ? `<fieldset class="module-access"><legend>Opening stock</legend><div class="form-stack">${field("Opening stock", "openingStock", "0", "number", 'required min="0" max="99999999" step="0.01"')}${field("Batch number", "batchNumber", "", "text", 'maxlength="60"')}${field("Expiry date", "expiryDate", "", "date")}<p class="muted small">Enter the quantity already available in the selected unit. Batch number and expiry are required when opening stock is greater than zero. Add further batches with Add stock.</p></div></fieldset>` : ""}<div class="info-box">${medicine ? "Active medicines can be selected in prescriptions without a price. Saved bills retain their original prices." : "Only active items can be added to new bills. Updating or archiving an item leaves existing bills unchanged."}</div></div>`,
    service ? `Save ${noun}` : `Add ${noun}`,
    medicine ? "medicine.save" : "service.save",
    service ? { serviceId: id } : {},
  );
}
const facts = (rows) =>
  `<dl class="facts">${rows.filter(([, value]) => value).map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
const permissionSummary = (grants) =>
  accessModules
    .filter(([key]) => grants.includes(`${key}.view`))
    .map(([key, label]) => (key !== "overview" && !grants.includes(`${key}.manage`) ? `${label} (view)` : label))
    .join(", ") || "No modules";
function settingsPage() {
  if (!owner()) return go("overview");
  const c = state.clinic,
    style = clinicStyle();
  const card = (title, action, body) =>
    `<section class="card"><div class="card-head"><h2>${title}</h2>${action}</div><div class="card-body">${body}</div></section>`;
  const details = card(
    "Clinic details",
    button("Edit", "clinic-edit", "", "small ghost", "edit"),
    `${facts([
      ["Name", esc(c.name)],
      ["Phone", esc(c.phone || "Add your clinic phone number")],
      ["Address", esc(clinicAddress() || "Add an address to appear on bills")],
      ["Clinic type", esc(c.clinicType)],
      ["GSTIN", esc(c.gstNumber)],
      ["About", esc(c.description)],
      ["In-house pharmacy", clinical.pharmacy() ? "Yes" : "No · prescription only"],
    ])}<div class="info-box mt">Currency: INR (₹). Times follow Asia/Kolkata on the server. Manage treatment and medicine prices in Treatments and Medicines.</div>`,
  );
  const design = card(
    "Bill print design",
    button("Edit", "bill-design", "", "small ghost", "edit"),
    facts([
      ["Logo", c.billLogo ? `<img class="bill-logo" src="${esc(c.billLogo)}" alt="Clinic logo">` : "No logo added"],
      ["Paper", esc(optionLabel(billPapers, style.paper))],
      ["Template", esc(optionLabel(billTemplates(style.paper), style.template))],
      ["Colour", c.billColor ? '<span class="bill-swatch"></span>' : "Standard"],
      ["Message", `<span class="bill-message">${esc(c.billFooter || `Thank you for choosing ${c.name}.`)}</span>`],
    ]),
  );
  const team = card(
    "Your team",
    button("Add staff", "staff-new", "", "small primary", "plus"),
    `<p class="muted small mb">The owner always has full access. Choose a role for each staff member.</p>${state.members.map((m) => `<div class="quick-action">${avatar(m.displayName, "tiny")}<div><strong>${esc(m.displayName)}</strong><small>${esc(m.roleName || roleLabel(m.role))}</small></div><span class="spacer"></span>${m.role !== "OWNER" ? `<div class="team-actions">${button("Edit access", "staff-access", m.userId, "small", "shield")}${button("Disable", "staff-disable", m.userId, "small ghost")}</div>` : `<span class="pill green">Full access</span>`}</div>`).join("")}`,
  );
  const roles = card(
    "Roles",
    button("Create role", "role-new", "", "small primary", "plus"),
    `<p class="muted small mb">Doctor and Reception / Cashier are built in. Create your own, such as Nurse or Accountant.</p>${state.roles.map((r) => `<div class="quick-action"><div><strong>${esc(r.name)}</strong><small>${esc(permissionSummary(r.permissions))}</small></div><span class="spacer"></span><div class="team-actions">${button("Edit", "role-edit", r.clinicRoleId, "small ghost", "edit")}${button("Remove", "role-remove", r.clinicRoleId, "small ghost")}</div></div>`).join("")}`,
  );
  const hours = card(
    "Doctor availability",
    button("Add hours", "schedule-new", "", "small primary", "plus"),
    state.schedules.length
      ? state.schedules
          .sort((a, b) => a.weekday - b.weekday)
          .map(
            (s) =>
              `<div class="schedule-item"><div><strong>${esc(memberName(s.doctorUserId))}</strong><div class="muted small gap-top-5">${weekdays[s.weekday - 1]} · ${esc(s.opensAt)} – ${esc(s.closesAt)}</div></div><span class="spacer"></span><span class="pill">${s.slotMinutes} min</span><div class="team-actions">${button("Edit", "schedule-edit", `${s.doctorUserId}:${s.weekday}`, "small ghost", "edit")}${button("Remove", "schedule-remove", `${s.doctorUserId}:${s.weekday}`, "small ghost")}</div></div>`,
          )
          .join("")
      : empty(
          "Set your appointment hours",
          "Add working hours for each doctor. Bookings will use these slots.",
          button("Add availability", "schedule-new", "", "primary", "plus"),
          "calendar",
        ),
  );
  layout(
    `${heading("Clinic settings", "A little setup keeps the rest of your day simple.")}<div class="settings-grid"><div>${details}${team}${roles}</div><div>${design}${hours}</div></div>`,
    "settings",
  );
}
function render() {
  if (!state) {
    mobileNavOpen = false;
    return route()[0] === "create-account" ? authViews.signUp() : renderLogin();
  }
  if (state.mode === "platform")
    return route()[0] === "tenants" && route()[1] ? tenantPage(route()[1]) : tenantsPage();
  const [page = homePage(), id, tab, detail] = route();
  const requested = page === "history" ? "clinical" : page === "queue" ? "appointments" : page;
  const medicineTemplates = page === "medicines" && id === "templates";
  const moduleRestricted = page === "medicines"
    ? !(medicineTemplates ? canManage("clinical") : canOpenMedicines())
    : accessModules.some(([key]) => key === requested) && !canView(requested);
  if (
    (page === "settings" && !owner()) ||
    moduleRestricted ||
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
  else if (page === "queue") queuePage();
  else if (page === "billing") billingPage(id || "invoices", tab, detail);
  else if (page === "settings") settingsPage();
  else if (page === "treatments") cataloguePage();
  else if (medicineTemplates) medicineTemplatesPage();
  else if (page === "medicines") cataloguePage("medicine");
  else if (page === "overview") overview();
  else go(homePage());
}
function renderLogin(error = "") {
  mobileNavOpen = false;
  queueSearch = "";
  queueStatus = "All";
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
// The server refuses the same name and phone. Any other two matching details only warn,
// because siblings may share a phone and age, and people change numbers.
function similarPatients(data) {
  const name = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  const phone = (v) => String(v || "").replace(/\D/g, "").slice(-10);
  return state.patients
    .map((p) => {
      const sameName = name(p.name) === name(data.name),
        samePhone = phone(p.phone) === phone(data.phone),
        sameAge = data.ageYears !== "" && patientAge(p) === Number(data.ageYears);
      return { p, same: sameName && samePhone, similar: sameName + samePhone + sameAge >= 2 };
    })
    .filter((m) => m.similar)
    .sort((a, b) => b.same - a.same);
}
function patientForm(id, queueMode = false, queueReason = "", queueHasCard = false) {
  const p = id ? patient(id) : {};
  const years = patientAge(p);
  const canRecordHistory = canManage("clinical");
  let warned = "";
  drawer(
    id ? "Edit patient" : "Register patient",
    "A single patient record for all future visits.",
    `<div class="form-grid">${field("Full name", "name", p.name, "text", 'required maxlength="200" autocomplete="name"', true)}${field("Age (years)", "ageYears", years ?? "", "number", `${id && years == null ? "" : "required "}min="0" max="130" step="1" inputmode="numeric"`)}${select("Sex", "sex", [["", "Select sex"], "Female", "Male", "Other", "Unknown"], p.sex, "required")}${field("Phone number", "phone", p.phone, "tel", `required maxlength="30" autocomplete="tel"${id ? "" : ' placeholder="10-digit mobile number" title="Enter a 10-digit mobile number" pattern="(?:\\+?91|0)?(?:[ .\\-]*[0-9]){10} *"'}`, true)}${area("Address · optional", "address", p.address, 'maxlength="2000"')}${id ? "" : field("Patient ID · optional", "mrn", "", "text", 'maxlength="40" autocapitalize="characters" spellcheck="false" aria-describedby="patient-id-hint"')}</div>${id ? "" : '<p class="muted small" id="patient-id-hint">Leave Patient ID blank to assign one automatically.</p>'}${hospitalCardField(id ? p.hasHospitalCard === "Y" : queueHasCard)}<p class="muted small">Leave unchecked if the card is pending.</p>${queueMode ? queueReasonField(queueReason) : ""}${canRecordHistory ? clinical.healthForm(p) : ""}<div class="info-box mt">Search existing patients before registering to avoid duplicate records.</div>`,
    queueMode ? "Give token" : "Save patient",
    async (data, key) => {
      const matches = id ? [] : similarPatients(data);
      const blocked = matches.some((m) => m.same);
      const found = matches.map((m) => m.p.patientId).join();
      if (blocked || (found && found !== warned)) {
        warned = blocked ? "" : found;
        $("#form-error").innerHTML =
          `<div class="form-error" role="alert"><strong>${blocked ? "This patient is already registered" : "This patient may already be registered"}</strong>${matches.slice(0, 3).map(({ p: m }) => `<p><a href="#/patients/${esc(m.patientId)}/profile" data-action="patient-existing" data-id="${esc(m.patientId)}">${esc(m.name)} · ${esc(m.mrn)} · ${esc(m.phone)}</a></p>`).join("")}<p>${blocked ? "Open the existing record instead of registering again." : "Open the existing record, or choose Save as new patient if this is someone else."}</p></div>`;
        $("#drawer-form button[type=submit]").textContent = blocked ? (queueMode ? "Give token" : "Save patient") : "Save as new patient";
        $(".drawer-body").scrollTop = 0;
        return;
      }
      const out = await mutate(
        queueMode ? "queue.register" : "patient.save",
        {
          ...data,
          ageYears: id && data.ageYears === String(years) ? undefined : data.ageYears,
          hasHospitalCard: data.hasHospitalCard === "yes",
          ...(canRecordHistory ? { healthHistory: { note: data.healthNote, vitals: data.healthVitals } } : {}),
          ...(id ? { patientId: id } : {}),
        },
        key,
      );
      closeDrawer();
      go(queueMode ? "queue" : `patients/${out.id}/profile`);
      if (queueMode) return notify(queueArrivalMessage(out.id));
      notify(id ? "Patient details updated." : "Patient registered.");
    },
  );
}
function appointmentForm(patientId = "", appointmentId = "", followUp = null) {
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
    : followUp?.date || appointmentDate || min;
  const selectedDoctor =
    a?.doctorUserId || followUp?.doctorUserId || doctors()[0]?.userId || "";
  const body = `<div class="form-stack">${select("Patient", "patientId", [["", "Select patient"], ...state.patients.map((p) => [p.patientId, `${p.name} · ${p.mrn} · ${p.phone}`])], pId, 'required id="booking-patient"')}${select(
    "Doctor",
    "doctorUserId",
    doctors().map((d) => [d.userId, d.displayName]),
    selectedDoctor,
    'required id="booking-doctor"',
  )}${field("Appointment date", "date", selectedDate, "date", `required min="${min}" id="booking-date"`)}<label>Available time<select name="slot" id="booking-slot" required></select></label><div class="schedule-hint" id="booking-hint"></div>${area("Reason for appointment · optional", "reason", a?.reason || followUp?.reason, 'maxlength="500"')}</div>`;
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
        ...(followUp ? { followUpId: followUp.followUpId, followUpDate: followUp.date } : {}),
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
      doctorId = $("#booking-doctor").value,
      selectedPatientId = $("#booking-patient").value;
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
            (b.doctorUserId === doctorId || b.patientId === selectedPatientId) &&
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
  $("#booking-patient").addEventListener("change", slots);
  slots();
}
function visitForm(id, onSaved = null) {
  const v = state.visits.find((v) => v.visitId === id);
  if (!v) return;
  drawer(
    `Consultation · ${patient(v.patientId)?.name || "Patient"}`,
    `${day(v.startedAt)} · ${memberName(v.doctorUserId)}`,
    `<div class="form-grid clinical-note-fields">
      ${area("Patient note", "patientNote", clinical.visitNote(v), 'maxlength="70000" placeholder="Reason for visit, history, allergies, findings and plan"', false)}
      ${area("Vitals", "vitals", v.vitals, 'maxlength="10000" placeholder="BP, pulse, temperature, weight…"', false)}
    </div>
    ${field("Follow-up date · optional", "followUp", v.followUp ? localDate(toDate(v.followUp)) : "", "date")}${clinical.editor(v)}<div class="info-box mt">Save a draft while consulting. Complete the visit to lock the record into the patient's history. Corrections can be added as amendments.</div>`,
    "Complete visit",
    async (data, key, submitter) => {
      const complete = submitter?.value !== "draft";
      await mutate("visit.save", { ...data, visitId: id, revision: v.revision || 1, complete, treatments: clinical.readRows("treatment"), medications: clinical.readRows("medicine"), prepareBill: Boolean($('[name="prepareBill"]:checked', $("#drawer-form"))) }, key);
      closeDrawer();
      if (onSaved) await onSaved({visitId:id,patientId:v.patientId,complete});
      else go(`patients/${v.patientId}/history`);
      notify(
        complete
          ? "Visit completed and saved to clinical history."
          : "Consultation draft saved.",
      );
    },
    true,
    '<button class="btn" type="submit" name="saveMode" value="draft">Save draft</button>',
  );
  clinical.bindEditor(id);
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
function paymentRow(row, index, label) {
  const suffix = index ? ` ${index + 1}` : "";
  return `<div class="payment-entry">${field(label + suffix, "paymentAmount", row.amount ?? "", "number", 'min="0" max="99999999" step="0.01" placeholder="0.00" data-payment-amount')}${select("Payment method" + suffix, "paymentMethod", ["Cash", "UPI", "Card", "Bank transfer"], row.method || "Cash", "data-payment-method")}${field("Reference · optional" + suffix, "paymentReference", row.reference || "", "text", 'maxlength="200" data-payment-reference').replace("<label", `<label ${(row.method || "Cash") === "Cash" && !row.reference ? "hidden" : ""}`)}${index ? button("Remove method", "payment-row-remove", "", "small ghost") : ""}</div>`;
}
function paymentEditor(rows, label) {
  if (!rows.length) rows = [{}];
  return `<div class="payment-editor" data-amount-label="${esc(label)}"><div class="payment-list">${rows.map((row, index) => paymentRow(row, index, label)).join("")}</div>${button("Split payment", "payment-row-add", "", "small", "plus")}</div>`;
}
function readPayments(scope) {
  return $$(".payment-entry", scope).map((row) => ({
    amount: $("[data-payment-amount]", row).value || "0",
    method: $("[data-payment-method]", row).value,
    reference: $("[data-payment-reference]", row).value,
  }));
}
function updatePaymentTotal() {
  const output = $("#payment-total"),
    after = $("#payment-after");
  if (!output) return;
  const paise = (value) => Math.round(Math.max(0, Number(value) || 0) * 100);
  const total = readPayments($("#drawer-form")).reduce((sum, row) => sum + paise(row.amount), 0);
  output.textContent = money(total / 100);
  if (!after) return;
  const left = paise(after.dataset.due) - total;
  after.previousElementSibling.textContent = left < 0 ? "Kept as advance" : "Still pending after this";
  after.textContent = money(Math.abs(left) / 100);
}
function plannedPayments(invoice) {
  if (!invoice.draftPaymentsJson) return [];
  try {
    const rows = JSON.parse(invoice.draftPaymentsJson);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
function nextAppointmentInfo(invoice) {
  try {
    const note = JSON.parse(invoice.nextAppointmentJson || "null");
    if (!note?.date) return null;
    if (invoice.nextAppointment?.date) return { ...note, ...invoice.nextAppointment };
    const booking = (state.appointments || []).find(
      (a) => a.appointmentId === invoice.nextAppointmentId,
    );
    if (booking)
      return {
        ...note,
        date: localDate(toDate(booking.startsAt)),
        time: toDate(booking.startsAt).toLocaleTimeString("en-GB", {
          timeZone: CLINIC_TZ,
          hour: "2-digit",
          minute: "2-digit",
        }),
        doctorName: memberName(booking.doctorUserId),
        status: booking.status,
      };
    return note;
  } catch {
    return null;
  }
}
function nextAppointmentSummary(invoice) {
  const n = nextAppointmentInfo(invoice);
  if (!n) return "";
  return `<div class="info-box mt mb next-appointment-summary"><div><strong>Next appointment</strong><p class="mt">${esc(day(n.date + "T12:00:00+05:30"))}${n.time ? ` · ${esc(time(n.date + "T" + n.time + ":00+05:30"))}` : ""}${n.doctorName ? ` · ${esc(n.doctorName)}` : ""}</p><p class="small mt">${esc(n.booked ? n.status || "Booked" : "Date noted; time not booked.")}${n.reason ? ` · ${esc(n.reason)}` : ""}</p></div></div>`;
}
function nextAppointmentSlots(date, doctorId, patientId) {
  if (!date || !doctorId) return [];
  const weekday = new Date(date + "T12:00:00+05:30").getUTCDay() || 7;
  const schedule = (state.schedules || []).find(
    (s) => s.doctorUserId === doctorId && Number(s.weekday) === weekday,
  );
  if (!schedule) return [];
  const minutes = (value) => {
    const [h, m] = value.split(":").map(Number);
    return h * 60 + m;
  };
  const options = [];
  for (
    let m = minutes(schedule.opensAt);
    m + Number(schedule.slotMinutes) <= minutes(schedule.closesAt);
    m += Number(schedule.slotMinutes)
  ) {
    const slot =
      String(Math.floor(m / 60)).padStart(2, "0") +
      ":" +
      String(m % 60).padStart(2, "0");
    const start = new Date(date + "T" + slot + ":00+05:30"),
      end = new Date(+start + Number(schedule.slotMinutes) * 60000);
    const occupied = (state.appointments || []).some(
      (a) =>
        (a.doctorUserId === doctorId || a.patientId === patientId) &&
        !["Cancelled", "No show"].includes(a.status) &&
        toDate(a.startsAt) < end &&
        toDate(a.endsAt) > start,
    );
    if (!occupied && start > new Date()) options.push([slot, time(start)]);
  }
  return options;
}
function nextAppointmentEditor(n = {}, patientId) {
  const existing = canView("appointments")
    ? (state.appointments || [])
        .filter(
          (a) =>
            a.patientId === patientId &&
            ["Booked", "Checked in"].includes(a.status) &&
            toDate(a.startsAt) >= new Date(),
        )
        .sort((a, b) => toDate(a.startsAt) - toDate(b.startsAt))
    : [];
  const slots = nextAppointmentSlots(n.date, n.doctorUserId, patientId);
  // Preserve a reviewed selection through refresh; the server rejects a newly occupied slot.
  if (n.time && !slots.some(([slot]) => slot === n.time))
    slots.push([n.time, n.time + " · unavailable; choose another"]);
  const existingOptions = existing.map((a) => [
    a.appointmentId,
    stamp(a.startsAt) + " · " + memberName(a.doctorUserId),
  ]);
  if (
    n.appointmentId &&
    !existingOptions.some(([id]) => id === n.appointmentId)
  )
    existingOptions.push([
      n.appointmentId,
      "Appointment unavailable; choose another",
    ]);
  return `<section class="bill-section"><div class="bill-section-head"><h2>Next appointment</h2><label class="bill-section-toggle"><input type="checkbox" name="nextEnabled" aria-label="Add next appointment" ${n.enabled ? "checked" : ""}><span aria-hidden="true">${n.enabled ? "Remove" : "+ Add"}</span></label></div>${n.enabled ? `<div class="bill-section-body form-grid">${existingOptions.length ? `<div class="full">${select("Existing appointment", "nextExisting", [["", "Choose date / book new"], ...existingOptions], n.appointmentId)}</div>` : ""}${!n.appointmentId ? `${field("Next appointment date", "nextDate", n.date, "date", `required min="${localDate()}"`)}${canManage("appointments") ? `${select("Next appointment doctor", "nextDoctor", [["", "Select doctor (optional)"], ...doctors().map((d) => [d.userId, d.displayName])], n.doctorUserId)}${select("Next appointment time", "nextTime", [["", "Time not set · note date"], ...slots], n.time)}<p class="muted small">Choose a doctor and available time to book. If no slots appear, save a date note or check doctor availability in Clinic settings.</p>` : `<p class="muted small">This records a date note. Booking a time requires Appointment Manage access.</p>`}` : ""}<div class="full">${area("Next appointment note · optional", "nextReason", n.reason, 'maxlength="500"')}</div><p class="muted small full">Date-only follow-ups appear in Appointments as Time not set. Saving a draft also books a selected time. Changing or removing this bill’s link leaves existing bookings in Appointments.</p></div>` : ""}</section>`;
}
function guardBillStart(target) {
  captureBillDraft(false);
  if (!billDraft?.dirty) return false;
  pendingBillStart = target;
  drawer("Unfinished bill", "Resume your current bill or discard it to start another.",
    `<div class="row">${button("Resume bill", "bill-resume", "", "primary")}${button("Discard and start new", "bill-new-confirm")}</div>`, null, null);
  return true;
}
function billRoute() {
  return billDraft?.invoiceId ? `billing/invoices/${billDraft.invoiceId}/edit` : "billing/invoices/new";
}
function editBill(id, force = false) {
  if (!canManage("billing")) return;
  const inv = state.invoices.find((i) => i.invoiceId === id && i.status === "Draft");
  if (!inv) return notify("Only draft bills can be edited.");
  if (!force && guardBillStart({ editId: id })) return;
  const lines = state.lines.filter((line) => line.invoiceId === id);
  const note = nextAppointmentInfo(inv);
  billDraft = {
    invoiceId: id,
    visitId: inv.visitId,
    prescriptionJson: inv.prescriptionJson,
    care: inv.careDraftJson ? JSON.parse(inv.careDraftJson) : {medications:[]},
    draftVersion: inv.draftVersion || 1,
    patientId: inv.patientId,
    dueDate: inv.dueDate ? localDate(toDate(inv.dueDate)) : "",
    useAdvance: inv.draftUseAdvance === "Y",
    payments: plannedPayments(inv),
    chargeIds: lines.filter((line) => line.chargeId).map((line) => line.chargeId),
    lines: lines.filter((line) => !line.chargeId).map((line) => ({ ...line })),
    nextAppointment: { enabled: Boolean(note), appointmentId: inv.nextAppointmentId || "", ...note },
    nextChanged: false,
    key: crypto.randomUUID(),
    dirty: false,
  };
  // Older drafts kept a note on each treatment. Bring them together so nothing is lost.
  const noted = canManage("clinical") ? billDraft.lines.filter((line) => line.tooth || line.workDone) : [];
  const care = billDraft.care;
  if (noted.length === 1 && !care.note && !care.site) {
    care.note = noted[0].workDone || "";
    care.site = noted[0].tooth || "";
  } else if (noted.length) {
    care.note = [care.note, ...noted.map((line) => `${line.description}${line.tooth ? ` (${line.tooth})` : ""}: ${line.workDone || ""}`)].filter(Boolean).join("\n");
  }
  closeDrawer();
  go(billRoute());
}
function startBill(id = "", includeCharges = false, force = false, visitId = "") {
  if (!canManage("billing")) return;
  if (!force && guardBillStart({ patientId: id, includeCharges, visitId })) return false;
  billDraft = {
    patientId: id,
    dueDate: "",
    care: {medications:[]},
    paymentAmount: "",
    paymentMethod: "Cash",
    paymentReference: "",
    useAdvance: true,
    chargeIds: includeCharges
      ? (state.charges || [])
          .filter((c) => c.patientId === id && c.status === "Billable")
          .map((c) => c.chargeId)
          .slice(0, 30)
      : [],
    lines: [],
    key: crypto.randomUUID(),
    dirty: false,
  };
  if (!billDraft.chargeIds.length)
    billDraft.lines.push({
      description: "",
      quantity: "1",
      unit: "item",
      unitPrice: "",
    });
  go("billing/invoices/new");
  return true;
}
function chosenService(row) {
  const value = $("[name=serviceId]", row).value;
  return value && value !== "custom" ? value : undefined;
}
function readBillLines() {
  return $$(".bill-line.item").map((row) => ({
    sourceRowId: row.dataset.sourceRowId || undefined,
    sourceRowKind: row.dataset.sourceRowKind || undefined,
    invoiceLineId: row.dataset.invoiceLineId || undefined,
    serviceId: chosenService(row),
    custom: $("[name=serviceId]", row).value === "custom" || undefined,
    description: $("[name=description]", row).value,
    quantity: $("[name=quantity]", row).value,
    unit: $("[name=unit]", row).value,
    unitPrice: $("[name=unitPrice]", row).value,
    // The bill now has one care note, so clear any older note kept on this line.
    ...(canManage("clinical") ? { tooth: "", workDone: "" } : {}),
    ...(chosenService(row) &&
    row.dataset.catalogueUnitPrice !== undefined
      ? { catalogueUnitPrice: row.dataset.catalogueUnitPrice }
      : {}),
  }));
}
function captureBillDraft(dirty = true) {
  const form = $("#bill-form");
  if (!form || !billDraft) return;
  const data = Object.fromEntries(new FormData(form));
  for (const key of [
    "patientId",
    "dueDate",
    "paymentAmount",
    "paymentMethod",
    "paymentReference",
  ])
    billDraft[key] = data[key] || "";
  const previousNext = billDraft.nextAppointment || {};
  billDraft.nextAppointment = {
    enabled: Boolean(form.querySelector('[name="nextEnabled"]:checked')),
    appointmentId: data.nextExisting || "",
    date: data.nextDate ?? previousNext.date ?? "",
    doctorUserId: data.nextDoctor ?? previousNext.doctorUserId ?? "",
    time: data.nextTime ?? previousNext.time ?? "",
    reason: data.nextReason ?? previousNext.reason ?? "",
  };
  billDraft.payments = readPayments(form);
  billDraft.useAdvance = Boolean(
    form.querySelector('[name="useAdvance"]:checked'),
  );
  billDraft.lines = readBillLines();
  const care=clinical.readBillCare();if(care!==undefined)billDraft.care=care;
  billDraft.chargeIds = $$('[name="chargeIds"]:checked', form).map(
    (input) => input.value,
  );
  if (dirty) billDraft.dirty = true;
}
function billEditor() {
  if (!canManage("billing"))
    return layout(
      empty(
        "Billing access restricted",
        "Ask the owner for billing Manage access.",
      ),
      "billing",
    );
  if (!billDraft) {
    billDraft = {
      patientId: "",
      dueDate: "",
      paymentAmount: "",
      paymentMethod: "Cash",
      paymentReference: "",
      useAdvance: true,
      chargeIds: [],
      lines: [{ description: "", quantity: "1", unit: "item", unitPrice: "" }],
      key: crypto.randomUUID(),
      dirty: false,
    };
  }
  if (!state.patients.length)
    return layout(
      `${heading("Create bill", "Register the patient before creating their first bill.")}<section class="card">${empty("No patients registered", "A patient record connects the bill and their account.", canManage("patients") ? button("Register patient", "patient-new", "", "primary", "plus") : '<a class="btn" href="#/billing/invoices">Back to invoices</a>')}</section>`,
      "billing",
    );
  const d = billDraft,
    b = balance(d.patientId),
    selected = new Set(d.chargeIds),
    title = d.invoiceId ? "Edit draft bill" : "Create bill";
  const charges = (state.charges || []).filter(
    (c) =>
      c.patientId === d.patientId &&
      (c.status === "Billable" || selected.has(c.chargeId)),
  );
  const account = [
    Number(b.due) > 0 && `Old balance ${money(b.due)}`,
    Number(b.advance) > 0 && `Advance ${money(b.advance)}`,
  ].filter(Boolean).join(" · ");
  // The draft button comes first in the page so pressing Enter never issues a bill.
  layout(
    `<div class="breadcrumb"><a href="#/billing/invoices">Invoices</a>${icon("chevron", 11)}<span>${title}</span></div>${heading(title, "")}<form id="bill-form" class="bill-compose"><div id="bill-error" class="full"></div><section class="card bill-compose-main"><div class="bill-patient">${patientSelect(d.patientId)}${account ? `<p class="muted small">${account}</p>` : ""}</div>${charges.length ? `<div class="saved-bill-items"><p class="muted small mb">Saved items to include</p><div class="charge-picker">${charges.map((c) => `<label><input type="checkbox" name="chargeIds" value="${esc(c.chargeId)}" ${selected.has(c.chargeId) ? "checked" : ""}><span><strong>${esc(c.description)}</strong><small>${esc(Number(c.quantity))} ${esc(c.unit)} × ${money(c.unitPrice)}${c.status !== "Billable" ? " · Reserved in this draft" : ""}</small></span><strong>${money(c.amount)}</strong></label>`).join("")}</div></div>` : ""}<div>${lineHeadings}<div id="bill-lines"></div>${button("Add item", "line-add", "", "small ghost", "plus")}</div><div class="bill-sections">${clinical.clinicianPicker(d)}${clinical.careNoteEditor(d)}${clinical.supplyEditor(d)}${nextAppointmentEditor(d.nextAppointment, d.patientId)}${billSection(d, "due", "Due date", d.dueDate, field("Due date · optional", "dueDate", d.dueDate, "date"))}</div></section><aside class="card bill-compose-summary form-stack"><div class="bill-grand-total"><span class="muted">Total</span><strong id="draft-total">${money(0)}</strong></div>${Number(b.advance) > 0 ? `<label class="advance-option"><input type="checkbox" name="useAdvance" ${d.useAdvance ? "checked" : ""}><span>Use available advance (${money(b.advance)})</span></label>` : ""}${paymentEditor(d.payments || [{ amount: d.paymentAmount, method: d.paymentMethod, reference: d.paymentReference }], "Amount received now (₹)")}<dl class="checkout-totals"><div><dt>Advance used</dt><dd id="bill-advance">${money(0)}</dd></div><div><dt>Payment now</dt><dd id="bill-payment">${money(0)}</dd></div><div class="checkout-due"><dt>Balance due</dt><dd id="bill-due">${money(0)}</dd></div></dl><p id="bill-credit" class="muted small"></p><div class="bill-actions"><button class="btn" type="submit" data-mode="draft" ${billSaving ? "disabled" : ""}>${d.invoiceId ? "Save draft changes" : "Save draft bill"}</button><button class="btn primary" type="submit" data-mode="issue" ${billSaving ? "disabled" : ""}>${icon("check", 16)} ${d.invoiceId ? "Save & issue bill" : "Save bill"}</button>${button("Cancel", "bill-discard", "", "ghost")}</div></aside></form>`,
    "billing",
  );
  for (const line of d.lines) addLine(line);
  updateDraftTotal();
  const form = $("#bill-form");
  clinical.bindBill(form);
  clinical.updateTags(form, d);
  form.addEventListener("toggle", (event) => {
    if (form.isConnected && billDraft && event.target.dataset.section)
      (billDraft.open ||= {})[event.target.dataset.section] = event.target.open;
  }, true);
  // Open a closed part when something inside it needs fixing, or the browser cannot show the message.
  form.addEventListener("invalid", (event) => {
    const section = event.target.closest("details");
    if (section) section.open = true;
  }, true);
  const changed = (event) => {
    if (event.target.name === "patientId") {
      const switched = Boolean(billDraft.patientId);
      captureBillDraft();
      billDraft.pendingClinicalVisitId = null;
      // Care details typed before choosing the first patient belong to that patient.
      if (switched) billDraft.care = { medications: [] };
      billDraft.visitId = null;
      billDraft.prescriptionJson = null;
      if (switched) billDraft.lines.forEach((l) => {
        if (l.sourceRowId) delete l.invoiceLineId;
        delete l.sourceRowId;
        delete l.sourceRowKind;
        // A saved draft must drop the former patient's prescription before it can change patients.
        if (!billDraft.invoiceId) clinical.linkMedicine(billDraft, l);
      });
      billDraft.chargeIds = [];
      billDraft.nextAppointment = {};
      billDraft.nextChanged = true;
      billDraft.useAdvance = true;
      render();
      return;
    }
    captureBillDraft();
    if (event.target.name?.startsWith("next")) billDraft.nextChanged = true;
    if (
      event.type === "change" &&
      ["nextEnabled", "nextExisting", "nextDate", "nextDoctor"].includes(
        event.target.name,
      )
    ) {
      if (["nextDate", "nextDoctor"].includes(event.target.name))
        billDraft.nextAppointment.time = "";
      render();
      return;
    }
    clinical.updateTags(form, billDraft);
    updateDraftTotal();
  };
  form.addEventListener("input", (event) => {
    if (event.target.name !== "patientId") changed(event);
  });
  form.addEventListener("change", changed);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (billSaving) return;
    captureBillDraft();
    const draft = event.submitter?.dataset.mode === "draft";
    const d = billDraft;
    billSaving = true;
    $$('button[type="submit"]', form).forEach(
      (button) => (button.disabled = true),
    );
    $("#bill-error").innerHTML = "";
    try {
      const payload = {
        ...(d.invoiceId ? { invoiceId: d.invoiceId, draftVersion: d.draftVersion, issue: !draft } : {}),
        visitId: d.visitId || null,
        ...(canManage("clinical") ? {care:d.care||{medications:[]}} : {}),
        patientId: d.patientId,
        dueDate: d.dueDate,
        ...(d.chargeIds.length ? { chargeIds: d.chargeIds } : {}),
        ...(d.lines.length ? { lines: d.lines } : {}),
        ...((!d.invoiceId || d.nextChanged) && d.nextAppointment?.enabled
          ? {
              nextAppointment: d.nextAppointment.appointmentId
                ? {
                    appointmentId: d.nextAppointment.appointmentId,
                    reason: d.nextAppointment.reason,
                  }
                : {
                    date: d.nextAppointment.date,
                    doctorUserId: d.nextAppointment.doctorUserId,
                    time: d.nextAppointment.time,
                    reason: d.nextAppointment.reason,
                  },
            }
          : d.invoiceId && d.nextChanged ? { nextAppointment: null } : {}),
        payments: d.payments,
        useAdvance: d.useAdvance,
      };
      const out = await mutate(
        d.invoiceId ? "invoice.update" : draft ? "invoice.create" : "invoice.checkout",
        payload,
        d.key,
      );
      billDraft = null;
      billSaving = false;
      go(`billing/invoices/${out.id}`);
      notify(
        draft
          ? "Draft saved. Payments will be recorded when the bill is issued."
          : "Bill saved. The patient account is updated.",
      );
    } catch (error) {
      billSaving = false;
      if ($("#bill-error")) {
        $("#bill-error").innerHTML =
          `<div class="form-error" role="alert">${esc(error.message)}</div>`;
        $("#bill-error").scrollIntoView({ block: "center" });
      } else notify(error.message);
      $$('button[type="submit"]', $("#bill-form") || form).forEach(
        (button) => (button.disabled = false),
      );
    }
  });
}
function updateBillSummary(totalCents) {
  const form = $("#bill-form");
  if (!form) return;
  const id = $('[name="patientId"]', form).value;
  const selected = new Set(
    $$('[name="chargeIds"]:checked', form).map((input) => input.value),
  );
  const charges = (state.charges || []).filter(
    (c) => c.patientId === id && selected.has(c.chargeId),
  );
  const toCents = (value) =>
    BigInt(Math.round(Math.max(0, Number(value) || 0) * 100));
  const total =
    totalCents + charges.reduce((sum, c) => sum + toCents(c.amount), 0n);
  const available = $('[name="useAdvance"]:checked', form)
    ? toCents(balance(id).advance)
    : 0n;
  const used = available < total ? available : total;
  const payment = readPayments(form).reduce(
    (sum, row) => sum + toCents(row.amount),
    0n,
  );
  const remaining = total - used - payment;
  $("#draft-total").textContent = money(Number(total) / 100);
  $("#bill-advance").textContent = money(Number(used) / 100);
  $("#bill-advance").parentElement.hidden = !used;
  $("#bill-payment").parentElement.hidden = $$(".payment-entry", form).length < 2;
  $("#bill-payment").textContent = money(Number(payment) / 100);
  $("#bill-due").textContent = money(
    Number(remaining > 0n ? remaining : 0n) / 100,
  );
  $("#bill-credit").textContent =
    remaining < 0n
      ? `${money(Number(-remaining) / 100)} will remain as patient advance.`
      : "";
}
function invoiceForm(id = "", chargeOnly = false) {
  if (!chargeOnly) return startBill(id, Boolean(id));
  if (!state.patients.length) {
    return canManage("patients")
      ? patientForm()
      : notify(
          "Ask a staff member with patient management access to register the patient first.",
        );
  }
  drawer(
    chargeOnly ? "Add charges" : "Create bill",
    chargeOnly
      ? "Add treatments and medicines to the patient account before invoicing."
      : "Start a draft, review the total, then issue the bill.",
    `<div class="form-stack">${chargeOnly && id ? `<div class="info-box">Patient: <strong>${esc(patient(id).name)}</strong> · ${esc(patient(id).mrn)}</div><input type="hidden" name="patientId" value="${esc(id)}">` : patientSelect(id)}${chargeOnly ? "" : field("Due date · optional", "dueDate", "", "date")}<div><div class="section-label">${chargeOnly ? "Account charges" : "Bill items"}</div><p class="muted small mb">Choose a saved treatment or medicine to fill its usual rate, or use Custom item for a one-off charge.</p><div class="line-editor">${lineHeadings}<div id="bill-lines"></div>${button("Add item", "line-add", "", "small ghost", "plus")}</div></div><div class="between ledger-balance"><span>Draft total</span><strong id="draft-total">${money(0)}</strong></div><div class="info-box">${[...(state.services || []), ...(state.medicines || [])].some((service) => service.active === "Y") ? "You can edit the rate for this bill. Saved treatment and medicine prices stay unchanged." : "Set up prices in Treatments and Medicines, or ask your clinic owner to add them. Custom items are still available."} ${chargeOnly ? "Unbilled charges stay separate from dues until they are invoiced and issued." : "A draft does not add to dues. Issue the bill after review."}</div></div>`,
    chargeOnly ? "Save charges" : "Save draft bill",
    async (data, key) => {
      const lines = readBillLines();
      const out = await mutate(
        chargeOnly ? "charge.create" : "invoice.create",
        {
          patientId: data.patientId,
          ...(chargeOnly ? {} : { dueDate: data.dueDate }),
          lines,
        },
        key,
      );
      closeDrawer();
      if (!chargeOnly) invoiceView(out.id);
      notify(
        chargeOnly
          ? "Charges added to the account."
          : "Draft bill created. Review and issue when ready.",
      );
    },
    true,
  );
  addLine();
}
const lineHeadings = `<div class="bill-line header" aria-hidden="true"><span>Treatment or medicine</span><span>Qty</span><span>Rate (₹)</span><span></span></div>`;
// Keep the prescription in step with a changed or removed bill line.
function syncMedicine(formerSource, index = -1) {
  if (!$("#bill-form")) return;
  // Finish any field still being edited, or redrawing would save the old form over the new link.
  document.activeElement?.blur();
  captureBillDraft();
  const removed = clinical.unlinkMedicine(billDraft, formerSource);
  const added = clinical.linkMedicine(billDraft, billDraft.lines[index]);
  if (!removed && !added) return;
  render();
  $$(".bill-line.item [name=serviceId]")[index]?.focus();
}
function addLine(prefill = null) {
  const options = [...(state.services || []), ...(state.medicines || [])]
    .filter((service) => service.active === "Y" && (clinical.pharmacy() || service.catalogueType !== "medicine"))
    .sort((a, b) => a.name.localeCompare(b.name));
  // "Other item" swaps the list for a name box in the same place.
  const showCustom = (row) => {
    const custom = $("[name=serviceId]", row).value === "custom";
    $("[name=serviceId]", row).hidden = custom;
    $("[name=description]", row).hidden = !custom;
    return custom;
  };
  const catalogueOptions = (kind) =>
    options
      .filter((item) => (item.catalogueType || "service") === kind)
      .map(
        (item) =>
          `<option value="${esc(item.serviceId)}">${esc(item.name)}${kind === "medicine" ? `${item.unitPrice == null ? " · Price not set" : ""} · ${esc(Number(item.availableStock || 0))} ${esc(item.unit || "tablet")} available` : ""}</option>`,
      )
      .join("");
  $("#bill-lines").insertAdjacentHTML(
    "beforeend",
    `<div class="bill-line item"><select name="serviceId" aria-label="Treatment / medicine" required><option value="">Choose item</option><optgroup label="Treatments">${catalogueOptions("service")}</optgroup><optgroup label="Medicines">${catalogueOptions("medicine")}</optgroup><option value="custom">Other item…</option></select><input name="description" placeholder="Type item name, e.g. Consultation" required maxlength="200" aria-label="Item description" hidden><input name="unit" value="item" aria-label="Unit" hidden><input name="quantity" type="number" min="0.01" step="0.01" max="10000" value="1" required aria-label="Quantity"><input name="unitPrice" type="number" min="0" step="0.01" max="99999999" placeholder="Rate" required aria-label="Unit price"><button class="btn small ghost" type="button" data-action="line-remove" aria-label="Remove item">${icon("close", 14)}</button></div>`,
  );
  $$(".bill-line.item input").forEach(
    (input) => (input.oninput = updateDraftTotal),
  );
  const row = $$(".bill-line.item").at(-1);
  $("[name=serviceId]", row).addEventListener("change", (event) => {
    const formerSource = row.dataset.sourceRowId;
    delete row.dataset.invoiceLineId;
    delete row.dataset.sourceRowId;
    delete row.dataset.sourceRowKind;
    const service = options.find(
      (item) => item.serviceId === event.target.value,
    );
    // One line per treatment: choosing it again raises the first line's quantity.
    // A line with its own changed rate stays separate, and so does a medicine,
    // because each medicine line can carry its own directions.
    const first = service && service.catalogueType !== "medicine" && $$(".bill-line.item").find(
      (other) =>
        other !== row &&
        $("[name=serviceId]", other).value === service.serviceId &&
        Number($("[name=unitPrice]", other).value) === Number(service.unitPrice),
    );
    if (first) {
      const quantity = $("[name=quantity]", first);
      quantity.value = Number(
        (Number(quantity.value) + Number($("[name=quantity]", row).value)).toFixed(2),
      );
      quantity.dispatchEvent(new Event("input", { bubbles: true }));
      row.remove();
      const index = $$(".bill-line.item").indexOf(first);
      updateDraftTotal();
      syncMedicine(formerSource);
      $$(".bill-line.item [name=quantity]")[index]?.focus();
      notify(`${service.name} is already on this bill. Its quantity is now ${quantity.value}.`);
      return;
    }
    const description = $("[name=description]", row),
      price = $("[name=unitPrice]", row);
    description.readOnly = Boolean(service);
    price.readOnly = false;
    if (service) row.dataset.catalogueUnitPrice = String(service.unitPrice ?? "");
    else delete row.dataset.catalogueUnitPrice;
    $("[name=unit]", row).readOnly = Boolean(service);
    $("[name=unit]", row).value =
      service?.unit || (service ? "procedure" : "item");
    description.value = service?.name || "";
    price.value = service?.unitPrice==null ? "" : Number(service.unitPrice);
    const custom = showCustom(row);
    price.title = service
      ? "Change the rate for this bill. The saved treatment or medicine price stays unchanged."
      : "";
    updateDraftTotal();
    const index = $$(".bill-line.item").indexOf(row);
    syncMedicine(formerSource, index);
    if (custom) $$(".bill-line.item [name=description]")[index]?.focus();
  });
  if (prefill) {
    if(prefill.sourceRowId){row.dataset.sourceRowId=prefill.sourceRowId;row.dataset.sourceRowKind=prefill.sourceRowKind;}
    if (prefill.invoiceLineId) row.dataset.invoiceLineId = prefill.invoiceLineId;
    const selector = $('[name="serviceId"]', row);
    if (
      prefill.serviceId &&
      !options.some((item) => item.serviceId === prefill.serviceId)
    )
      selector.add(
        new Option(`${prefill.description} · unavailable`, prefill.serviceId),
      );
    selector.value = prefill.serviceId || (prefill.custom || prefill.description ? "custom" : "");
    showCustom(row);
    for (const key of ["description", "quantity", "unit", "unitPrice"])
      $(`[name="${key}"]`, row).value = prefill[key] ?? "";
    for (const key of ["description", "unit"])
      $(`[name="${key}"]`, row).readOnly = Boolean(prefill.serviceId);
    $("[name=unitPrice]", row).readOnly = false;
    if (prefill.serviceId) {
      const quoted =
        prefill.catalogueUnitPrice ??
        options.find((item) => item.serviceId === prefill.serviceId)?.unitPrice;
      if (quoted !== undefined) row.dataset.catalogueUnitPrice = String(quoted ?? "");
    }
  }
}
function updateDraftTotal() {
  if (!$("#draft-total")) return;
  const hundredths = (input) => {
    const value = input.valueAsNumber;
    if (!input.validity.valid || !Number.isFinite(value) || value < 0)
      return 0n;
    return BigInt(Math.round(value * 100));
  };
  // Match the server: round each line half-up to cents before summing the bill.
  const totalCents = $$(".bill-line.item").reduce((sum, row) => {
    const quantity = hundredths($("[name=quantity]", row));
    const price = hundredths($("[name=unitPrice]", row));
    return sum + (quantity * price + 50n) / 100n;
  }, 0n);
  $("#draft-total").textContent = money(Number(totalCents) / 100);
  updateBillSummary(totalCents);
}
function invoiceView(id, fullPage = false) {
  const inv = state.invoices.find((i) => i.invoiceId === id);
  if (!inv)
    return fullPage
      ? layout(
          empty(
            "Invoice not found",
            "Choose an invoice from this clinic.",
            '<a class="btn" href="#/billing/invoices">Back to invoices</a>',
          ),
          "billing",
        )
      : undefined;
  const p = patient(inv.patientId);
  const lines = state.lines.filter((l) => l.invoiceId === id);
  const b = balance(inv.patientId);
  const planned = inv.status === "Draft" ? plannedPayments(inv) : [];
  const prescription = clinical.prescription(inv.prescriptionJson);
  const printPrescription = prescription ? button("Print prescription", "invoice-prescription", id, "", "print") : "";
  const planNote = planned.length
    ? `<section class="card draft-payment-plan no-print mb"><div class="card-body"><h3>Payments to record when issued</h3>${planned.map((row) => `<div class="between mt"><span>${esc(row.method)}${row.reference ? ` · ${esc(row.reference)}` : ""}</span><strong>${money(row.amount)}</strong></div>`).join("")}<p class="muted small mt">This is a saved draft. No payment has been recorded yet. Issue bill to finish.</p></div></section>`
    : "";
  const body = `${planNote}${billSheet(inv.invoiceNumber || "Draft bill", `<h2>${esc(inv.invoiceNumber || "DRAFT")}</h2><p class="small muted mt">${esc(day(inv.issuedAt || inv.createdAt))}</p><div class="mt">${pill(invoiceStatus(inv))}</div>`, `<div class="between mb"><div><div class="eyebrow mb">BILL TO</div><strong>${esc(p.name)}</strong><p class="small muted gap-top-5">${esc(p.mrn)} · ${esc(p.phone)}</p></div>${inv.dueDate ? `<div class="small muted">Due: ${day(inv.dueDate)}</div>` : ""}</div><div class="table-wrap bill-items-print"><table><thead><tr><th>Item</th><th class="right">Qty</th><th>Unit</th><th class="right">Rate</th><th class="right">Amount</th></tr></thead><tbody>${lines.map((l) => `<tr><td>${esc(l.description)}<div class="roll-only">${esc(Number(l.quantity))} ${esc(l.unit || "item")} × ${money(l.unitPrice)}</div>${(l.batches || []).map((batch) => `<div class="muted small">Batch ${esc(batch.batchNumber)} · Exp ${esc(day(batch.expiryDate))} · ${esc(Number(batch.quantity))} ${esc(l.unit)}</div>`).join("")}</td><td class="right">${esc(Number(l.quantity))}</td><td>${esc(l.unit || "item")}</td><td class="right">${money(l.unitPrice)}</td><td class="right">${money(l.amount)}</td></tr>`).join("")}</tbody></table></div><div class="print-total"><span>Total</span><strong>${money(inv.total)}</strong></div>${inv.status === "Issued" ? `<div class="ledger-balance between"><span>Paid: ${money(inv.paid)}</span><strong>Due: ${money(inv.due)}</strong></div>` : ""}${inv.status === "Cancelled" ? `<div class="info-box">Cancelled: ${esc(inv.cancelReason)}</div>` : ""}${nextAppointmentSummary(inv)}`)}${prescription ? `<section class="card mt no-print invoice-linked-prescription"><div class="card-body">${prescription}</div></section>` : ""}<div class="row mt no-print">${canManage("billing") && inv.status === "Draft" ? button("Edit draft", "invoice-edit", id, "", "edit") + button("Issue bill", "invoice-issue", id, "primary", "check") : ""}${canManage("billing") && inv.status === "Issued" && Number(inv.due) > 0 ? button("Collect payment", "payment", id, "primary", "billing") : ""}${canManage("billing") && inv.status === "Issued" && Number(inv.due) > 0 && Number(b.advance) > 0 ? button("Apply advance", "advance-apply", id, "", "rupee") : ""}${owner() && inv.status !== "Cancelled" ? button("Cancel bill", "invoice-cancel", id, "danger") : ""}</div>`;
  if (fullPage)
    return layout(
      `<div class="invoice-detail-page"><div class="breadcrumb no-print"><a href="#/billing/invoices">Invoices</a>${icon("chevron", 11)}<span>${esc(inv.invoiceNumber || "Draft bill")}</span></div>${heading(inv.invoiceNumber || "Draft bill", "Bill and patient account status.", `<a class="btn" href="#/billing/invoices">${icon("back", 16)} Back to invoices</a><a class="btn" href="#/billing/accounts/${inv.patientId}">Open account</a>` + printPrescription + button("Print bill", "print", "", "primary", "print"))}${body}<div class="row mt no-print"><a class="text-btn" href="#/billing/invoices">Back to invoices</a></div></div>`,
      "billing",
    );
  drawer(
    inv.invoiceNumber || "Draft bill",
    "Review the bill, record a payment or print a copy.",
    body,
    "Print bill",
    null,
    true,
    printPrescription,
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
  const due = id ? Number(balance(id).due) : 0;
  drawer(
    inv ? "Collect payment" : due > 0 ? "Collect balance" : id ? "Record patient advance" : "Record payment",
    inv
      ? `${patient(id).name} · ${inv.invoiceNumber} · ${money(inv.due)} due`
      : due > 0
        ? `${patient(id).name} · ${money(due)} pending`
        : "Money received from a patient, with or without a bill.",
    `<div class="form-stack">${id ? `<div class="info-box">Patient: <strong>${esc(patient(id).name)}</strong> · ${esc(patient(id).mrn)}</div>` : patientSelect()}${paymentEditor([{ amount: inv ? Number(inv.due) : "", method: "Cash", reference: "" }], "Amount received (₹)")}<div class="ledger-balance between"><span>Total received</span><strong id="payment-total">${money(inv ? inv.due : 0)}</strong></div>${!inv && due > 0 ? `<div class="between"><span>Still pending after this</span><strong id="payment-after" data-due="${due}">${money(due)}</strong></div>` : ""}<div class="info-box">${inv ? "Payments are applied to this bill. Any excess remains as patient advance." : due > 0 ? "Enter any amount. The oldest unpaid bills are cleared first, and any extra is kept as advance." : id ? "The payment remains as advance until it is applied to a bill." : "Any pending balance is cleared first, oldest bill first. The rest is kept as advance."}</div></div>`,
    "Record payment",
    async (data, key) => {
      const out = await mutate(
        "receipt.create",
        {
          payments: readPayments($("#drawer-form")),
          patientId: id || data.patientId,
          ...(inv ? { invoiceId: inv.invoiceId } : { toBalance: true }),
        },
        key,
      );
      closeDrawer();
      if (route()[0] === "billing") {
        history.replaceState(
          null,
          "",
          `#/billing/accounts/${id || data.patientId}/payments`,
        );
        render();
      } else go(`patients/${id || data.patientId}/billing`);
      receiptView(out.id);
      notify("Payment recorded. Receipt is ready.");
    },
  );
}
function receiptView(id) {
  const r = state.receipts.find((row) => row.receiptId === id);
  if (!r) return;
  const p = patient(r.patientId),
    group = receiptGroup(r),
    total = group.reduce((sum, row) => sum + Number(row.amount), 0);
  drawer(
    r.receiptNumber,
    group.length > 1 ? "Split payment receipt" : "Payment receipt",
    billSheet(r.receiptNumber, "<h2>RECEIPT</h2>", `<dl class="detail-grid"><div class="detail"><dt>Receipt numbers</dt><dd>${esc(group.map((row) => row.receiptNumber).join(", "))}</dd></div><div class="detail"><dt>Received on</dt><dd>${esc(stamp(r.createdAt))}</dd></div><div class="detail"><dt>Patient</dt><dd>${esc(p.name)} · ${esc(p.mrn)}</dd></div></dl><table class="mt"><thead><tr><th>Method</th><th>Reference</th><th class="right">Amount</th></tr></thead><tbody>${group.map((row) => `<tr><td>${esc(row.method)}</td><td>${esc(row.reference || "—")}</td><td class="right mono">${money(row.amount)}</td></tr>`).join("")}</tbody></table><div class="print-total"><span>Amount received</span><strong>${money(total)}</strong></div><p class="muted small">The patient account shows the remaining bill balance.</p>`),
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
const customRole = (id) => state.roles.find((r) => r.clinicRoleId === id);
const checkedPermissions = () => $$('#drawer-form input[name="permissions"]:checked').map((input) => input.value);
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
        ...state.roles.map((r) => [r.clinicRoleId, r.name]),
      ],
      staff?.clinicRoleId || staff?.role || "DOCTOR",
      'required id="staff-role"',
    )}${staff ? "" : field("Initial password", "password", "", "password", 'required maxlength="200" autocomplete="new-password"')}${permissionsEditor(staff?.permissions || rolePermissions.DOCTOR)}<div class="info-box">The role identifies the person's clinic duties. Module permissions control access; a role you created brings its own, which you change in Roles. Doctors can change only their own consultations; staff granted clinical management can enter notes for a doctor.</div></div>`,
    staff ? "Save access" : "Create staff account",
    async (data, key) => {
      const custom = customRole(data.role),
        access = custom ? { role: undefined, clinicRoleId: custom.clinicRoleId, permissions: undefined } : { permissions: checkedPermissions() };
      await mutate(
        staff ? "staff.update" : "staff.create",
        { ...data, ...(staff ? { userId: id } : {}), ...access },
        key,
      );
      closeDrawer();
      notify(staff ? "Staff access updated." : "Staff account created.");
    },
  );
  const picker = $("#staff-role"),
    lock = () => ($("#drawer-form .module-access").disabled = Boolean(customRole(picker.value)));
  let wasCustom = Boolean(customRole(picker.value));
  picker.addEventListener("change", () => {
    const custom = customRole(picker.value);
    // Editing keeps a person's own permissions unless a created role is involved.
    if (!staff || custom || wasCustom) setPermissionChecks(custom?.permissions || rolePermissions[picker.value]);
    wasCustom = Boolean(custom);
    lock();
  });
  lock();
}
function roleForm(id = "") {
  const role = customRole(id);
  if (!owner() || (id && !role)) return;
  const used = role ? state.members.filter((m) => m.clinicRoleId === id).length : 0;
  drawer(
    role ? "Edit role" : "Create role",
    used ? `Changes apply at once to ${used} staff ${used === 1 ? "member" : "members"} with this role.` : "Name the role and choose what it can view and manage.",
    `<div class="form-stack">${field("Role name", "name", role?.name || "", "text", 'required maxlength="60" placeholder="For example, Nurse"')}${select("Type of role", "baseRole", [["RECEPTION", "Staff · does not take appointments"], ["DOCTOR", "Doctor · can be booked and treats patients"]], role?.baseRole || "RECEPTION", `required id="role-base" ${used ? "disabled" : ""}`)}${permissionsEditor(role?.permissions || rolePermissions.RECEPTION)}</div>`,
    role ? "Save role" : "Create role",
    async (data, key) => {
      await mutate("role.save", { ...(role ? { clinicRoleId: id } : {}), name: data.name, baseRole: data.baseRole || role.baseRole, permissions: checkedPermissions() }, key);
      closeDrawer();
      notify(role ? "Role updated." : "Role created. Choose it when you add staff.");
    },
  );
  if (!role) $("#role-base").addEventListener("change", (event) => setPermissionChecks(rolePermissions[event.target.value]));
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
    s ? { originalDoctorUserId: s.doctorUserId, originalWeekday: Number(s.weekday) } : {},
  );
}
document.addEventListener("keydown", (event) => {
  const tab=event.target.closest?.('[data-action="patient-care-tab"]');
  if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();const choices=['visits','prescriptions','files'],index=choices.indexOf(tab.dataset.id);
  const next=event.key==='Home'?0:event.key==='End'?2:(index+(event.key==='ArrowRight'?1:2))%3;
  careHistoryView.tab=choices[next];render();document.getElementById('care-tab-'+choices[next])?.focus();
});
document.addEventListener("click", async (event) => {
  const navLink = event.target.closest(".sidebar .nav-link,.sidebar .brand");
  if (
    navLink &&
    navLink.dataset.action !== "billing-toggle" &&
    mobileSidebar.matches
  )
    closeNavigation();
  const el = event.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action,
    id = el.dataset.id || "";
  if (el.tagName === "A" && el.getAttribute("href") === "#")
    event.preventDefault();
  try {
    if (await clinical.handle(action,id,el)) return;
    switch (action) {
      case "billing-toggle":
        if (route()[0] !== "billing") {
          billingMenuOpen = true;
          if (mobileSidebar.matches) closeNavigation();
          break;
        }
        event.preventDefault();
        billingMenuOpen = !billingMenuOpen;
        $("#billing-submenu").hidden = !billingMenuOpen;
        el.setAttribute("aria-expanded", String(billingMenuOpen));
        $(".nav-chevron", el).innerHTML = icon(
          billingMenuOpen ? "down" : "chevron",
          12,
        );
        break;
      case "followup-book": {
        const followUp = (state.followUps || []).find(
          (f) => f.followUpId === id,
        );
        if (followUp) appointmentForm(followUp.patientId, "", followUp);
        break;
      }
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
        billDraft = null;
        await refresh();
        go(state.mode === "platform" ? "tenants" : homePage());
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
      case "tenant-tab":
        tenantTab = id;
        tenantsPage();
        $(`[data-action="tenant-tab"][data-id="${id}"]`)?.focus();
        break;
      case "tenant-date":
        tenantDateForm(id);
        break;
      case "tenant-limit":
        tenantLimitForm(id);
        break;
      case "password-generate":
        $('#drawer-form [name="password"]').value = newPassword();
        break;
      case "sign-in-copy": {
        const box = $("#sign-in-details");
        box.select();
        // Browsers allow clipboard access only on HTTPS or localhost.
        try {
          await navigator.clipboard.writeText(box.value);
          notify("Sign-in details copied.");
        } catch {
          notify("Press Ctrl+C or Cmd+C to copy the selected details.");
        }
        break;
      }
      case "tenant-new":
        tenantForm();
        break;
      case "tenant-edit":
        tenantForm(id);
        break;
      case "tenant-renew":
        renewalForm(id);
        break;
      case "tenant-export":
        exportTenants();
        break;
      case "login-password":
        loginPasswordForm(...id.split(":"));
        break;
      case "login-disable":
      case "login-enable": {
        const [tenantId, userId] = id.split(":"),
          enable = action === "login-enable",
          login = tenantById(tenantId).logins.find((l) => l.userId === userId);
        simpleAction(enable ? "Enable login" : "Disable login", `${login.name} · ${login.username}`,
          `<div class="info-box">${enable ? "This person can sign in again with their existing password." : "This person loses access immediately. Their past records stay as they are."}</div>`,
          enable ? "Enable login" : "Disable login", "login.status", { tenantId, userId, active: enable ? "Y" : "N" });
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
        billDraft = null;
        billSaving = false;
        state = null;
        closeDrawer();
        renderLogin();
        break;
      case "search":
        patientQuery = "";
        go("patients");
        setTimeout(() => $("#patient-search")?.focus(), 0);
        break;
      case "queue-add":
        queueAddForm();
        break;
      case "queue-register":
        if (canManage("patients") && canManage("appointments")) {
          patientForm("", true, $('#drawer-form [name="reason"]')?.value || "", Boolean($('#drawer-form [name="hasHospitalCard"]:checked')));
        }
        break;
      case "queue-reason": {
        const entry=state.queue.find(e=>e.queueEntryId===id);
        if(!entry||!canManage('appointments'))break;
        simpleAction('Reason for visit',`${patient(entry.patientId).name} · Token ${queueNumber(entry)}`,queueReasonField(entry.reason),'Save reason','queue.reason',{queueEntryId:id});
        break;
      }
      case "queue-next":
      case "queue-done":
      case "queue-skip":
      case "queue-return":
      case "queue-prioritize":
      case "queue-priority-undo":
      case "queue-mark-urgent":
      case "queue-mark-normal":
        if (queueSaving) break;
        queueSaving = true;
        queueOutcomeVersion++;
        el.disabled = true;
        try {
          const operations = {
            "queue-next":"queue.callNext", "queue-done":"queue.finish", "queue-skip":"queue.skip",
            "queue-return":"queue.return",
            "queue-prioritize":"queue.moveToFront", "queue-priority-undo":"queue.clearPriority",
            "queue-mark-urgent":"queue.setUrgency", "queue-mark-normal":"queue.setUrgency"
          };
          const payload = action === "queue-next" ? {queueDate:state.queueDate} : {queueEntryId:id};
          if (operations[action] === "queue.setUrgency") payload.urgent = action === "queue-mark-urgent";
          if (action === "queue-done" && queueCompletionDraft.entryId === id) payload.completionNote = queueCompletionDraft.note;
          const save = action === "queue-done" || action === "queue-skip" ? saveQueueOutcome : mutate;
          const out = await save(operations[action], payload);
          const token = state.queue.find((entry) => entry.queueEntryId === out.id);
          const messages = {
            "queue-next":"called", "queue-done":"completed", "queue-skip":"marked as not appeared",
            "queue-return":"returned to the waiting queue",
            "queue-prioritize":"moved to the front", "queue-priority-undo":"returned to arrival order",
            "queue-mark-urgent":"marked as urgent", "queue-mark-normal":"marked as normal"
          };
          if (token) notify(`Token ${queueNumber(token)} ${messages[action]}.`);
        } finally {
          queueSaving = false;
          if (el.isConnected) el.disabled = false;
        }
        break;
      case "queue-cancel": {
        const entry = state.queue.find(row => row.queueEntryId === id);
        if (!entry || !canManage("appointments")) break;
        simpleAction("Cancel queue token", `${patient(entry.patientId).name} · Token ${queueNumber(entry)}`,
          "<p>The token will be marked Cancelled in Queue Records. Any linked appointment stays as it is.</p>",
          "Cancel token", "queue.cancel", { queueEntryId: id, expectedStatus: entry.status });
        break;
      }
      case "patient-existing":
        closeDrawer(); // The link itself opens the record.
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
        const token=(state.queue||[]).find(e=>e.appointmentId===id&&e.status==="Called");
        const out = await mutate("visit.start", { appointmentId: id, ...(token?{queueEntryId:token.queueEntryId}:{}) });
        visitForm(out.id);
        break;
      }
      case "patient-care-tab": {
        if(!['visits','prescriptions','files'].includes(id))break;
        const y=window.scrollY;careHistoryView.tab=id;render();window.scrollTo(0,y);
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
      case "charge-new":
        invoiceForm(id, true);
        break;
      case "account-invoice":
        accountInvoiceForm(id);
        break;
      case "charge-cancel":
        simpleAction(
          "Cancel unbilled charge",
          "The charge stays in account history.",
          area("Reason", "reason", "", 'required maxlength="1000"'),
          "Cancel charge",
          "charge.cancel",
          { chargeId: id },
        );
        break;
      case "bill-discard":
        billDraft = null;
        go("billing/invoices");
        break;
      case "bill-resume":
        pendingBillStart = null;
        closeDrawer();
        go(billRoute());
        break;
      case "bill-new-confirm": {
        const target = pendingBillStart;
        pendingBillStart = null;
        closeDrawer();
        if (target?.editId) editBill(target.editId, true);
        else if(target?.visitId){billDraft=null;await clinical.handle("clinical-bill",target.visitId,el);}
        else if (target) startBill(target.patientId, target.includeCharges, true);
        break;
      }
      case "invoice-edit":
        editBill(id);
        break;
      case "invoice-new":
        invoiceForm(id);
        break;
      case "invoice-view":
        invoiceView(id);
        break;
      case "invoice-prescription": {
        const invoice = state.invoices.find((item) => item.invoiceId === id);
        if (!invoice) break;
        const back = el.closest(".drawer") ? button("Back to bill", "invoice-view", id, "", "back") : "";
        clinical.showPrescription(patient(invoice.patientId), invoice.prescriptionJson, back);
        break;
      }
      case "invoice-issue":
        await mutate("invoice.issue", { invoiceId: id, draftVersion: state.invoices.find((i) => i.invoiceId === id)?.draftVersion });
        invoiceView(
          id,
          route()[0] === "billing" &&
            route()[1] === "invoices" &&
            route()[2] === id,
        );
        notify("Bill issued. Payment can now be recorded.");
        break;
      case "invoice-cancel":
        simpleAction(
          "Cancel bill",
          "The original bill and its number are retained.",
          `${area("Reason for cancellation", "reason", "", 'required maxlength="1000"')}<div class="info-box mt">Payments allocated to this bill become patient advance. Account charges return to Unbilled. Refunds require a separate recorded action.</div>`,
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
      case "payment-row-add": {
        const editor = el.closest(".payment-editor"),
          rows = readPayments(editor);
        if (rows.length >= 10) {
          notify("Use up to 10 payment methods.");
          break;
        }
        rows.push({
          amount: "",
          method: rows[0]?.method === "Cash" ? "UPI" : "Cash",
          reference: "",
        });
        $(".payment-list", editor).innerHTML = rows
          .map((row, index) =>
            paymentRow(row, index, editor.dataset.amountLabel),
          )
          .join("");
        captureBillDraft();
        updateDraftTotal();
        updatePaymentTotal();
        break;
      }
      case "payment-row-remove": {
        const editor = el.closest(".payment-editor");
        el.closest(".payment-entry").remove();
        $(".payment-list", editor).innerHTML = readPayments(editor)
          .map((row, index) =>
            paymentRow(row, index, editor.dataset.amountLabel),
          )
          .join("");
        captureBillDraft();
        updateDraftTotal();
        updatePaymentTotal();
        break;
      }
      case "line-add":
        // Fill the empty line first instead of stacking up blank ones.
        if (!$$(".bill-line.item [name=serviceId]").some((item) => !item.value)) addLine();
        captureBillDraft();
        $$(".bill-line.item [name=serviceId]").find((item) => !item.value)?.focus();
        break;
      case "line-remove":
        if ($("#bill-form") || $$(".bill-line.item").length > 1) {
          const item = el.closest(".bill-line");
          item.remove();
          captureBillDraft();
          syncMedicine(item.dataset.sourceRowId);
        }
        updateDraftTotal();
        break;
      case "bill-filter":
        billingFilter = id;
        render();
        break;
      case "print":
        setPaper();
        window.print();
        break;
      case "medicine-stock":
        medicineStockView(id);
        break;
      case "medicine-stock-add":
        medicineStockForm(id);
        break;
      case "medicine-new":
        serviceForm("", "medicine");
        break;
      case "medicine-edit":
        serviceForm(id, "medicine");
        break;
      case "service-new":
        serviceForm();
        break;
      case "service-edit":
        serviceForm(id);
        break;
      case "service-status":
      case "medicine-status": {
        const medicine = action === "medicine-status",
          module = medicine ? "medicines" : "services";
        if (!canManage(medicine ? "medicines" : "treatments")) break;
        const service = (state[module] || []).find(
          (item) => item.serviceId === id,
        );
        if (!service) break;
        await mutate(medicine ? "medicine.status" : "service.status", {
          serviceId: id,
          active: service.active === "Y" ? "N" : "Y",
        });
        notify(
          service.active === "Y"
            ? "Item archived. Existing bills are unchanged."
            : "Item reactivated.",
        );
        break;
      }
      case "bill-design":
        billDesignForm();
        break;
      case "clinic-edit":
        simpleAction(
          "Clinic details",
          "These details appear on printed bills and receipts.",
          `<div class="form-stack">${field("Clinic name", "name", state.clinic.name, "text", 'required maxlength="200"')}${field("Phone number", "phone", state.clinic.phone, "tel", 'maxlength="30"')}${select("Clinic type", "clinicType", [["", "Not set"], ...clinicTypes], state.clinic.clinicType || "")}${area("Clinic address", "address", state.clinic.address, 'maxlength="2000"')}${field("Pincode", "pincode", state.clinic.pincode || "", "text", 'inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" title="6-digit pincode"')}${field("GST number", "gstNumber", state.clinic.gstNumber || "", "text", 'pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z]" maxlength="15" autocomplete="off" title="15-character GSTIN, e.g. 33ABCDE1234F1Z5"')}${area("Description", "description", state.clinic.description || "", 'maxlength="2000"')}${select("In-house pharmacy", "pharmacyEnabled", [["N","No · prescription only"],["Y","Yes · supply and bill medicines"]], state.clinic.pharmacyEnabled || "Y")}</div>`,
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
        setPermissionChecks(rolePermissions[$("#staff-role, #role-base").value]);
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
      case "role-new":
        roleForm();
        break;
      case "role-edit":
        roleForm(id);
        break;
      case "role-remove":
        simpleAction("Remove role", `${customRole(id)?.name || "This role"} will no longer be offered for staff.`, '<div class="info-box">A role can be removed only when no active staff member has it.</div>', "Remove role", "role.remove", { clinicRoleId: id });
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
      case "schedule-remove": {
        const [doctorUserId, weekday] = id.split(":");
        simpleAction("Remove working day", "Stop offering new bookings on this working day.",
          '<div class="info-box">Existing appointments and patient history stay unchanged.</div>',
          "Remove working day", "schedule.remove", { doctorUserId, weekday: Number(weekday) });
        break;
      }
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
  if (event.target.closest(".payment-editor")) updatePaymentTotal();
  if (event.target.id === "account-search") {
    accountQuery = event.target.value;
    const list = accountPatients();
    $("#account-results").innerHTML = accountRows(list);
    $("#account-count").textContent =
      `${list.length} ${list.length === 1 ? "account" : "accounts"}`;
  }
  if (event.target.id === "tenant-search") {
    tenantQuery = event.target.value;
    $("#tenant-results").innerHTML = tenantRows();
  }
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
  if (event.target.matches("[data-payment-method]")) {
    // Cash needs no reference, but never hide one that is already written.
    const reference = $("[data-payment-reference]", event.target.closest(".payment-entry"));
    reference.closest("label").hidden = event.target.value === "Cash" && !reference.value;
  }
  if (event.target.id === "account-filter") {
    accountFilter = event.target.value;
    render();
  }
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
  captureBillDraft(false);
  mobileNavOpen = false;
  closeDrawer();
  if (route()[0] === "queue" && route()[1] === "records") refresh().catch((error) => notify(error.message));
  else render();
  window.scrollTo(0, 0);
});
document.addEventListener("input",event=>{if(event.target.id==="queue-completion-note")queueCompletionDraft.note=event.target.value;});
document.addEventListener("input", (event) => {
  if (event.target.id !== "queue-search") return;
  queueSearch = event.target.value;
  updateQueueResults();
});
document.addEventListener("change", async (event) => {
  if (event.target.id === "queue-status") { queueStatus = event.target.value; updateQueueResults(); return; }
  if(event.target.id==="queue-record-status"){queueRecordsStatus=event.target.value;updateQueueResults();return;}
  if (event.target.id !== "queue-record-date" || !event.target.value) return;
  queueRecordsDate = event.target.value;
  event.target.disabled = true;
  try { await refresh(); }
  catch (error) { if (event.target.isConnected) event.target.disabled = false; notify(error.message); }
});
setInterval(() => {
  captureBillDraft(false);
  if (state && route()[0] !== "queue" && document.visibilityState === "visible" && !$(".drawer") && !busy)
    refresh({ preserveBill: true }).catch((e) => notify(e.message));
}, 30000);
setInterval(() => {
  if (state && route()[0] === "queue" && document.visibilityState === "visible" && !$(".drawer") && !document.activeElement?.matches("input,textarea,select") && !$(".queue-record-details[open]") && !busy && !queueSaving)
    refresh().catch((error) => notify(error.message));
}, 10000);
setInterval(updateQueueTimers, 1000);
document.addEventListener("change", (event) => {
  if (!["billPaper", "billTemplate"].includes(event.target.name)) return;
  const picker = event.target.closest(".bill-template"),
    changedField = event.target.name;
  billChoice = billStyle($("[name=billPaper]", picker).value, $("[name=billTemplate]", picker).value);
  picker.innerHTML = billPicker(billChoice);
  $(`[name=${changedField}]`, picker).focus();
  $$(".bill-preview").forEach((sheet) => Object.assign(sheet.dataset, billChoice));
});
// Browsers print the page title at the top and use it as the PDF file name.
let screenTitle = "";
window.addEventListener("beforeprint", () => {
  const sheet = printSheet();
  setPaper();
  if (!sheet) return;
  screenTitle = document.title;
  document.title = sheet.dataset.title || screenTitle;
});
window.addEventListener("afterprint", () => {
  if (screenTitle) document.title = screenTitle;
  screenTitle = "";
});
window.addEventListener("focus", () => {
  captureBillDraft(false);
  if (state && !$(".drawer")) refresh({ preserveBill: true }).catch((e) => notify(e.message));
});
window.addEventListener("beforeunload", (event) => {
  if (billDraft?.dirty && !billSaving) {
    event.preventDefault();
    event.returnValue = "";
  }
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
