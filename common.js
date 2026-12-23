// Data dan rule yang dikongsi oleh index.html dan add.html
// ===== SETTING: ubah ikut keperluan =====
const SOURCES = ["Shopee", "TikTok", "TS001"];
const STATES = ["Johor","Kedah","Kelantan","Melaka","Negeri Sembilan","Pahang","Perak","Perlis","Pulau Pinang",
  "Sabah","Sarawak","Selangor","Terengganu","Kuala Lumpur","Labuan","Putrajaya"];
const ORDER_STATUSES = ["Completed", "Shipped", "To Ship", "Pending", "Cancelled", "Returned"];
const LABELS = ["Prospek", "Customer"];
const APP_KEY = "salesReportAppUsers";   // { phones:[...], uploadedAt } daripada upload App Users
const STORE_KEY = "salesReportMockupV3";
const FLASH_KEY = "salesReportAdded";   // rekod yang baru disimpan di add.html
const VIEW_KEY = "salesReportView";     // filter + page, disimpan bila buka page edit
const SIZE_KEY = "salesReportPageSize";

// Column yang dibaca dari fail Excel. Column lain tak dibaca langsung.
// title = nama header sebenar (susunan bebas), key = nama dalam system.
const SALES_COLUMNS = [
  { key:"orderId", title:"ORDER ID",           width:22 },
  { key:"status",  title:"ORDER STATUS",       width:16 },
  { key:"date",    title:"ORDER DATE",         width:22 },
  { key:"name",    title:"CUSTOMER NAME",      width:28 },
  { key:"phone",   title:"CUSTOMER PHONE",     width:18, required:true },
  { key:"email",   title:"CUSTOMER EMAIL",     width:28 },
  { key:"address", title:"CUSTOMER ADDRESS",   width:40 },
  { key:"state",   title:"CUSTOMER STATE",     width:20 },
  { key:"product", title:"QUANTITY X PRODUCT", width:40 }
];
const FOUNDER_COLUMNS = [
  { key:"day",     title:"DATE",               width:14 },
  { key:"name",    title:"NAME",               width:28 },
  { key:"phone",   title:"PHONE NO",           width:18, required:true },
  { key:"label",   title:"LABEL",              width:12 },
  { key:"status",  title:"STATUS",             width:16 }
];
// Dibaca hanya untuk bina tarikh bila DATE cuma nombor hari (1-31). Tak disimpan.
const DATE_PARTS = [{ key:"year", title:"YEAR" }, { key:"month", title:"MONTH" }];
// Semua field satu rekod (field yang tak berkenaan disimpan sebagai "")
const FIELDS = ["orderId","status","date","name","phone","email","address","state","source","sku","label"];

// ===== Data contoh (rekaan sahaja, jangan letak data customer sebenar) =====
const sale = (orderId, status, date, name, phone, source, sku, state) =>
  ({ orderId, status, date, name, phone, source, sku, state, address:"1, Jalan Contoh", email:"" });
const SAMPLE_SALES = [
  sale("DEMO-0001", "Completed", "2026-10-05", "Pelanggan Contoh A", "0123456789", "Shopee", "OPTC",       "Selangor"),
  sale("DEMO-0002", "Completed", "2026-11-12", "Pelanggan Contoh B", "0112233445", "TikTok", "OHSG",       "Johor"),
  sale("DEMO-0003", "Completed", "2026-11-28", "Pelanggan Contoh A", "0123456789", "TikTok", "OPTC, OHSG", "Selangor"),
  sale("DEMO-0004", "Cancelled", "2026-12-02", "Pelanggan Contoh C", "0198765432", "TS001",  "OPTC",       "Kedah")
];
const SAMPLE_FOUNDER = [
  { name:"Prospek Contoh D",   phone:"0100000001", label:"Prospek",  date:"2026-12-10", status:"Follow up" },
  { name:"Pelanggan Contoh C", phone:"0198765432", label:"Customer", date:"2026-12-12" }
];

