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
  const times = {};
  data.records.forEach(r => { if (isCompleted(r)) times[r.id] = (times[r.id] || 0) + 1; });   // order Completed sahaja
  return data.records.map(r => ({ ...r, type: r.id.slice(0, 2), app: appInfo ? (appInfo.registered.has(r.phone) ? "Yes" : "No") : "", repeat: times[r.id] || 0 }));
}

function filtered() {
  const q = $("fSearch").value.trim().toLowerCase();
  const source = $("fSource").value, state = $("fState").value, app = $("fApp").value;
  const repeat = $("fRepeat").value, from = $("fFrom").value, to = $("fTo").value;
  const report = $("fReport").value, type = $("fType").value, status = $("fStatus").value.toLowerCase();
  return withSystemFields().filter(r =>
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
const showRepeat = r => r.repeat ? r.repeat + "x" : "-";

// Senarai status ikut data yang ada
function renderStatusOptions() {
  const found = new Map(data.records.filter(r => r.status).map(r => [r.status.toLowerCase(), r.status]));
  const html = `<option value="">Status: All</option>` + [...found.values()].sort().map(v => `<option>${esc(v)}</option>`).join("");
  const select = $("fStatus");
  if (select.dataset.html === html) return;
  const current = select.value;
  select.innerHTML = select.dataset.html = html;
  select.value = found.get(current.toLowerCase()) || "";
}

let page = 1;
const pageSize = () => Number($("pageSize").value) || 10;

function render() {
  syncAppStatus();
  renderStatusOptions();
  const rows = filtered();
  const pages = Math.max(1, Math.ceil(rows.length / pageSize()));
  page = Math.min(Math.max(page, 1), pages);
  const size = pageSize(), start = (page - 1) * size;
  const text = v => esc(v) || "-";

  $("tbody").innerHTML = rows.length ? rows.slice(start, start + size).map(r => `
    <tr data-no="${r.no}" tabindex="0" title="Click to edit">
      <td>${r.no}</td>
      <td><b>${esc(r.id)}</b></td>
      <td>${text(r.name)}</td>
      <td><a class="wa" href="${esc(waLink(r.phone))}" target="_blank" rel="noopener" title="Chat on WhatsApp">${esc(r.phone)}</a></td>
      <td>${text(r.email)}</td>
      <td class="address">${text(r.address)}</td>
      <td>${text(r.state)}</td>
      <td>${text(r.source)}</td>
      <td>${text(r.sku)}</td>
      <td>${showDate(r.date) || "-"}</td>
      <td>${text(r.status)}</td>
      <td>${r.app ? `<span class="badge ${r.app === "Yes" ? "yes" : "no"}">${r.app === "Yes" ? "✓ Yes" : "No"}</span>` : "-"}</td>
      <td><span class="badge ${r.repeat > 1 ? "rep" : "no"}">${showRepeat(r)}</span></td>
      <td><button class="del" title="Delete" data-no="${r.no}">✕</button></td>
    </tr>`).join("") : `<tr><td colspan="14" class="empty">No records found</td></tr>`;

  // Kad ringkasan ikut filter yang dipilih (semua page)
  const unique = [...new Map(rows.map(r => [r.id, r])).values()];
  $("sRecords").textContent = rows.length;
  $("sCustomers").textContent = unique.filter(r => r.type === "OC").length;
  $("sProspects").textContent = unique.filter(r => r.type === "OP").length;
  $("sRepeat").textContent = unique.filter(r => r.repeat > 1).length;
  $("sApp").textContent = appInfo ? unique.filter(r => r.app === "Yes").length : "-";
  $("sAppInfo").textContent = appInfo ? appInfo.note : "No app user list uploaded";
  $("count").textContent = rows.length
    ? `Showing ${start + 1}-${Math.min(start + size, rows.length)} of ${rows.length} records (${data.records.length} total)`
    : `Showing 0 of ${data.records.length} records`;
  $("pageInfo").textContent = `Page ${page} of ${pages}`;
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
  const columns = report === "Sales" ? SALES_COLUMNS : FOUNDER_COLUMNS;
  const headerRow = report === "Sales" ? 1 : 3;   // sama macam fail sebenar
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(report);
  columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
    ws.getCell(headerRow, i + 1).value = c.title;
  });
  if (report === "Founder") ws.getCell("A1").value = "DATABASE TEAM SALE";
  styleHeader(ws, headerRow);

  const first = headerRow + 1, last = headerRow + TEMPLATE_ROWS;
  const lastLetter = ws.getColumn(columns.length).letter;
  columns.forEach((col, i) => {
    const column = ws.getColumn(i + 1), letter = column.letter;
    // teks, supaya 0 depan phone dan ORDER ID panjang tak rosak
    if (["orderId", "phone", "date"].includes(col.key)) column.numFmt = "@";
    const list = col.key === "label" ? LABELS : col.key === "state" ? STATES : null;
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

function parseSales(wb, source) {
  const ws = wb.worksheets[0];
  const header = headerMap(ws.getRow(1));
  const missing = SALES_COLUMNS.filter(c => c.required && !header[c.title]).map(c => c.title);
  if (missing.length) return { fatal:`Missing column(s) in row 1: ${missing.join(", ")}` };

  const names = titles(SALES_COLUMNS);
  const incoming = [], errors = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const { r, value } = readRow(row, header, SALES_COLUMNS);
    if (Object.values(r).every(v => !v)) return;   // skip row kosong

    r.sku = skuFrom(r.product);
    const bad = validateRecord(r, "Sales", names);
    if (r.product && !r.sku) bad.push('no product code found in QUANTITY X PRODUCT (expected like "1x CODE ...")');
    // nombor terlalu panjang dah hilang digit dalam Excel
    if (typeof value.orderId === "number" && !Number.isSafeInteger(value.orderId)) bad.push("ORDER ID must be stored as text");
    r.source = source;
    if (bad.length) errors.push(`Row ${n}: ${bad.join(", ")}`);
    else incoming.push(r);
  });
  return { incoming, errors, notes:[] };
}

const MONTHS = { jan:1, feb:2, mac:3, mar:3, apr:4, mei:5, may:5, jun:6, jul:7, ogo:8, aug:8, sep:9, okt:10, oct:10, nov:11, dis:12, dec:12 };
// Tarikh Founder: DATE boleh jadi tarikh penuh, atau hari (1-31) digabung dengan YEAR dan MONTH
function founderDate(r, value) {
  if (value.day instanceof Date) return r.day;
  if (!r.day) return "";
  const full = parseOrderDate(r.day);
  if (full) return full;
  const month = value.month instanceof Date ? value.month.getUTCMonth() + 1
    : Number(r.month) || MONTHS[r.month.slice(0, 3).toLowerCase()];
  return parseDate(`${r.year}-${month}-${r.day}`);
}

function parseFounder(wb) {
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

  const names = titles(FOUNDER_COLUMNS);
  const byPhone = new Map(), errors = [], badDates = [];
  let merged = 0;
  ws.eachRow((row, n) => {
    if (n <= headerRow) return;
    const { r, value } = readRow(row, header, [...FOUNDER_COLUMNS, ...DATE_PARTS]);
    // row yang cuma ada nombor / tarikh dikira kosong
    if (["name", "phone", "label", "status"].every(k => !r[k])) return;

    const date = founderDate(r, value);
    if (date === null) badDates.push(n);
    r.date = date || "";
    const bad = validateRecord(r, "Founder", names);
    if (bad.length) return errors.push(`Row ${n}: ${bad.join(", ")}`);
    const earlier = byPhone.get(r.phone);
    if (!earlier) return byPhone.set(r.phone, r);
    merged++;
    // baris kemudian menang, tapi cell kosong tak padam; Customer kekal Customer
    const customer = earlier.label === "Customer" || r.label === "Customer";
    Object.entries(r).forEach(([k, v]) => { if (v) earlier[k] = v; });
    if (customer) earlier.label = "Customer";
  });

  const notes = [];
  if (merged) notes.push(`${merged} row(s) had a repeated phone and were combined (later values are used).`);
  if (badDates.length) notes.push(`Date could not be read, left empty, in row(s): ${badDates.slice(0, 30).join(", ")}${badDates.length > 30 ? ", ..." : ""}.`);
  if (found.length > 1) notes.push(`Only sheet "${ws.name}" was read.`);
  return { incoming:[...byPhone.values()], errors, notes, merged };
}

async function uploadFile(file, report, source) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const { fatal, incoming, errors, notes, merged = 0 } = report === "Sales" ? parseSales(wb, source) : parseFounder(wb);

  if (fatal) return message("err", `Upload rejected. ${esc(fatal)}.`);
  const summary = (added, updated, duplicate, rejected) =>
    `${report} Report: ${added} added, ${updated} updated, ${duplicate} duplicate, ${rejected} rejected.`;
  if (errors.length) {
    const more = errors.length > 100 ? `<br>... and ${errors.length - 100} more row(s).` : "";
    return message("err", `<b>Upload rejected, nothing was saved.</b><br>${summary(0, 0, 0, errors.length)}<br>` + errors.slice(0, 100).map(esc).join("<br>") + more);
  }
  if (!incoming.length) return message("err", "The file has no data rows.");

  data = load();
  const result = addRecords(data, incoming, report);
  if (!commit()) { render(); return message("err", SAVE_FAILED); }
  render();
  message("ok", [`✓ ${summary(result.added, result.updated, result.unchanged + merged, 0)}`, ...notes].map(esc).join("<br>"));
}

