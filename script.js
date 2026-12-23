// ===== SETTING: ubah ikut keperluan =====
const SOURCES = ["Shopee", "TikTok", "TS001"];
const STATES = ["Johor","Kedah","Kelantan","Melaka","Negeri Sembilan","Pahang","Perak","Perlis","Pulau Pinang",
  "Sabah","Sarawak","Selangor","Terengganu","Kuala Lumpur","Labuan","Putrajaya"];
const COLUMNS = [
  { key:"name",    title:"Full Name",     width:28, required:true },
  { key:"phone",   title:"Phone",         width:16, required:true },
  { key:"email",   title:"Email",         width:28, required:false },
  { key:"address", title:"Address",       width:40, required:true },
  { key:"state",   title:"State",         width:18, required:true, list:STATES },
  { key:"source",  title:"Source",        width:12, required:true, list:SOURCES },
  { key:"sku",     title:"SKU Purchase",  width:16, required:true },
  { key:"date",    title:"Date Purchase", width:16, required:true }
];
// MOCKUP: senarai phone pengguna app. Sistem sebenar kena check dengan database / API app.
const APP_USERS = ["0123456789", "0198765432"];
const TEMPLATE_ROWS = 500;
const STORE_KEY = "salesReportMockup";

const SAMPLE = [
  { name:"Nur Aisyah Binti Ahmad", phone:"0123456789", email:"aisyah@example.com", address:"12, Jalan Mawar 3, Taman Mawar", state:"Selangor", source:"Shopee", sku:"SKU-A001", date:"2026-10-05" },
  { name:"Muhammad Hafiz",         phone:"0112233445", email:"hafiz@example.com",  address:"88, Lorong Damai 1",             state:"Johor",    source:"TikTok", sku:"SKU-B010", date:"2026-11-12" },
  { name:"Nur Aisyah Binti Ahmad", phone:"0123456789", email:"aisyah@example.com", address:"12, Jalan Mawar 3, Taman Mawar", state:"Selangor", source:"TikTok", sku:"SKU-A002", date:"2026-11-28" },
  { name:"Siti Khadijah",          phone:"0198765432", email:"",                   address:"5, Kampung Baru",                state:"Kedah",    source:"TS001",  sku:"SKU-A001", date:"2026-12-02" }
];

const $ = id => document.getElementById(id);
let records = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (Array.isArray(saved)) return saved;
  } catch (e) {}
  return addRecords([], SAMPLE).list;
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(records)); } catch (e) {}
}

// Tambah rekod baru; customer yang sama (phone sama) dapat Unique ID yang sama
function addRecords(list, incoming) {
  const out = list.slice();
  const keyOf = r => [r.phone, r.source, r.sku.toLowerCase(), r.date].join("|");
  const seen = new Set(out.map(keyOf));
  const ids = new Map(out.map(r => [r.phone, r.id]));
  let next = out.reduce((max, r) => Math.max(max, Number(r.id.split("-")[1])), 0) + 1;
  let added = 0, skipped = 0;
  for (const r of incoming) {
    if (seen.has(keyOf(r))) { skipped++; continue; }
    seen.add(keyOf(r));
    if (!ids.has(r.phone)) ids.set(r.phone, "CUS-" + String(next++).padStart(5, "0"));
    out.push({ ...r, id: ids.get(r.phone) });
    added++;
  }
  return { list: out, added, skipped };
}

// ===== Auto detect: App Registered & Repeat =====
function withSystemFields() {
  const times = {};
  records.forEach(r => times[r.id] = (times[r.id] || 0) + 1);
  return records.map(r => ({ ...r, app: APP_USERS.includes(r.phone) ? "Yes" : "No", repeat: times[r.id] }));
}

