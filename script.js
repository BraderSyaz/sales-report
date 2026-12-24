// ===== Status app (ikut checkAppUsers) =====
let appInfo = null;                       // null = belum ada senarai, tunjuk "-"
let appAsked = null, appPending = Promise.resolve();
// Semak semula bila senarai phone dalam data berubah
function syncAppStatus() {
  const phones = [...new Set(data.records.map(r => r.phone))];
  const key = phones.join();
  if (key === appAsked) return;
  appAsked = key;
  appPending = checkAppUsers(phones)
    .catch(() => null)
    .then(result => { if (key === appAsked) { appInfo = result; render(); } });
}
function recheckApp() { appAsked = null; render(); }

// ===== Auto detect: App Registered & Repeat =====
function withSystemFields() {
  const times = repeatCounts(data.records);
  return data.records.map(r => ({ ...r, type: r.id.slice(0, 2), app: appInfo ? (appInfo.registered.has(r.phone) ? "Yes" : "No") : "", repeat: times[r.id] || 0 }));
}

function filtered() {
  const q = $("fSearch").value.trim().toLowerCase();
  const source = $("fSource").value, state = $("fState").value, app = $("fApp").value;
  const repeat = $("fRepeat").value, from = $("fFrom").value, to = $("fTo").value;
  const report = $("fReport").value, type = $("fType").value, status = $("fStatus").value.toLowerCase();
  const dup = $("fDup").value;
  return withSystemFields().filter(r =>
    (!dup || (dup === "only") === !!r.dupOf) &&
    (!report || r.report === report) &&
    (!type || r.type === type) &&
    (!status || r.status.toLowerCase() === status) &&
    (!q || [r.id, r.orderId, r.name, r.phone, r.email, r.sku].join(" ").toLowerCase().includes(q)) &&
    (!source || r.source === source) &&
    (!state || r.state === state) &&
    (!app || r.app === app) &&
    (!repeat || (repeat === "repeat" ? r.repeat > 1 : r.repeat === 1)) &&
    (!from || (r.date && r.date >= from)) &&
    (!to || (r.date && r.date <= to))
  ).sort((a, b) => a.no - b.no);
}

const showDate = iso => iso.split("-").reverse().join("/");

// Senarai status dan source ikut data yang ada (source tetap ada pilihan asal)
function fillFilter(id, label, values) {
  const found = new Map(values.filter(Boolean).map(v => [v.toLowerCase(), v]));
  const html = `<option value="">${label}: All</option>` + [...found.values()].sort().map(v => `<option>${esc(v)}</option>`).join("");
  const select = $(id);
  if (select.dataset.html === html) return;
  const current = select.value;
  select.innerHTML = select.dataset.html = html;
  select.value = found.get(current.toLowerCase()) || "";
}
function renderDataOptions() {
  fillFilter("fStatus", "Status", data.records.map(r => r.status));
  fillFilter("fSource", "Source", [...SOURCES, ...data.records.map(r => r.source)]);
}

let page = 1;
const pageSize = () => Number($("pageSize").value) || 10;

function render() {
  syncAppStatus();
  renderDataOptions();
  const rows = filtered();
  const pages = Math.max(1, Math.ceil(rows.length / pageSize()));
  page = Math.min(Math.max(page, 1), pages);
  const size = pageSize(), start = (page - 1) * size;
  const text = v => esc(v) || "-";

  $("tbody").innerHTML = rows.length ? rows.slice(start, start + size).map(r => `
    <tr data-no="${r.no}" tabindex="0" title="Click to edit">
      <td>${r.no}</td>
      <td><b>${esc(r.id)}</b>${r.dupOf ? ` <span class="badge dup" title="Duplicate of No ${r.dupOf}">Duplicate</span>` : ""}</td>
      <td>${text(r.name)}</td>
      <td><a class="wa" href="${esc(waLink(r.phone))}" target="_blank" rel="noopener" title="Chat on WhatsApp">${esc(r.phone)}</a></td>
      <td>${r.app ? `<span class="badge ${r.app === "Yes" ? "yes" : "no"}">${r.app === "Yes" ? "✓ Yes" : "No"}</span>` : "-"}</td>
      <td><span class="badge ${r.repeat > 1 ? "rep" : "no"}">${showRepeat(r)}</span></td>
      <td><button class="del" title="Delete" data-no="${r.no}">✕</button></td>
    </tr>`).join("") : `<tr><td colspan="7" class="empty">No records found</td></tr>`;

  // Kad ringkasan ikut filter yang dipilih (semua page)
  const unique = [...new Map(rows.filter(r => !r.dupOf).map(r => [r.id, r])).values()];   // duplicate tak dikira
  $("sRecords").textContent = rows.length;
  $("sCustomers").textContent = unique.filter(r => r.type === "OC").length;
  $("sProspects").textContent = unique.filter(r => r.type === "OP").length;
  $("sRepeat").textContent = unique.filter(r => r.repeat > 1).length;
  $("sApp").textContent = appInfo ? unique.filter(r => r.app === "Yes").length : "-";
  $("sAppInfo").textContent = appInfo ? appInfo.note : "No app user list uploaded";
  $("count").textContent = rows.length
    ? `Showing ${start + 1}-${Math.min(start + size, rows.length)} of ${rows.length} records (${data.records.length} total)`
    : `Showing 0 of ${data.records.length} records`;
  const pageSelect = $("pageSelect");
  if (pageSelect.options.length !== pages) pageSelect.replaceChildren(...Array.from({ length:pages }, (_, i) => new Option(i + 1)));
  pageSelect.value = page;
  $("pageInfo").textContent = `of ${pages}`;
  $("btnPrev").disabled = page <= 1;
  $("btnNext").disabled = page >= pages;
}

