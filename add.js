// Form key in manual (add.html). Data dan validation datang dari common.js.
const form = $("addForm");
const fields = form.elements;
const choices = (label, list) => `<option value="">Select ${label}</option>` + list.map(v => `<option>${v}</option>`).join("");
fields.state.innerHTML = choices("state", STATES);
fields.source.innerHTML = choices("source", SOURCES);
fields.orderStatus.innerHTML = choices("order status", ORDER_STATUSES);
fields.label.innerHTML = choices("label", LABELS);

// Edit mode: add.html?no=3
const editNo = Number(new URLSearchParams(location.search).get("no"));
const editing = editNo ? data.records.find(r => r.no === editNo) : null;
if (editNo && !editing) location.replace("index.html");   // rekod dah tiada

// Tunjuk field ikut report yang dipilih (belum pilih = field Sales Report)
function showFields() {
  const order = fields.report.value === ORDER_REPORT;
  form.querySelectorAll("[data-for]").forEach(el => el.hidden = el.dataset.for !== (order ? "order" : "team"));
  $("dateLabel").textContent = order ? "Order Date" : "Date";
  if (!editing) return;
  // edit: semua field yang boleh diubah ditunjuk; report, Label dan Order ID tak boleh diubah
  form.querySelectorAll("[data-for='order']").forEach(el => el.hidden = false);
  $("reportField").hidden = true;
  fields.label.closest("label").hidden = true;
  fields.orderId.closest("label").hidden = true;
  fields.orderStatus.closest("label").hidden = !order;
  $("dateLabel").textContent = "Date";
}

const EDITABLE = ["name", "phone", "email", "address", "state", "source", "sku", "date"];
const statusField = () => fields[fields.report.value === ORDER_REPORT ? "orderStatus" : "teamStatus"];
if (editing) {
  document.title = "Edit data - Sales Data Report";
  $("pageTitle").textContent = "Edit data";
  fields.report.value = editing.report;
  // status dari Excel mungkin tiada dalam senarai
  if (editing.status && !ORDER_STATUSES.includes(editing.status)) fields.orderStatus.add(new Option(editing.status));
  if (editing.source && !SOURCES.includes(editing.source)) fields.source.add(new Option(editing.source));
  EDITABLE.forEach(k => fields[k].value = editing[k] || "");
  statusField().value = editing.status || "";
  if (editing.dupOf) {
    $("editInfo").hidden = false;
    $("editInfo").innerHTML = `Duplicate of No <b>${editing.dupOf}</b>`;
  }
  // maklumat sistem: untuk baca sahaja
  $("readOnly").hidden = false;
  $("roNo").value = editing.no;
  $("roId").value = editing.id;
  $("roReport").value = editing.report + " Report";
  $("roOrderId").value = editing.orderId;
  $("roOrderField").hidden = !editing.orderId;
  $("roRepeat").value = showRepeat({ repeat:repeatCounts(data.records)[editing.id] });
  $("roApp").value = "-";
  checkAppUsers([editing.phone]).then(result => {
    if (result) $("roApp").value = result.registered.has(editing.phone) ? "Yes" : "No";
  }).catch(() => {});
}
fields.report.addEventListener("change", showFields);
window.addEventListener("pageshow", showFields);
showFields();

// Gambaran form asal, untuk tahu ada perubahan atau tak
const values = () => Object.fromEntries([...fields].filter(f => f.name).map(f => [f.name, f.value]));
const initial = values();
const isDirty = () => fields.date.validity.badInput || Object.entries(values()).some(([k, v]) => v !== initial[k]);
let leaving = false;
function goToList() { leaving = true; location.href = "index.html"; }
// menu sidebar, butang Back browser, tutup tab
window.addEventListener("beforeunload", e => { if (!leaving && isDirty()) e.preventDefault(); });
window.addEventListener("pageshow", () => leaving = false);

function showError(list) {
  $("addError").className = "msg err";
  $("addError").innerHTML = list.map(esc).join("<br>");
  window.scrollTo(0, 0);
}

const NAMES = { orderId:"Order ID", status:"Status", date:"Date", email:"Email", name:"Full Name", phone:"Phone",
  address:"Address", state:"State", sku:"SKU Purchase", label:"Label" };

