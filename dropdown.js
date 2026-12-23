// Custom dropdown untuk semua <select>. Dimuat paling akhir.
// <select> asal kekal (disorokkan) sebagai sumber value, jadi filter dan form tak perlu diubah.
(() => {
  let count = 0;

  function enhance(select) {
    const id = "dd" + (++count);
    const label = select.closest("label");
    const labelText = label ? label.firstChild.textContent.trim() : "";

    const box = document.createElement("div");
    box.className = "dd";
    box.innerHTML = `
      <button type="button" class="dd-button" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}">
        <span class="dd-value"></span>
      </button>
      <ul class="dd-list" id="${id}" role="listbox" hidden></ul>`;
    const button = box.querySelector("button");
    const value = box.querySelector(".dd-value");
    const list = box.querySelector("ul");
    select.classList.add("dd-native");
    select.after(box);

    let active = 0;               // option yang di-highlight keyboard / mouse
    let typed = "", typedTimer;   // taip huruf untuk lompat ke option
    const isOpen = () => !list.hidden;

    // Lukis semula ikut <select>
    function sync() {
      const current = select.options[select.selectedIndex];
      value.textContent = current ? current.text : "";
      if (labelText) button.setAttribute("aria-label", `${labelText}: ${value.textContent}`);
      list.replaceChildren(...[...select.options].map((o, i) => {
        const li = document.createElement("li");
        li.id = `${id}-${i}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", i === select.selectedIndex);
        li.textContent = o.text;
        return li;
      }));
      if (isOpen()) highlight(active);
    }

    function highlight(i) {
      active = Math.max(0, Math.min(i, list.children.length - 1));
      [...list.children].forEach((li, n) => li.classList.toggle("active", n === active));
      const li = list.children[active];
      if (!li) return;
      button.setAttribute("aria-activedescendant", li.id);
      li.scrollIntoView({ block:"nearest" });
    }

    // position:fixed supaya senarai tak dipotong oleh .card (overflow:hidden)
    function place() {
      const r = button.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - 12, above = r.top - 68;
      const wanted = Math.min(list.scrollHeight + 2, 280);
      const up = below < wanted && above > below;
      const height = Math.min(wanted, Math.max(up ? above : below, 120));
      list.style.maxHeight = height + "px";
      list.style.minWidth = r.width + "px";
      list.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - list.offsetWidth - 8)) + "px";
      list.style.top = (up ? r.top - height - 4 : r.bottom + 4) + "px";
    }

    function open() {
      list.hidden = false;
      button.setAttribute("aria-expanded", "true");
      place();
      highlight(select.selectedIndex);
    }
    function close() {
      list.hidden = true;
      button.setAttribute("aria-expanded", "false");
      button.removeAttribute("aria-activedescendant");
    }

    function choose(i) {
      close();
      if (i === select.selectedIndex) return;
      select.selectedIndex = i;
      sync();
      select.dispatchEvent(new Event("input", { bubbles:true }));
      select.dispatchEvent(new Event("change", { bubbles:true }));
    }

    function typeahead(char) {
      clearTimeout(typedTimer);
      typedTimer = setTimeout(() => typed = "", 600);
      typed += char.toLowerCase();
      const options = [...select.options];
      // huruf sama ditekan berulang: pusing antara option bermula huruf tu
      const same = [...typed].every(c => c === typed[0]);
      const term = same ? typed[0] : typed;
      const start = same ? active + 1 : active;
      for (let n = 0; n < options.length; n++) {
        const i = (start + n) % options.length;
        if (options[i].text.toLowerCase().startsWith(term)) return highlight(i);
      }
    }

    button.addEventListener("click", () => {
      button.focus();   // Safari tak focus button bila diklik
      isOpen() ? close() : open();
    });

    button.addEventListener("keydown", e => {
      const key = e.key;
      const letter = key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (key !== " " || typed);
      if (!isOpen()) {
        if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(key) && !typed) { e.preventDefault(); open(); }
        else if (letter) { e.preventDefault(); open(); typeahead(key); }
        return;
      }
      if (key === "Tab") return close();
      if (key === "Escape") { e.stopPropagation(); close(); }
      else if (key === "ArrowDown") highlight(active + 1);
      else if (key === "ArrowUp") highlight(active - 1);
      else if (key === "Home") highlight(0);
      else if (key === "End") highlight(list.children.length - 1);
      else if (letter) typeahead(key);
      else if (key === "Enter" || key === " ") choose(active);
      else return;
      e.preventDefault();
    });

    // focus kekal di button semasa klik dalam senarai
    list.addEventListener("mousedown", e => e.preventDefault());
    list.addEventListener("mousemove", e => {
      const li = e.target.closest("li");
      if (li) highlight([...list.children].indexOf(li));
    });
    list.addEventListener("click", e => {
      e.preventDefault();   // elak <label> hantar klik kedua
      const li = e.target.closest("li");
      if (li) choose([...list.children].indexOf(li));
    });

    button.addEventListener("blur", close);
    document.addEventListener("pointerdown", e => { if (!box.contains(e.target)) close(); });
    window.addEventListener("resize", () => { if (isOpen()) place(); });
    window.addEventListener("scroll", e => { if (isOpen() && e.target !== list) place(); }, true);
    if (label) label.addEventListener("click", e => { if (e.target === label) button.focus(); });

    // ===== Ikut perubahan yang dibuat oleh code =====
    // select.value = ... / selectedIndex = ... (butang Clear, menu sidebar)
    ["value", "selectedIndex"].forEach(prop => {
      const native = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
      Object.defineProperty(select, prop, {
        configurable: true,
        get() { return native.get.call(this); },
        set(v) { native.set.call(this, v); sync(); }
      });
    });
    select.addEventListener("input", sync);
    select.addEventListener("change", sync);
    if (select.form) select.form.addEventListener("reset", () => setTimeout(sync));
    new MutationObserver(sync).observe(select, { childList:true, subtree:true });
    window.addEventListener("pageshow", sync);   // butang Back browser pulihkan value

    sync();
  }

  document.querySelectorAll("select").forEach(enhance);
})();