// ===== Upload senarai App Users (.xlsx / .csv): nombor phone sahaja disimpan =====
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/, 1)[0];
  const delimiter = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === delimiter) { rows.at(-1).push(cell.trim()); cell = ""; }
    else if (ch === "\n") { rows.at(-1).push(cell.trim()); cell = ""; rows.push([]); }
    else if (ch !== "\r") cell += ch;
  }
  rows.at(-1).push(cell.trim());
  return rows;
}

async function readRows(file) {
  if (/\.csv$/i.test(file.name)) return parseCsv(await file.text());
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const rows = [];
  wb.worksheets[0].eachRow(row => {
    const cells = [];
    row.eachCell((c, n) => cells[n - 1] = cellText(c.value));
    rows.push(cells);
  });
  return rows;
}

// Cari header yang ada "phone"; kalau lebih satu, ambil column yang paling banyak nombor sah
function findPhoneColumn(rows) {
  let best = null;
  rows.slice(0, 20).forEach((row, headerRow) => row.forEach((title, col) => {
    if (!/phone/i.test(title || "")) return;
    const values = rows.slice(headerRow + 1).map(r => r[col] || "").filter(Boolean);
    const phones = values.filter(v => !/\*|e\+/i.test(v)).map(cleanPhone).filter(isPhoneLength);
    if (!best || phones.length > best.phones.length) best = { title, phones, total:values.length };
  }));
  return best;
}