const $ = id => document.getElementById(id);

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (saved && Array.isArray(saved.records)) return dropUnused(saved);
  } catch (e) {}
  return sampleData();
}
// Buang field lama yang dah tak disimpan (harga, remark dan sebagainya) dari browser
function dropUnused(store) {
  const keep = new Set([...FIELDS, "no", "report", "id"]);
  let dropped = false;
  store.records.forEach(r => Object.keys(r).forEach(k => {
    if (!keep.has(k)) { delete r[k]; dropped = true; }
  }));
  if (dropped) try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
  return store;
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
}
// Simpan perubahan. Kalau gagal, patah balik ke data yang tersimpan dan pulang false.
function commit() {
  if (save()) return true;
  data = load();
  return false;
}
const SAVE_FAILED = "Could not save: browser storage is full or blocked. Nothing was changed.";

function sampleData(nextNo = 1) {
  const fresh = { records:[], nextNo, nextId:{ OC:1, OP:1 }, ids:{} };
  addRecords(fresh, SAMPLE_SALES, "Sales");
  addRecords(fresh, SAMPLE_FOUNDER, "Founder");
  return fresh;
}

// ===== Cari rekod sedia ada =====
// Founder: ikut phone. Sales: ikut ORDER ID; kalau tiada ORDER ID, ikut phone + SKU + tarikh.
const comboKey = r => [r.phone, r.sku.toLowerCase(), r.date].join("|");
function indexOf(store, report) {
  const byPhone = new Map(), byId = new Map(), byCombo = new Map(), noId = new Map();
  const put = (map, key, rec) => { if (!map.has(key)) map.set(key, rec); };
  const add = rec => {
    if (report === "Founder") return put(byPhone, rec.phone, rec);
    put(byCombo, comboKey(rec), rec);
    if (rec.orderId) put(byId, rec.orderId.toLowerCase(), rec);
    else put(noId, comboKey(rec), rec);
  };
  const find = r => {
    if (report === "Founder") return byPhone.get(r.phone);
    if (!r.orderId) return byCombo.get(comboKey(r));
    // order yang dulu disimpan tanpa ORDER ID (contoh: key in manual)
    const old = noId.get(comboKey(r));
    return byId.get(r.orderId.toLowerCase()) || (r.sku && r.date && old && !old.orderId ? old : undefined);
  };
  store.records.filter(x => x.report === report).forEach(add);
  return { add, find };
}
const findRecord = (store, r, report) => indexOf(store, report).find(r);

// Field yang akan berubah. Cell kosong tak pernah padam data lama.
// Sales: status diupdate, field lain cuma diisi kalau masih kosong.
const changesFor = (old, r, report) => FIELDS.filter(f =>
  r[f] && r[f] !== old[f] && (report === "Founder" || f === "status" || !old[f]));

// Tambah atau update rekod. No = primary key, sentiasa naik dan tak diguna semula.
function addRecords(store, incoming, report) {
  const index = indexOf(store, report);
  let added = 0, updated = 0, unchanged = 0, lastNo = 0;
  for (const input of incoming) {
    const r = Object.fromEntries(FIELDS.map(f => [f, input[f] || ""]));
    let rec = index.find(r);
    if (!rec) {
      rec = { ...r, no: store.nextNo++, report };
      store.records.push(rec);
      added++;
    } else {
      const fields = changesFor(rec, r, report);
      fields.forEach(f => rec[f] = r[f]);
      fields.length ? updated++ : unchanged++;
    }
    index.add(rec);
    lastNo = rec.no;
  }
  assignIds(store);
  return { added, updated, unchanged, lastNo };
}

const isCompleted = r => r.report === "Sales" && r.status.toLowerCase() === "completed";

// Satu phone = satu Unique ID. OC kalau ada order Completed atau LABEL Customer, selain tu OP.
// LABEL kosong tak turunkan phone yang dah jadi OC.
// ID yang dah diberi disimpan, jadi tak akan diberi kepada orang lain.
function assignIds(store) {
  const buyers = new Set(store.records.filter(r => isCompleted(r) || r.label === "Customer"
    || (r.report === "Founder" && !r.label && store.ids[r.phone]?.OC)).map(r => r.phone));
  for (const r of store.records) {
    const type = buyers.has(r.phone) ? "OC" : "OP";
    const own = store.ids[r.phone] || (store.ids[r.phone] = {});
    if (!own[type]) own[type] = type + String(store.nextId[type]++).padStart(5, "0");
    r.id = own[type];
  }
}