function filtered() {
  const q = $("fSearch").value.trim().toLowerCase();
  const source = $("fSource").value, state = $("fState").value, app = $("fApp").value;
  const repeat = $("fRepeat").value, from = $("fFrom").value, to = $("fTo").value;
  return withSystemFields().filter(r =>
    (!q || [r.id, r.name, r.phone, r.email, r.sku].join(" ").toLowerCase().includes(q)) &&
    (!source || r.source === source) &&
    (!state || r.state === state) &&
    (!app || r.app === app) &&
    (!repeat || (repeat === "repeat" ? r.repeat > 1 : r.repeat === 1)) &&
    (!from || r.date >= from) &&
    (!to || r.date <= to)
  ).sort((a, b) => b.date.localeCompare(a.date));
}

const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const showDate = iso => iso.split("-").reverse().join("/");

function render() {
  const rows = filtered();
  $("tbody").innerHTML = rows.length ? rows.map(r => `
    <tr>
      <td><b>${esc(r.id)}</b></td>
      <td>${esc(r.name)}</td>
      <td>${esc(r.phone)}</td>
      <td>${esc(r.email) || "-"}</td>
      <td class="address">${esc(r.address)}</td>
      <td>${esc(r.state)}</td>
      <td>${esc(r.source)}</td>
      <td>${esc(r.sku)}</td>
      <td>${showDate(r.date)}</td>
      <td><span class="badge ${r.app === "Yes" ? "yes" : "no"}">${r.app === "Yes" ? "✓ Yes" : "No"}</span></td>
      <td><span class="badge ${r.repeat > 1 ? "rep" : "no"}">${r.repeat}x</span></td>
      <td><button class="del" title="Delete" data-i="${records.findIndex(x => x.id === r.id && x.sku === r.sku && x.date === r.date && x.source === r.source)}">✕</button></td>
    </tr>`).join("") : `<tr><td colspan="12" class="empty">No records found</td></tr>`;

  // Kad ringkasan ikut filter yang dipilih
  const unique = [...new Map(rows.map(r => [r.id, r])).values()];
  $("sOrders").textContent = rows.length;
  $("sCustomers").textContent = unique.length;
  $("sRepeat").textContent = unique.filter(r => r.repeat > 1).length;
  $("sApp").textContent = unique.filter(r => r.app === "Yes").length;
  $("count").textContent = `Showing ${rows.length} of ${records.length} records`;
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

function styleHeader(ws) {
  ws.getRow(1).eachCell(c => {
    c.font = { bold:true, color:{ argb:"FFFFFFFF" } };
    c.fill = { type:"pattern", pattern:"solid", fgColor:{ argb:"FFA81C60" } };
  });
  ws.views = [{ state:"frozen", ySplit:1 }];
}

// ===== Download template kosong =====
async function downloadTemplate() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sales");
  ws.columns = COLUMNS.map(c => ({ header:c.title, key:c.key, width:c.width }));
  styleHeader(ws);
  ws.getColumn("phone").numFmt = "@";          // kekalkan 0 depan nombor phone
  ws.getColumn("date").numFmt = "dd/mm/yyyy";

  const last = TEMPLATE_ROWS + 1;
  COLUMNS.forEach((col, i) => {
    const letter = ws.getColumn(i + 1).letter;
    if (col.list) {
      for (let row = 2; row <= last; row++) {
        ws.getCell(letter + row).dataValidation = {
          type:"list", allowBlank:true, formulae:[`"${col.list.join(",")}"`],
          showErrorMessage:true, error:"Please pick from the dropdown"
        };
      }
    }
    if (col.required) {
      // cell kosong jadi merah bila row tu dah mula diisi
      ws.addConditionalFormatting({
        ref:`${letter}2:${letter}${last}`,
        rules:[{ type:"expression", priority:1, formulae:[`AND(COUNTA($A2:$H2)>0,${letter}2="")`],
          style:{ fill:{ type:"pattern", pattern:"solid", bgColor:{ argb:"FFF8B4B4" } } } }]
      });
    }
  });
  await downloadWorkbook(wb, "sales-template.xlsx");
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

function parseDate(text) {
  let y, m, d, x;
  if ((x = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = x;
  else if ((x = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/))) [, d, m, y] = x;
  else return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const check = new Date(iso);
  return !isNaN(check) && check.toISOString().startsWith(iso) ? iso : null;
}

function cleanPhone(text) {
  let p = text.replace(/[^\d]/g, "");
  if (p.startsWith("60")) p = p.slice(1);
  if (p.startsWith("1")) p = "0" + p;
  return p;
}

async function uploadFile(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  const header = {};
  ws.getRow(1).eachCell((c, n) => header[cellText(c.value).toLowerCase()] = n);

  const missing = COLUMNS.filter(c => !header[c.title.toLowerCase()]).map(c => c.title);
  if (missing.length) return message("err", `Upload rejected. Missing column(s): ${esc(missing.join(", "))}. Please use the template.`);

  const incoming = [], errors = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const r = {};
    COLUMNS.forEach(c => r[c.key] = cellText(row.getCell(header[c.title.toLowerCase()]).value));
    if (Object.values(r).every(v => !v)) return;   // skip row kosong

    const bad = COLUMNS.filter(c => c.required && !r[c.key]).map(c => c.title + " is empty");
    COLUMNS.filter(c => c.list && r[c.key]).forEach(c => {
      const match = c.list.find(o => o.toLowerCase() === r[c.key].toLowerCase());
      if (match) r[c.key] = match; else bad.push(`unknown ${c.title} "${r[c.key]}"`);
    });
    if (r.phone) {
      const phone = cleanPhone(r.phone);
      if (phone.length < 9 || phone.length > 11) bad.push("Phone is not valid");
      r.phone = phone;
    }
    if (r.date) {
      const date = parseDate(r.date);
      if (!date) bad.push("Date Purchase must be DD/MM/YYYY");
      r.date = date;
    }
    if (bad.length) errors.push(`Row ${n}: ${bad.join(", ")}`);
    else incoming.push(r);
  });

  if (errors.length) return message("err", "<b>Upload rejected, nothing was saved.</b><br>" + errors.map(esc).join("<br>"));
  if (!incoming.length) return message("err", "The file has no data rows.");

  const result = addRecords(records, incoming);
  records = result.list;
  save();
  render();
  message("ok", `✓ ${result.added} new purchase(s) added` + (result.skipped ? `, ${result.skipped} duplicate(s) skipped.` : "."));
}