async function uploadAppUsers(file) {
  const found = findPhoneColumn(await readRows(file));
  if (!found) return message("err", 'Upload rejected. No column header containing "phone" was found. The old list is kept.');
  if (!found.phones.length) return message("err", `Upload rejected. No valid phone number in column "${esc(found.title)}". The old list is kept.`);
  const phones = [...new Set(found.phones)];
  try { localStorage.setItem(APP_KEY, JSON.stringify({ phones, uploadedAt:new Date().toISOString() })); }
  catch (e) { return message("err", "Could not save: browser storage is full or blocked. The old list is kept."); }
  recheckApp();
  const invalid = found.total - found.phones.length, repeated = found.phones.length - phones.length;
  message("ok", esc(`✓ App Users: ${phones.length} phone number(s) read from column "${found.title}" (${repeated} duplicate, ${invalid} invalid skipped). The old list was replaced.`));
}

// ===== Export report (ikut filter, semua page) =====
async function exportReport() {
  await appPending;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Report");
  ws.columns = [
    ["No", "no", 8], ["Unique ID", "id", 14], ["Report", "report", 12], ["Order ID", "orderId", 22],
    ["Full Name", "name", 28], ["Phone", "phone", 16], ["Email", "email", 28], ["Address", "address", 40],
    ["State", "state", 18], ["Source", "source", 12], ["SKU Purchase", "sku", 18], ["Date", "date", 14],
    ["Status", "status", 16], ["Label", "label", 12],
    ["App Registered", "app", 16], ["Repeat", "repeat", 10]
  ].map(([header, key, width]) => ({ header, key, width }));
  styleHeader(ws);
  filtered().forEach(r => ws.addRow({ ...r, date:showDate(r.date), app:r.app || "-", repeat:showRepeat(r) }));
  await downloadWorkbook(wb, "sales-report.xlsx");
}