// Rule sama macam upload. Phone mesti betul; field lain yang salah format disimpan kosong,
// tapi user diberitahu dulu supaya apa yang ditaip tak hilang senyap.
function checkRecord(r) {
  const { error, blanked } = validateRecord(r);
  if (error) { showError([error === "empty" ? "Phone is empty" : "Phone is not valid"]); return false; }
  // tarikh separuh taip dibaca sebagai kosong
  if (fields.date.validity.badInput) blanked.push("date");
  const names = blanked.map(k => NAMES[k] || k).join(", ");
  return !blanked.length || confirm(`Wrong format, will be saved empty: ${names}. Continue?`);
}

// Simpan perubahan pada rekod yang sama (tak buat rekod baru)
function saveEdit() {
  const now = values();
  const statusName = statusField().name;
  const changed = [...EDITABLE, statusName].filter(k => now[k].trim() !== initial[k]);
  const r = Object.fromEntries(EDITABLE.map(k => [k, now[k].trim()]));
  r.status = now[statusName].trim();
  if (!checkRecord(r)) return;

  data = load();   // data terkini, kalau tab lain dah ubah
  const rec = data.records.find(x => x.no === editing.no);
  if (!rec) return showError(["This record was deleted. Nothing was saved."]);
  if (!changed.length) return goToList();

  if (r.phone !== rec.phone) {
    const others = data.records.filter(x => x.phone === r.phone && x.no !== rec.no);
    const taken = rec.report === TEAM_REPORT && others.find(x => x.report === TEAM_REPORT && !x.dupOf);
    if (taken) return showError([`Phone ${r.phone} already has a ${TEAM_REPORT} Report record (No ${taken.no}). One phone can only have one.`]);
    if (others.length && !confirm(`Phone ${r.phone} already belongs to ${others[0].id} (${others.length} record(s)). This record will use that Unique ID. Continue?`)) return;
  }
  if (rec.dupOf) {
    // data dah tak sama dengan rekod asal, jadi bukan duplicate lagi
    if (rec.report === TEAM_REPORT && r.phone === rec.phone) return showError([`This is a duplicate. Edit the original record (No ${rec.dupOf}) instead.`]);
    if (!confirm(`This record is a duplicate of No ${rec.dupOf}. After this change it is no longer marked Duplicate and will be counted. Continue?`)) return;
    delete rec.dupOf;
  }
  // hanya field yang user ubah ditulis
  changed.forEach(k => { const key = k === statusName ? "status" : k; rec[key] = r[key]; });
  assignIds(data);
  if (!commit()) return showError([SAVE_FAILED]);
  try { sessionStorage.setItem(FLASH_KEY, JSON.stringify({ no:rec.no, edited:true })); } catch (err) {}
  goToList();
}

form.onsubmit = e => {
  e.preventDefault();   // kekal di page ni kalau ada yang salah
  const report = fields.report.value;
  if (!report) return showError(["Report Type is empty"]);
  if (editing) return saveEdit();

  const value = name => fields[name].value.trim();
  const keys = report === ORDER_REPORT
    ? ["name", "phone", "email", "address", "state", "source", "sku", "date", "orderId"]
    : ["name", "phone", "label", "date"];
  const r = Object.fromEntries(keys.map(k => [k, value(k)]));
  r.status = value(report === ORDER_REPORT ? "orderStatus" : "teamStatus");

  if (!checkRecord(r)) return;

  data = load();   // data terkini, kalau tab lain dah ubah
  const old = findRecord(data, r, report);
  const changes = old ? changesFor(old, r) : [];
  if (changes.length) {   // tiada data baru = disimpan sebagai Duplicate, macam upload
    const what = report === ORDER_REPORT ? `this order (No ${old.no})` : `this phone's ${TEAM_REPORT} Report record (No ${old.no})`;
    const list = changes.map(f => NAMES[f] || f[0].toUpperCase() + f.slice(1)).join(", ");
    if (!confirm(`Already saved: ${what}. Update it? Fields to change: ${list}`)) return;
  }
  const result = addRecords(data, [r], report);
  if (!commit()) return showError([SAVE_FAILED]);
  try { sessionStorage.setItem(FLASH_KEY, JSON.stringify({ no:result.lastNo, updated:!!result.updated })); } catch (err) {}
  goToList();
};

// Back dan Cancel: tanya dulu kalau ada perubahan yang belum save
function leave() {
  if (isDirty() && !confirm("You have unsaved changes. Leave without saving?")) return;
  goToList();
}
$("btnBack").onclick = leave;
$("btnCancel").onclick = leave;
