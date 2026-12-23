// Nav bar + sidebar untuk semua page. Di index.html, menu guna filter yang dah ada;
// di page lain, menu bawa balik ke index.html?report=... atau ?type=...
(() => {
  const body = document.body;
  body.insertAdjacentHTML("afterbegin", `
<header class="navbar">
  <div class="nav-left">
    <button id="btnMenu" class="menu-btn" aria-label="Toggle sidebar" aria-controls="sidebar">☰</button>
    <strong>Sales System</strong>
  </div>
  <div class="nav-user"><span>Admin</span><span class="avatar" aria-hidden="true">A</span></div>
</header>

<nav id="sidebar" class="sidebar">
  <h3>Menu</h3>
  <button>Dashboard</button>
  <h3>Report</h3>
  <button data-report="Sales">Sales Report</button>
  <button data-report="Founder">Founder Report</button>
  <h3>Contacts</h3>
  <button data-type="OC">Customers (OC)</button>
  <button data-type="OP">Prospects (OP)</button>
</nav>
<div id="backdrop" class="backdrop"></div>
`);
  const menuBtn = document.getElementById("btnMenu");
  const sidebar = document.getElementById("sidebar");
  const items = [...sidebar.querySelectorAll("button")];
  const fReport = document.getElementById("fReport");
  const fType = document.getElementById("fType");
  const btnClear = document.getElementById("btnClear");
  const small = window.matchMedia("(max-width:899.98px)");

  const isOpen = () => small.matches ? body.classList.contains("sidebar-open") : !body.classList.contains("sidebar-closed");
  const syncButton = () => menuBtn.setAttribute("aria-expanded", isOpen());
  const closeOnSmall = () => { body.classList.remove("sidebar-open"); syncButton(); };

  // Highlight ikut filter Report / Type, jadi tetap betul kalau tukar dropdown atau tekan Clear
  function highlight() {
    items.forEach(b => {
      const active = (b.dataset.report || "") === fReport.value && (b.dataset.type || "") === fType.value;
      b.classList.toggle("active", active);
      if (active) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }

  function applyFilter(report, type) {
    btnClear.click();   // reset semua filter dulu
    const select = report ? fReport : type ? fType : null;
    if (select) {
      select.value = report || type;
      select.dispatchEvent(new Event("input"));
    }
    highlight();
  }

  items.forEach(b => b.onclick = () => {
    const { report, type } = b.dataset;
    if (!fReport) {
      const query = report ? "?report=" + report : type ? "?type=" + type : "";
      sessionStorage.removeItem("salesReportView");   // pilih menu = mula semula, bukan pulihkan filter lama
      location.href = "index.html" + query;
      return;
    }
    applyFilter(report, type);
    closeOnSmall();
    window.scrollTo(0, 0);
  });

  menuBtn.onclick = () => {
    body.classList.toggle(small.matches ? "sidebar-open" : "sidebar-closed");
    syncButton();
  };
  document.getElementById("backdrop").onclick = closeOnSmall;
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeOnSmall(); });
  small.addEventListener("change", closeOnSmall);

  if (fReport) {
    [fReport, fType].forEach(s => s.addEventListener("input", highlight));
    btnClear.addEventListener("click", highlight);
    // datang dari menu di page lain
    const query = new URLSearchParams(location.search);
    if (query.has("report") || query.has("type")) {
      applyFilter(query.get("report"), query.get("type"));
      history.replaceState(null, "", location.pathname);
    } else highlight();
  }
  syncButton();
})();