// ===== Event =====
const options = (label, list) => `<option value="">${label}: All</option>` + list.map(v => `<option>${v}</option>`).join("");
$("fSource").innerHTML = options("Source", SOURCES);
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
let uploadReport = "", uploadSource = "";
$("btnAdd").onclick = () => location.href = "add.html";
$("btnTemplate").onclick = async () => {
  const report = await chooseReport("Download template for which report?");
  if (report) await needExcel(() => downloadTemplate(report))();
};
$("btnExport").onclick = needExcel(exportReport);
$("btnUpload").onclick = async () => {
  uploadReport = await choose("What do you want to upload?", [["Sales", "Sales Report"], ["Founder", "Founder Report"], ["App", "App Users"]]);
  if (!uploadReport) return;
  uploadSource = "";
  if (uploadReport === "Sales") {
    uploadSource = await choose("Which source is this file from?", SOURCES.map(s => [s, s]));
    if (!uploadSource) return;
  }
  $("fileInput").accept = uploadReport === "App" ? ".xlsx,.csv" : ".xlsx";
  $("fileInput").click();
};
$("fileInput").onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (uploadReport !== "App") await needExcel(() => uploadFile(file, uploadReport, uploadSource))();
    else if (/\.csv$/i.test(file.name)) await uploadAppUsers(file);   // CSV tak perlukan ExcelJS
    else await needExcel(() => uploadAppUsers(file))();
  }
  catch (err) { message("err", "Could not read this file. Make sure it is a valid file."); }
  e.target.value = "";
};
const FILTERS = ["fSearch","fReport","fType","fStatus","fSource","fState","fApp","fRepeat","fFrom","fTo"];
FILTERS.forEach(id => $(id).oninput = () => { page = 1; render(); });
$("btnClear").onclick = () => {
  FILTERS.forEach(id => $(id).value = "");
  page = 1;
  render();
};
const goToPage = n => { page = n; render(); document.querySelector(".table-wrap").scrollIntoView({ block:"nearest" }); };
$("btnPrev").onclick = () => goToPage(page - 1);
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
    data.records = data.records.filter(r => r.no !== Number(btn.dataset.no));
    assignIds(data);
    if (!commit()) message("err", SAVE_FAILED);
    render();
  }
};
// Page lain (add.html) atau tab lain mungkin dah ubah data, jadi baca semula
const refresh = () => { data = load(); render(); };
window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
window.addEventListener("storage", e => { if (e.key === STORE_KEY) refresh(); if (e.key === APP_KEY) recheckApp(); });
$("btnReset").onclick = () => {
  if (!confirm("Delete all data (including the app user list) and restore the sample data?")) return;
  data = sampleData(data.nextNo);   // No lama tak diguna semula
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
  renderStatusOptions();   // pilihan status kena wujud dulu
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
  const action = flash.edited ? "updated" : `${flash.updated ? "updated in" : "added to"} ${rec.report} Report`;
  const hidden = index < 0 ? " It is hidden by the current filters." : "";
  message("ok", `✓ Record No ${rec.no} (${esc(rec.id)}) ${action}.${hidden}`);
}
showAdded();
