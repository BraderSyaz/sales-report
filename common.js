// Data dan rule yang dikongsi oleh index.html dan add.html
// ===== SETTING: ubah ikut keperluan =====
const SOURCES = ["Shopee", "TikTok", "Facebook"];
const STATES = ["Johor","Kedah","Kelantan","Melaka","Negeri Sembilan","Pahang","Perak","Perlis","Pulau Pinang",
  "Sabah","Sarawak","Selangor","Terengganu","Kuala Lumpur","Labuan","Putrajaya"];
const ORDER_STATUSES = ["Completed", "Shipped", "To Ship", "Pending", "Cancelled", "Returned"];
const LABELS = ["Prospek", "Customer"];
const SKIP_LABELS = ["No.Include", "Block"];   // baris team sale dengan LABEL ni tak dimasukkan
// Nama report ikut jenis data. Semua rule rujuk constant ni, bukan nama report terus.
const TEAM_REPORT = "Sales";      // database team sale: satu rekod satu phone
const ORDER_REPORT = "Founder";   // export order: satu rekod satu order
const APP_KEY = "salesReportAppUsers";   // { phones:[...], uploadedAt } daripada upload App Users
const STORE_KEY = "salesReportMockupV3";
const FLASH_KEY = "salesReportAdded";   // rekod yang baru disimpan di add.html
const VIEW_KEY = "salesReportView";     // filter + page, disimpan bila buka page edit
const SIZE_KEY = "salesReportPageSize";

// Column yang dibaca dari fail Excel. Column lain tak dibaca langsung.
// title = nama header sebenar (susunan bebas), key = nama dalam system.
const ORDER_COLUMNS = [
  { key:"orderId", title:"ORDER ID",           width:22 },
  { key:"status",  title:"ORDER STATUS",       width:16 },
  { key:"date",    title:"ORDER DATE",         width:22 },
  { key:"name",    title:"CUSTOMER NAME",      width:28 },
  { key:"phone",   title:"CUSTOMER PHONE",     width:18, required:true },
  { key:"email",   title:"CUSTOMER EMAIL",     width:28 },
  { key:"address", title:"CUSTOMER ADDRESS",   width:40 },
  { key:"state",   title:"CUSTOMER STATE",     width:20 },
  { key:"product", title:"QUANTITY X PRODUCT", width:40 },
  { key:"source",  title:"SOURCE",             width:14 }
];
const TEAM_COLUMNS = [
  { key:"day",     title:"DATE",               width:14 },
  { key:"name",    title:"NAME",               width:28 },
  { key:"phone",   title:"PHONE NO",           width:18, required:true },
  { key:"label",   title:"LABEL",              width:12 },
  { key:"status",  title:"STATUS",             width:16 },
  { key:"source",  title:"SOURCE",             width:14 }
];
// Dibaca hanya untuk bina tarikh bila DATE cuma nombor hari (1-31). Tak disimpan.
const DATE_PARTS = [{ key:"year", title:"YEAR" }, { key:"month", title:"MONTH" }];
// Semua field satu rekod (field yang tak berkenaan disimpan sebagai "")
const FIELDS = ["orderId","status","date","name","phone","email","address","state","source","sku","label"];