const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

// ===== Kemaskan nilai =====
function parseDate(text) {
  let y, m, d, x;
  if ((x = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = x;
  else if ((x = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/))) [, d, m, y] = x;
  else return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const check = new Date(iso);
  return !isNaN(check) && check.toISOString().startsWith(iso) ? iso : null;
}
// "DD/MM/YYYY HH:mm:ss" (masa boleh tiada)
function parseOrderDate(text) {
  const x = text.match(/^(\S+?)(?:[ T]+\d{1,2}:\d{2}(?::\d{2})?)?$/);
  return x ? parseDate(x[1]) : null;
}
// Buang simbol, "+60" jadi "0"
function cleanPhone(text) {
  let p = text.replace(/\D/g, "");
  if (p.startsWith("60")) p = "0" + p.slice(2).replace(/^0+/, "");
  else if (p.startsWith("1")) p = "0" + p;
  return p;
}
const isPhoneLength = phone => phone.length >= 9 && phone.length <= 11;

// ===== Semakan App Registered =====
// SATU-SATUNYA tempat yang tahu dari mana status app datang. Nak tukar ke API app:
// ganti isi function ni dengan panggilan ke server sendiri. Server yang simpan API key /
// password database, jangan sesekali letak dalam code browser.
// Pulang null kalau belum ada senarai, selain tu { registered:Set phone, note:teks untuk kad }.
async function checkAppUsers(phones) {
  let list = null;
  try { list = JSON.parse(localStorage.getItem(APP_KEY)); } catch (e) {}
  if (!list || !Array.isArray(list.phones)) return null;
  const known = new Set(list.phones);
  const when = new Date(list.uploadedAt).toLocaleString("en-GB", { dateStyle:"short", timeStyle:"short" });
  return { registered:new Set(phones.filter(p => known.has(p))), note:`${known.size} number(s) · uploaded ${when}` };
}
const waLink = phone => "https://wa.me/" + (phone.startsWith("0") ? "6" + phone : phone);
// "1x OPTC Ocze+ ...,1x OHSG ..." jadi "OPTC, OHSG"
function skuFrom(product) {
  const codes = [...product.matchAll(/(?:^|,)\s*\d+\s*x\s+([^\s,]+)/gi)].map(m => m[1]);
  return [...new Set(codes)].join(", ");
}
function matchState(text) {
  const name = text.replace(/\s+/g, " ").replace(/^(wp|w\.p\.)\s*/i, "").trim().toLowerCase();
  return STATES.find(s => s.toLowerCase() === name);
}
const matchFrom = (list, text) => list.find(o => o.toLowerCase() === text.toLowerCase());

// Validation sama untuk upload dan add.html. Turut kemaskan nilai dalam r.
// names = nama field untuk mesej (header Excel atau label form).
function validateRecord(r, report, names) {
  const bad = r.phone ? [] : [names.phone + " is empty"];   // phone sahaja wajib
  if (r.phone) {
    const phone = cleanPhone(r.phone);
    if (r.phone.includes("*")) bad.push(`${names.phone} is masked (contains *)`);
    else if (!isPhoneLength(phone)) bad.push(`${names.phone} is not valid`);
    r.phone = phone;
  }
  if (r.status) r.status = matchFrom(ORDER_STATUSES, r.status) || r.status;
  if (r.state) {
    const state = matchState(r.state);
    if (state) r.state = state; else bad.push(`unknown ${names.state} "${r.state}"`);
  }
  if (r.label) {
    const label = matchFrom(LABELS, r.label.replace(/^prospect$/i, "Prospek"));
    if (label) r.label = label; else bad.push(`${names.label} must be Prospek or Customer, not "${r.label}"`);
  }
  if (r.date) {
    const date = parseOrderDate(r.date);
    if (!date) bad.push(`${names.date} must be DD/MM/YYYY HH:mm:ss`);
    r.date = date || "";
  }
  return bad;
}

// Dimuat paling akhir, lepas semua rule di atas wujud
// data = { records, nextNo, nextId:{OC,OP}, ids:{ phone:{OC,OP} } }
let data = load();