function message(type, html) {
  $("msg").className = "msg " + type;
  $("msg").innerHTML = html;
}

async function downloadWorkbook(wb, filename) {
  const buffer = await wb.xlsx.writeBuffer();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buffer], { type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function styleHeader(ws, rowNo = 1) {
  ws.getRow(rowNo).eachCell(c => {
    c.font = { bold:true, color:{ argb:"FFFFFFFF" } };
    c.fill = { type:"pattern", pattern:"solid", fgColor:{ argb:"FFA81C60" } };
  });
  ws.views = [{ state:"frozen", ySplit:rowNo }];
}

// ===== Download template kosong =====
const TEMPLATE_ROWS = 500;
async function downloadTemplate(report) {
  const columns = report === ORDER_REPORT ? ORDER_COLUMNS : TEAM_COLUMNS;
  const headerRow = report === ORDER_REPORT ? 1 : 3;   // sama macam fail sebenar
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(report);
  columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
    ws.getCell(headerRow, i + 1).value = c.title;
  });
  if (report === TEAM_REPORT) ws.getCell("A1").value = "DATABASE TEAM SALE";
  styleHeader(ws, headerRow);

  const first = headerRow + 1, last = headerRow + TEMPLATE_ROWS;
  const lastLetter = ws.getColumn(columns.length).letter;
  columns.forEach((col, i) => {
    const column = ws.getColumn(i + 1), letter = column.letter;
    // teks, supaya 0 depan phone dan ORDER ID panjang tak rosak
    if (["orderId", "phone", "date"].includes(col.key)) column.numFmt = "@";
    const list = { label:[...LABELS, ...SKIP_LABELS], state:STATES, source:SOURCES }[col.key];
    if (list) {
      for (let row = first; row <= last; row++) {
        ws.getCell(letter + row).dataValidation = {
          type:"list", allowBlank:true, formulae:[`"${list.join(",")}"`],
          showErrorMessage:true, error:"Please pick from the dropdown"
        };
      }
    }
    if (col.required) {
      // cell kosong jadi merah bila row tu dah mula diisi
      ws.addConditionalFormatting({
        ref:`${letter}${first}:${letter}${last}`,
        rules:[{ type:"expression", priority:1, formulae:[`AND(COUNTA($A${first}:$${lastLetter}${first})>0,${letter}${first}="")`],
          style:{ fill:{ type:"pattern", pattern:"solid", bgColor:{ argb:"FFF8B4B4" } } } }]
      });
    }
  });
  await downloadWorkbook(wb, `${report.toLowerCase()}-template.xlsx`);
}

// ===== Baca fail Excel =====
function cellText(v) {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if (v.richText) return v.richText.map(t => t.text).join("").trim();
    if ("result" in v) return cellText(v.result);
    if ("text" in v) return cellText(v.text);
    return "";
  }
  return String(v).trim();
}
const headerText = v => cellText(v).replace(/\s+/g, " ").toUpperCase();
function headerMap(row) {
  const map = {};
  row.eachCell((c, n) => { map[headerText(c.value)] ??= n; });   // header berulang: ambil yang pertama
  return map;
}
// Baca satu row ikut column; value = nilai asal cell
function readRow(row, header, columns) {
  const r = {}, value = {};
  columns.forEach(c => {
    const n = header[c.title];
    value[c.key] = n ? row.getCell(n).value : null;
    r[c.key] = cellText(value[c.key]);
  });
  return { r, value };
}
const titles = columns => Object.fromEntries(columns.map(c => [c.key, c.title]));