// ===== Export report (ikut filter) =====
async function exportReport() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Report");
  ws.columns = [
    { header:"Unique ID", key:"id", width:14 },
    ...COLUMNS.map(c => ({ header:c.title, key:c.key, width:c.width })),
    { header:"App Registered", key:"app", width:16 },
    { header:"Repeat", key:"repeat", width:10 }
  ];
  styleHeader(ws);
  filtered().forEach(r => ws.addRow({ ...r, date:showDate(r.date), repeat:r.repeat + "x" }));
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
$("btnTemplate").onclick = needExcel(downloadTemplate);
$("btnExport").onclick = needExcel(exportReport);
$("btnUpload").onclick = () => $("fileInput").click();
$("fileInput").onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try { await needExcel(() => uploadFile(file))(); }
  catch (err) { message("err", "Could not read this file. Make sure it is a valid .xlsx file."); }
  e.target.value = "";
};
["fSearch","fSource","fState","fApp","fRepeat","fFrom","fTo"].forEach(id => $(id).oninput = render);
$("btnClear").onclick = () => {
  ["fSearch","fSource","fState","fApp","fRepeat","fFrom","fTo"].forEach(id => $(id).value = "");
  render();
};
$("tbody").onclick = e => {
  const btn = e.target.closest(".del");
  if (btn && confirm("Delete this record?")) {
    records.splice(Number(btn.dataset.i), 1);
    save();
    render();
  }
};
$("btnReset").onclick = () => {
  if (!confirm("Delete all data and restore the sample data?")) return;
  records = addRecords([], SAMPLE).list;
  save();
  $("msg").className = "msg";
  render();
};
render();