const $ = id => document.getElementById(id);

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (saved && Array.isArray(saved.records)) return dropUnused(swapReports(saved));
  } catch (e) {}
  return emptyData();
}
// Data lama guna nama report terbalik: tukar label sekali sahaja (ditanda "swapped"), data kekal
function swapReports(store) {
  if (store.swapped) return store;
  const other = { Sales:"Founder", Founder:"Sales" };
  store.records.forEach(r => r.report = other[r.report] || r.report);
  store.swapped = true;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
  return store;
}
// Buang field lama yang dah tak disimpan (harga, remark dan sebagainya) dari browser
function dropUnused(store) {
  const keep = new Set([...FIELDS, "no", "report", "id", "dupOf"]);
  let dropped = false;
  // rekod lama: source "TS001" sekarang dipanggil "Facebook"
  store.records.forEach(r => { if (r.source === "TS001") { r.source = "Facebook"; dropped = true; } });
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

function emptyData(nextNo = 1) {
  return { records:[], nextNo, nextId:{ OC:1, OP:1 }, ids:{}, swapped:true };
}

// ===== Cari rekod sedia ada =====
// Team sale: ikut phone. Order: ikut ORDER ID; kalau tiada ORDER ID, ikut phone + SKU + tarikh.
const comboKey = r => [r.phone, r.sku.toLowerCase(), r.date].join("|");
function indexOf(store, report) {
  const byPhone = new Map(), byId = new Map(), byCombo = new Map(), noId = new Map();
  const put = (map, key, rec) => { if (!map.has(key)) map.set(key, rec); };
  const add = rec => {
    if (report === TEAM_REPORT) return put(byPhone, rec.phone, rec);
    put(byCombo, comboKey(rec), rec);
    if (rec.orderId) put(byId, rec.orderId.toLowerCase(), rec);
    else put(noId, comboKey(rec), rec);
  };
  const find = r => {
    if (report === TEAM_REPORT) return byPhone.get(r.phone);
    if (!r.orderId) return byCombo.get(comboKey(r));
    // order yang dulu disimpan tanpa ORDER ID (contoh: key in manual)
    const old = noId.get(comboKey(r));
    return byId.get(r.orderId.toLowerCase()) || (r.sku && r.date && old && !old.orderId ? old : undefined);
  };
  store.records.filter(x => x.report === report && !x.dupOf).forEach(add);   // rekod asal sahaja
  return { add, find };
}
const findRecord = (store, r, report) => indexOf(store, report).find(r);

// Data baru dalam r berbanding rekod asal. Cell kosong tak pernah padam data lama,
// dan Customer tak turun jadi Prospek.
const changesFor = (old, r) => FIELDS.filter(f =>
  r[f] && r[f] !== old[f] && !(f === "label" && old.label === "Customer"));

// Tambah atau update rekod. No = primary key, sentiasa naik dan tak diguna semula.
//  - belum ada                      -> rekod baru
//  - dah ada, ada data baru         -> update rekod asal
//  - dah ada, data sama             -> masuk juga, ditanda duplicate (dupOf = No rekod asal)
function addRecords(store, incoming, report) {
  const index = indexOf(store, report);
  const groups = new Map();   // rekod asal -> { before, isNew }

  // 1. kumpul setiap baris pada rekod asalnya, dan gabungkan data baru
  const rows = incoming.map(input => {
    const r = Object.fromEntries(FIELDS.map(f => [f, input[f] || ""]));
    let rec = index.find(r);
    const isNew = !rec;
    if (isNew) rec = { ...r, report };
    let group = groups.get(rec);
    if (!group) groups.set(rec, group = { before:{ ...rec }, isNew, seen:new Set() });
    changesFor(rec, r).forEach(f => rec[f] = r[f]);
    index.add(rec);
    return { r, rec, group };
  });

  // 2. ikut susunan baris: baru / update / duplicate
  let added = 0, updated = 0, duplicate = 0, lastNo = 0, lastDup = false;
  for (const { r, rec, group } of rows) {
    const key = JSON.stringify(r);
    lastDup = false;
    if (!rec.no) {
      rec.no = store.nextNo++;
      store.records.push(rec);
      added++; lastNo = rec.no;
    } else if ((group.isNew || FIELDS.some(f => rec[f] !== group.before[f]))
        && changesFor(group.before, r).length && !group.seen.has(key)) {
      updated++; lastNo = rec.no;
    } else {
      // salinan rekod asal
      const copy = { ...rec, no:store.nextNo++, dupOf:rec.no };
      store.records.push(copy);
      duplicate++; lastNo = copy.no; lastDup = true;
    }
    group.seen.add(key);
  }
  assignIds(store);
  return { added, updated, duplicate, lastNo, lastDup };
}

// Delete ikut No. Kalau rekod asal didelete, duplicate yang paling awal jadi rekod asal.
function removeRecord(store, no) {
  store.records = store.records.filter(r => r.no !== no);
  const [first, ...rest] = store.records.filter(r => r.dupOf === no);
  if (first) {
    delete first.dupOf;
    rest.forEach(r => r.dupOf = first.no);
  }
  assignIds(store);
}

const isCompleted = r => r.report === ORDER_REPORT && r.status.toLowerCase() === "completed";

// Repeat = bilangan order Completed bagi setiap Unique ID (duplicate tak dikira)
function repeatCounts(records) {
  const times = {};
  records.forEach(r => { if (!r.dupOf && isCompleted(r)) times[r.id] = (times[r.id] || 0) + 1; });
  return times;
}
const showRepeat = r => r.repeat ? r.repeat + "x" : "-";

// Satu phone = satu Unique ID. OC kalau ada order Completed atau LABEL Customer, selain tu OP.
// Rekod team sale (LABEL apa pun) tak turunkan phone yang dah jadi OC.
// ID yang dah diberi disimpan, jadi tak akan diberi kepada orang lain.
function assignIds(store) {
  // duplicate sentiasa salinan rekod asal
  const byNo = new Map(store.records.map(r => [r.no, r]));
  for (const r of store.records) {
    if (!r.dupOf) continue;
    const original = byNo.get(r.dupOf);
    if (original) FIELDS.forEach(f => r[f] = original[f]); else delete r.dupOf;
  }
  const buyers = new Set(store.records.filter(r => !r.dupOf && (isCompleted(r) || r.label === "Customer"
    || (r.report === TEAM_REPORT && store.ids[r.phone]?.OC))).map(r => r.phone));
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

// Rule sama untuk upload dan add.html: hanya phone yang penting. Turut kemaskan nilai dalam r.
// error = "empty" / "invalid" kalau phone tak boleh dipakai (rekod tak disimpan).
// blanked = field lain yang formatnya salah, jadi dikosongkan.
function validateRecord(r) {
  const blanked = [];
  const blank = key => { r[key] = ""; blanked.push(key); };

  let error = "";
  if (!r.phone) error = "empty";
  else {
    const phone = cleanPhone(r.phone);
    if (r.phone.includes("*") || !isPhoneLength(phone)) error = "invalid";
    r.phone = phone;
  }
  if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) blank("email");
  if (r.status) r.status = matchFrom(ORDER_STATUSES, r.status) || r.status;
  if (r.source) r.source = matchFrom(SOURCES, r.source) || r.source;
  if (r.state) {
    const state = matchState(r.state);
    if (state) r.state = state; else blank("state");
  }
  // label selain Prospek / Customer dianggap kosong
  if (r.label) r.label = matchFrom(LABELS, r.label.replace(/^prospect$/i, "Prospek")) || "";
  if (r.date) {
    const date = parseOrderDate(r.date);
    if (date) r.date = date; else blank("date");
  }
  return { error, blanked };
}

// data = { records, nextNo, nextId:{OC,OP}, ids:{ phone:{OC,OP} } }
let data = load();