// Kira baris yang dilangkau / field yang dikosongkan, ikut sebab
const count = (tally, reason) => tally[reason] = (tally[reason] || 0) + 1;
const listTally = tally => Object.entries(tally).map(([reason, n]) => `${reason}: ${n}`).join(", ");
const PHONE_REASONS = { empty:"no phone", invalid:"invalid phone" };
const FIELD_NAMES = { date:"Date", state:"State", email:"Email", sku:"SKU", orderId:"Order ID" };

function parseOrders(wb) {
  const ws = wb.worksheets[0];
  const header = headerMap(ws.getRow(1));
  const missing = ORDER_COLUMNS.filter(c => c.required && !header[c.title]).map(c => c.title);
  if (missing.length) return { fatal:`Missing column(s) in row 1: ${missing.join(", ")}` };

  const incoming = [], skipped = {}, blanked = {};
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const { r, value } = readRow(row, header, ORDER_COLUMNS);
    if (Object.values(r).every(v => !v)) return;   // row kosong diabaikan

    r.sku = skuFrom(r.product);
    const check = validateRecord(r);
    if (check.error) return count(skipped, PHONE_REASONS[check.error]);
    if (r.product && !r.sku) check.blanked.push("sku");   // tiada kod macam "1x CODE"
    // nombor terlalu panjang dah hilang digit dalam Excel, jadi ORDER ID tu tak boleh dipercayai
    if (typeof value.orderId === "number" && !Number.isSafeInteger(value.orderId)) { r.orderId = ""; check.blanked.push("orderId"); }
    check.blanked.forEach(k => count(blanked, FIELD_NAMES[k]));
    incoming.push(r);
  });
  return { incoming, skipped, blanked, notes:[] };
}

const MONTHS = { jan:1, feb:2, mac:3, mar:3, apr:4, mei:5, may:5, jun:6, jul:7, ogo:8, aug:8, sep:9, okt:10, oct:10, nov:11, dis:12, dec:12 };
// Tarikh team sale: DATE boleh jadi tarikh penuh, atau hari (1-31) digabung dengan YEAR dan MONTH
function teamDate(r, value) {
  if (value.day instanceof Date) return r.day;
  if (!r.day) return "";
  const full = parseOrderDate(r.day);
  if (full) return full;
  const month = value.month instanceof Date ? value.month.getUTCMonth() + 1
    : Number(r.month) || MONTHS[r.month.slice(0, 3).toLowerCase()];
  return parseDate(`${r.year}-${month}-${r.day}`);
}

function parseTeam(wb) {
  // cari sheet dan baris header yang ada "PHONE NO"
  const found = [];
  wb.worksheets.forEach(ws => {
    let headerRow = 0;
    ws.eachRow((row, n) => { if (!headerRow && headerMap(row)["PHONE NO"]) headerRow = n; });
    if (headerRow) found.push({ ws, headerRow });
  });
  if (!found.length) return { fatal:'No header row with "PHONE NO" was found' };
  const { ws, headerRow } = found[0];
  const header = headerMap(ws.getRow(headerRow));

  const skipped = {}, blanked = {};
  const incoming = [];
  ws.eachRow((row, n) => {
    if (n <= headerRow) return;
    const { r, value } = readRow(row, header, [...TEAM_COLUMNS, ...DATE_PARTS]);
    // row yang cuma ada nombor / tarikh dikira kosong
    if (["name", "phone", "label", "status"].every(k => !r[k])) return;

    const excluded = SKIP_LABELS.find(l => l.toLowerCase() === r.label.toLowerCase());
    if (excluded) return count(skipped, excluded);
    const date = teamDate(r, value);
    r.date = date || "";
    const check = validateRecord(r);
    if (check.error) return count(skipped, PHONE_REASONS[check.error]);
    if (date === null) check.blanked.push("date");
    check.blanked.forEach(k => count(blanked, FIELD_NAMES[k]));
    incoming.push(r);
  });

  const notes = found.length > 1 ? [`Only sheet "${ws.name}" was read.`] : [];
  return { incoming, skipped, blanked, notes };
}

