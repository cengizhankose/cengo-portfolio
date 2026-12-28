/* cengo-design-system 1.5.0 · seçim kutusu · elle değiştirme, kaynağı güncelle */
// Seçim kutusu. Değer yerel <select>'te kalır (form, zorunlu alan, change olayı); görünen düğme ve açılan liste bizimdir.
// JS yoksa yerel kutu çalışır. Değeri koddan değiştiren, select'e "c-sync" olayı gönderir.
const SELECTS = "select.c-input:not([multiple], [size], [data-c-native])";
let selectCount = 0;

export function enhanceSelect(select) {
  const doc = select.ownerDocument;
  const view = doc.defaultView;
  const id = `${select.id || "c-select"}-${++selectCount}`;
  const stop = new AbortController();
  const on = (target, type, run, options) => target.addEventListener(type, run, { signal: stop.signal, ...options });
  const make = (tag, className, attrs = {}) => {
    const el = doc.createElement(tag);
    el.className = className;
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    return el;
  };
  const icon = (d) => {
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "c-i");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    svg.append(doc.createElementNS("http://www.w3.org/2000/svg", "path"));
    svg.firstChild.setAttribute("d", d);
    return svg;
  };

  const focused = doc.activeElement === select;
  let box = select.parentElement;
  if (!box.classList.contains("c-select")) {
    box = make("div", "c-select");
    select.replaceWith(box);
    box.append(select);
  }
  const button = make("button", `${select.className} c-select__btn`, { type: "button", role: "combobox", "aria-haspopup": "listbox", "aria-expanded": "false", "aria-controls": `${id}-list` });
  const text = make("span", "c-select__text");
  button.append(text, icon("m4 6 4 4 4-4"));
  const list = make("div", "c-select__list", { id: `${id}-list`, role: "listbox" });
  if (list.showPopover) list.setAttribute("popover", "manual");
  list.hidden = true;

  const label = select.labels?.[0];
  if (label) label.id ||= `${id}-label`;
  for (const el of [button, list]) {
    if (label) el.setAttribute("aria-labelledby", label.id);
    else if (select.hasAttribute("aria-label")) el.setAttribute("aria-label", select.getAttribute("aria-label"));
  }

  let items = [];
  let active = -1;
  let typed = "";
  let typedAt = 0;
  let reporting = false;
  const isOpen = () => !list.hidden;
  const lower = (value) => value.trim().toLocaleLowerCase(doc.documentElement.lang || undefined);

  function sync() {
    const chosen = select.selectedOptions[0];
    text.textContent = chosen?.label ?? "";
    button.toggleAttribute("data-empty", !chosen?.value);
    button.disabled = select.matches(":disabled");
    for (const name of ["aria-invalid", "aria-describedby"]) {
      if (select.hasAttribute(name)) button.setAttribute(name, select.getAttribute(name));
      else button.removeAttribute(name);
    }
    if (select.required) button.setAttribute("aria-required", "true");
    else button.removeAttribute("aria-required");
    for (const { el, option } of items) el.setAttribute("aria-selected", String(option === chosen));
  }

  function build() {
    items = [];
    const add = (option, parent) => {
      // Zorunlu alandaki boş ilk seçenek yer tutucudur, listede seçenek değildir.
      if (option.hidden || (select.required && option.index === 0 && !option.value)) return;
      const el = make("div", "c-select__option", { role: "option", id: `${id}-${option.index}` });
      const name = doc.createElement("span");
      name.textContent = option.label;
      el.append(name, icon("m3 8.5 3.5 3.5L13 4.5"));
      if (option.matches(":disabled")) el.setAttribute("aria-disabled", "true");
      items.push({ el, option });
      parent.append(el);
    };
    list.replaceChildren();
    for (const child of select.children) {
      if (child.localName === "option") add(child, list);
      else if (child.localName === "optgroup") {
        const group = make("div", "c-select__group", { role: "group", "aria-label": child.label });
        const title = make("div", "c-label", { "aria-hidden": "true" });
        title.textContent = child.label;
        group.append(title);
        for (const option of child.children) add(option, group);
        list.append(group);
      }
    }
    sync();
  }

  function setActive(index, scroll = true) {
    items[active]?.el.removeAttribute("data-active");
    active = index;
    const el = items[active]?.el;
    if (!el) return button.removeAttribute("aria-activedescendant");
    el.setAttribute("data-active", "");
    button.setAttribute("aria-activedescendant", el.id);
    if (scroll) el.scrollIntoView?.({ block: "nearest" });
  }

  // Liste en üst katmandadır: pencere ya da kaydırılan alan onu kesmez. Yer yoksa yukarı açılır.
  function place() {
    if (!button.isConnected) return close();
    const at = button.getBoundingClientRect();
    const below = view.innerHeight - at.bottom - 12;
    const above = at.top - 12;
    list.style.maxHeight = "none";
    const wanted = Math.min(list.offsetHeight, 360);
    const up = wanted > below && above > below;
    const height = Math.min(wanted, Math.max(up ? above : below, 96));
    list.style.minWidth = `${at.width}px`;
    list.style.maxHeight = `${height}px`;
    list.style.top = `${up ? at.top - height - 4 : at.bottom + 4}px`;
    list.style.left = `${Math.max(8, Math.min(at.left, view.innerWidth - list.offsetWidth - 8))}px`;
  }
  // Sayfa kayınca liste düğmeyle gelir; düğme yerinden iyice ayrılınca başka içeriğin üstünde asılı kalmasın.
  let openedAt = 0;
  const follow = (event) => {
    if (event.target === list) return;
    if (event.type === "scroll" && Math.abs(button.getBoundingClientRect().top - openedAt) > 40) close();
    else place();
  };
  // iOS'ta boş yere dokunmak odağı düşürmez, blur tek başına yetmez.
  const outside = (event) => { if (!box.contains(event.target)) close(); };

  function open() {
    if (isOpen() || button.disabled) return;
    list.hidden = false;
    list.showPopover?.();
    button.setAttribute("aria-expanded", "true");
    place();
    openedAt = button.getBoundingClientRect().top;
    // Seçim yoksa hiçbiri vurgulu değildir: Tab ya da Enter, seçilmemiş bir değeri yazamaz.
    setActive(items.findIndex(({ option }) => option.selected));
    view.addEventListener("scroll", follow, true);
    view.addEventListener("resize", follow);
    view.addEventListener("pointerdown", outside, true);
  }

  function close() {
    if (!isOpen()) return;
    view.removeEventListener("scroll", follow, true);
    view.removeEventListener("resize", follow);
    view.removeEventListener("pointerdown", outside, true);
    setActive(-1);
    if (list.isConnected) list.hidePopover?.();
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
  }

  function choose(index) {
    const item = items[index];
    if (!item || item.option.matches(":disabled")) return;
    close();
    if (item.option.selected) return;
    select.selectedIndex = item.option.index;
    for (const type of ["input", "change"]) select.dispatchEvent(new view.Event(type, { bubbles: true }));
    // Olaydan sonra: değişikliği geri çeviren kod varsa düğme select'te kalan değeri gösterir.
    sync();
  }

  // Kapalı seçenekleri atlayarak ilerler; uçta durur.
  function step(from, by) {
    const sign = Math.sign(by);
    let at = Math.max(0, Math.min(items.length - 1, from + by));
    while (items[at]?.option.matches(":disabled")) at += sign;
    return items[at] ? at : from;
  }

  function find(key) {
    const now = Date.now();
    typed = now - typedAt > 700 ? key : typed + key;
    typedAt = now;
    const same = [...typed].every((c) => c === typed[0]);
    const query = lower(same ? typed[0] : typed);
    // Aynı harfe basmak o harfle başlayanlar arasında gezer.
    const start = same ? active + 1 : Math.max(active, 0);
    const order = items.map((_, k) => (start + k) % items.length);
    return order.find((k) => !items[k].option.matches(":disabled") && lower(items[k].option.label).startsWith(query));
  }

  function onKey(event) {
    const { key } = event;
    if (event.ctrlKey || event.metaKey) return;
    const typing = key.length === 1 && (key !== " " || (typed && Date.now() - typedAt < 700));
    if (key === "Tab") {
      if (isOpen()) choose(active);
      return close();
    }
    if (key === "Escape" && !isOpen()) return;
    const moves = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 };
    if (!typing && !(key in moves) && !["Escape", "Enter", " ", "Home", "End"].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === "Escape") return close();
    const wasOpen = isOpen();
    if (wasOpen && (key === "Enter" || (key === " " && !typing) || (key === "ArrowUp" && event.altKey))) return choose(active);
    open();
    if (typing) {
      const hit = find(key);
      if (hit !== undefined) setActive(hit);
    } else if (key === "Home") setActive(step(-1, 1));
    else if (key === "End") setActive(step(items.length, -1));
    else if (key in moves && active < 0) setActive(step(-1, 1));
    else if (wasOpen && key in moves) setActive(step(active, moves[key]));
  }

  // Safari basınca odağı düğmeden alır: blur kapatır, ardından gelen tıklama yeniden açar.
  on(button, "mousedown", (event) => event.preventDefault());
  on(button, "click", () => {
    button.focus();
    if (isOpen()) close();
    else open();
  });
  on(button, "keydown", onKey);
  // Firefox boşluk tuşunda düğmeye bir de tıklama gönderir.
  on(button, "keyup", (event) => { if (event.key === " ") event.preventDefault(); });
  on(button, "blur", close);
  on(list, "mousedown", (event) => event.preventDefault());
  on(list, "mousemove", (event) => {
    const index = items.findIndex(({ el }) => el.contains(event.target));
    if (index >= 0 && index !== active && !items[index].option.matches(":disabled")) setActive(index, false);
  });
  on(list, "click", (event) => choose(items.findIndex(({ el }) => el.contains(event.target))));

  // Etikete tıklamak select'i odaklar, odak düğmeye geçer. Tarayıcının "bu alanı doldur" balonu ise select'te kalmalı.
  on(select, "invalid", (event) => {
    // Dokunmatikte select'e odaklanmak yerel listeyi açabilir: balon yerine bizim liste açılır.
    if (view.matchMedia?.("(hover: none)").matches) {
      event.preventDefault();
      const first = [...(select.form?.elements ?? [select])].find((el) => el.willValidate && !el.validity.valid);
      if (first === select) setTimeout(() => { button.focus(); open(); });
      return;
    }
    reporting = true;
    select.removeAttribute("aria-hidden");
    setTimeout(() => { if (doc.activeElement !== select) quiet(); });
  });
  const quiet = () => {
    reporting = false;
    select.setAttribute("aria-hidden", "true");
  };
  on(select, "focus", () => { if (!reporting) button.focus(); });
  on(select, "blur", quiet);
  on(select, "keydown", (event) => {
    if (event.key === "Tab") return;
    button.focus();
    onKey(event);
  });
  on(select, "change", sync);
  on(select, "c-sync", sync);
  if (select.form) on(select.form, "reset", () => setTimeout(sync));
  const watch = new view.MutationObserver(build);
  watch.observe(select, { attributes: true, attributeFilter: ["disabled", "required", "aria-invalid", "aria-describedby"], childList: true, characterData: true, subtree: true });

  select.tabIndex = -1;
  quiet();
  build();
  select.after(button, list);
  box.setAttribute("data-ready", "");
  if (focused) button.focus();

  return () => {
    close();
    stop.abort();
    watch.disconnect();
    button.remove();
    list.remove();
    box.removeAttribute("data-ready");
    select.removeAttribute("aria-hidden");
    select.removeAttribute("tabindex");
  };
}

// Sayfadaki ve sonradan eklenen bütün seçim kutuları.
export function autoSelect(doc = document) {
  const scan = () => {
    for (const select of doc.querySelectorAll(SELECTS)) if (!select.parentElement.hasAttribute("data-ready")) enhanceSelect(select);
  };
  scan();
  new MutationObserver((records) => { if (records.some((record) => record.addedNodes.length)) scan(); }).observe(doc.body, { childList: true, subtree: true });
}