async function uploadFile(file, report) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const { fatal, incoming, skipped, blanked, notes } = report === ORDER_REPORT ? parseOrders(wb) : parseTeam(wb);

  if (fatal) return message("err", `Upload rejected. ${esc(fatal)}.`);
  const skippedTotal = Object.values(skipped).reduce((sum, n) => sum + n, 0);
  if (!incoming.length && !skippedTotal) return message("err", "The file has no data rows.");

  data = load();
  const result = addRecords(data, incoming, report);
  if (!commit()) { render(); return message("err", SAVE_FAILED); }
  render();
  const lines = [`✓ ${report} Report: ${result.added} added, ${result.updated} updated, ${result.duplicate} duplicate (added and marked), ${skippedTotal} skipped.`];
  if (skippedTotal) lines.push(`Skipped: ${listTally(skipped)}.`);
  if (Object.keys(blanked).length) lines.push(`Left empty (wrong format): ${listTally(blanked)}.`);
  message("ok", [...lines, ...notes].map(esc).join("<br>"));
}

// ===== Export report (ikut filter, semua page) =====
async function exportReport() {
  await appPending;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Report");
  ws.columns = [
    ["No", "no", 8], ["Unique ID", "id", 14], ["Duplicate", "duplicate", 11], ["Report", "report", 12], ["Order ID", "orderId", 22],
    ["Full Name", "name", 28], ["Phone", "phone", 16], ["Email", "email", 28], ["Address", "address", 40],
    ["State", "state", 18], ["Source", "source", 12], ["SKU Purchase", "sku", 18], ["Date", "date", 14],
    ["Status", "status", 16], ["Label", "label", 12],
    ["App Registered", "app", 16], ["Repeat", "repeat", 10]
  ].map(([header, key, width]) => ({ header, key, width }));
  styleHeader(ws);
  filtered().forEach(r => ws.addRow({ ...r, date:showDate(r.date), app:r.app || "-", repeat:showRepeat(r), duplicate:r.dupOf ? "Yes" : "No" }));
  await downloadWorkbook(wb, "sales-report.xlsx");
}

// ===== Event =====
const options = (label, list) => `<option value="">${label}: All</option>` + list.map(v => `<option>${v}</option>`).join("");
$("fState").innerHTML = options("State", STATES);

const needExcel = fn => async () => {
  if (!window.ExcelJS) return message("err", "Excel library failed to load. Check your internet connection and refresh.");
  await fn();
};
// Pop-up pilihan. Pulang value butang yang ditekan, atau "" kalau Cancel / Esc.
function choose(title, options) {
  const dialog = $("reportDialog");
  $("dialogTitle").textContent = title;
  $("dialogChoices").innerHTML = options.map(([value, label]) => `<button value="${value}" class="primary">${label}</button>`).join("");
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise(done => dialog.addEventListener("close", () => done(dialog.returnValue), { once:true }));
}
const chooseReport = title => choose(title, [["Sales", "Sales Report"], ["Founder", "Founder Report"]]);
let uploadReport = "";
$("btnAdd").onclick = () => location.href = "add.html";
$("btnTemplate").onclick = async () => {
  const report = await chooseReport("Download template for which report?");
  if (report) await needExcel(() => downloadTemplate(report))();
};
$("btnExport").onclick = needExcel(exportReport);
$("btnUpload").onclick = async () => {
  uploadReport = await choose("What do you want to upload?", [["Sales", "Sales Report"], ["Founder", "Founder Report"]]);
  if (!uploadReport) return;
  $("fileInput").click();
};
$("fileInput").onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    await needExcel(() => uploadFile(file, uploadReport))();
  }
  catch (err) { message("err", "Could not read this file. Make sure it is a valid file."); }
  e.target.value = "";
};
const FILTERS = ["fSearch","fReport","fType","fStatus","fSource","fState","fApp","fRepeat","fDup","fFrom","fTo"];
FILTERS.forEach(id => $(id).oninput = () => { page = 1; render(); });
$("btnClear").onclick = () => {
  FILTERS.forEach(id => $(id).value = "");
  page = 1;
  render();
};
const goToPage = n => { page = n; render(); document.querySelector(".table-wrap").scrollIntoView({ block:"nearest" }); };
$("btnPrev").onclick = () => goToPage(page - 1);
$("pageSelect").oninput = () => goToPage(Number($("pageSelect").value));
$("btnNext").onclick = () => goToPage(page + 1);
// Klik / Enter pada baris buka page edit. Link WhatsApp dan butang ✕ tak termasuk.
function openRecord(no) {
  const filters = Object.fromEntries(FILTERS.map(id => [id, $(id).value]));
  try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ filters, page })); } catch (e) {}
  location.href = "add.html?no=" + no;
}
$("tbody").onkeydown = e => {
  if (e.key === "Enter" && e.target.matches("tr[data-no]")) openRecord(e.target.dataset.no);
};
$("tbody").onclick = e => {
  const row = e.target.closest("tr[data-no]");
  // tak buka kalau user tengah select teks untuk copy
  if (row && !e.target.closest("a, button") && !String(getSelection())) openRecord(row.dataset.no);
  const btn = e.target.closest(".del");
  if (btn && confirm("Delete this record?")) {
    data = load();
    removeRecord(data, Number(btn.dataset.no));
    if (!commit()) message("err", SAVE_FAILED);
    render();
  }
};
// Page lain (add.html) atau tab lain mungkin dah ubah data, jadi baca semula
const refresh = () => { data = load(); render(); };
window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
window.addEventListener("storage", e => { if (e.key === STORE_KEY) refresh(); if (e.key === APP_KEY) recheckApp(); });
$("btnReset").onclick = () => {
  data = load();
  const n = data.records.length;
  $("deleteInfo").textContent = `${n} record${n === 1 ? "" : "s"} and the app user list will be deleted. This cannot be undone.`;
  $("resetNumbers").checked = false;
  $("deleteDialog").returnValue = "";   // Esc tak ubah returnValue, jadi kosongkan dulu
  $("deleteDialog").showModal();
};
// klik luar pop-up = Cancel (padding dalam pop-up tak dikira luar)
$("deleteDialog").onclick = e => {
  if (e.target !== e.currentTarget) return;
  const box = e.currentTarget.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) e.currentTarget.close("");
};
$("deleteDialog").onclose = () => {
  if ($("deleteDialog").returnValue !== "delete") return;
  data = load();
  const { nextNo, nextId } = data;
  data = emptyData();
  // tak reset: No, OC dan OP sambung dari yang terakhir
  if (!$("resetNumbers").checked) Object.assign(data, { nextNo, nextId });
  localStorage.removeItem(APP_KEY);
  appAsked = null;
  if (commit()) $("msg").className = "msg";
  else message("err", SAVE_FAILED);
  page = 1;
  render();
};
// Saiz page diingat; filter dan page dipulihkan bila balik dari page edit
try { $("pageSize").value = localStorage.getItem(SIZE_KEY) || "10"; } catch (e) {}
if (!$("pageSize").value) $("pageSize").value = "10";
$("pageSize").oninput = () => {
  try { localStorage.setItem(SIZE_KEY, $("pageSize").value); } catch (e) {}
  page = 1;
  render();
};
function restoreView() {
  let view = null;
  try { view = JSON.parse(sessionStorage.getItem(VIEW_KEY)); sessionStorage.removeItem(VIEW_KEY); } catch (e) {}
  if (!view) return;
  renderDataOptions();   // pilihan status dan source kena wujud dulu
  FILTERS.forEach(id => $(id).value = view.filters[id] || "");
  page = view.page;
}
// butang Back browser pulihkan page terus, jadi simpanan tu dah tak diperlukan
window.addEventListener("pageshow", e => { if (e.persisted) try { sessionStorage.removeItem(VIEW_KEY); } catch (err) {} });
restoreView();
render();

// Mesej berjaya selepas save di add.html
function showAdded() {
  let flash = null;
  try { flash = JSON.parse(sessionStorage.getItem(FLASH_KEY)); sessionStorage.removeItem(FLASH_KEY); } catch (e) {}
  const rec = flash && data.records.find(r => r.no === flash.no);
  if (!rec) return;
  const index = filtered().findIndex(r => r.no === rec.no);
  // rekod baru: pergi ke page dia. Rekod diedit: kekal di page yang user tinggalkan.
  if (!flash.edited && index >= 0) { page = Math.floor(index / pageSize()) + 1; render(); }
  const action = flash.edited ? "updated" : `${flash.updated ? "updated in" : "added to"} ${rec.report} Report` + (rec.dupOf ? ` and marked Duplicate of No ${rec.dupOf}` : "");
  const hidden = index < 0 ? " It is hidden by the current filters." : "";
  message("ok", `✓ Record No ${rec.no} (${esc(rec.id)}) ${action}.${hidden}`);
}
showAdded();
