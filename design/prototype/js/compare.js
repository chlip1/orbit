(() => {
  const DIRS = window.ORBIT_DIRECTIONS;
  const SCREENS = [
    ["intro", "Intro"],
    ["login", "Logowanie"],
    ["dzien", "Dzień"],
    ["ekipa", "Ekipa"],
    ["dodaj", "Szybki wydatek"],
    ["gra", "Gra: koło"],
    ["ty", "Ty i ustawienia"],
    ["pusto", "Pusto: Dzień"],
    ["pusto-ekipa", "Pusto: Ekipa"],
    ["ladowanie", "Ładowanie i offline"],
  ];
  const VIEWS = [
    ["phone", "Telefon"],
    ["all", "Wszystkie ekrany"],
    ["side", "Obok siebie"],
    ["desktop", "Desktop"],
  ];

  const parse = () => Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  const initial = parse();
  const state = {
    d: DIRS[initial.d] ? initial.d : "orbita",
    t: initial.t === "light" ? "light" : initial.t === "dark" ? "dark" : "dark",
    s: SCREENS.some(([id]) => id === initial.s) ? initial.s : "dzien",
    v: VIEWS.some(([id]) => id === initial.v) ? initial.v : "phone",
  };

  const $ = sel => document.querySelector(sel);
  const stage = $("#stage");
  const src = (d, t, s) => `app.html?d=${d}&t=${t}#${s}`;

  const iconTile = (dir, size = 72) => {
    const c = dir.icon;
    return `<span class="app-icon" style="width:${size}px;height:${size}px;background:${c.bg};--mark-planet:${c.planet};--mark-ring:${c.ring};--mark-moon:${c.moon};--mark-cut:${c.bg}">${window.mark()}</span>`;
  };

  const persist = () => history.replaceState(null, "", `#d=${state.d}&t=${state.t}&s=${state.s}&v=${state.v}`);

  const buttons = (el, items, key) => {
    el.innerHTML = items
      .map(([id, label]) => `<button class="${state[key] === id ? "on" : ""}" data-k="${key}" data-v="${id}" role="tab" aria-selected="${state[key] === id}">${label}</button>`)
      .join("");
  };

  const phone = (d, t, s, label = "") => `<figure class="phone-fig">
      <div class="phone"><div class="island"></div><iframe title="${DIRS[d].name} — ${s}" src="${src(d, t, s)}" loading="lazy"></iframe></div>
      ${label ? `<figcaption>${label}</figcaption>` : ""}
    </figure>`;

  const card = d => {
    const dir = DIRS[d];
    const pal = dir.palette[state.t];
    return `<article class="card">
      <div class="card-head">${iconTile(dir)}<div><h2>${dir.name}</h2><p class="motto">${dir.motto}</p></div></div>
      <p>${dir.summary}</p>
      <h3>Założenia</h3><ul>${dir.assumptions.map(a => `<li>${a}</li>`).join("")}</ul>
      <h3>Paleta · ${state.t === "dark" ? "ciemny" : "jasny"}</h3>
      <div class="swatches">${pal.map(([hex, name]) => `<span><i style="background:${hex}"></i><b>${name}</b><small>${hex}</small></span>`).join("")}</div>
      <h3>Typografia</h3>
      ${dir.fonts.map(f => `<div class="font"><span style="font-family:'${f.family}';font-stretch:${f.stretch ?? "100%"};font-weight:${f.weight ?? 500}">${f.sample}</span><small>${f.family} — ${f.role}</small></div>`).join("")}
      <h3>Dlaczego</h3><p>${dir.why}</p>
      <div class="pm"><div><h4>Mocne strony</h4><ul>${dir.plus.map(a => `<li>${a}</li>`).join("")}</ul></div><div><h4>Ryzyka</h4><ul>${dir.minus.map(a => `<li>${a}</li>`).join("")}</ul></div></div>
    </article>`;
  };

  const render = () => {
    document.documentElement.dataset.t = state.t;
    buttons($("#dirs"), Object.entries(DIRS).map(([id, d]) => [id, d.name]), "d");
    buttons($("#themes"), [["light", "Jasny"], ["dark", "Ciemny"]], "t");
    buttons($("#views"), VIEWS, "v");
    $("#brand-mark").innerHTML = iconTile(DIRS[state.d], 38);
    stage.className = `view-${state.v}`;

    if (state.v === "phone") {
      stage.innerHTML = `<nav class="screens">${SCREENS.map(([id, label], i) => `<button class="${state.s === id ? "on" : ""}" data-k="s" data-v="${id}"><span>${String(i + 1).padStart(2, "0")}</span>${label}</button>`).join("")}
          <button class="replay" data-replay>↻ Odtwórz intro</button></nav>
        <div class="center">${phone(state.d, state.t, state.s)}</div>
        ${card(state.d)}`;
    } else if (state.v === "all") {
      stage.innerHTML = `<div class="grid">${SCREENS.map(([id, label]) => phone(state.d, state.t, id, label)).join("")}</div>`;
    } else if (state.v === "side") {
      stage.innerHTML = `<nav class="screens row">${SCREENS.map(([id, label]) => `<button class="${state.s === id ? "on" : ""}" data-k="s" data-v="${id}">${label}</button>`).join("")}</nav>
        <div class="side">${Object.keys(DIRS).map(d => phone(d, state.t, state.s, `<b>${DIRS[d].name}</b> · ${DIRS[d].motto}`)).join("")}</div>`;
    } else {
      stage.innerHTML = `<nav class="screens row">${[["dzien", "Dzień"], ["ekipa", "Ekipa"], ["dodaj", "Szybki wydatek"], ["gra", "Gra"], ["ty", "Ty"]].map(([id, label]) => `<button class="${state.s === id ? "on" : ""}" data-k="s" data-v="${id}">${label}</button>`).join("")}</nav>
        <div class="desk"><iframe title="Desktop" src="${src(state.d, state.t, state.s)}"></iframe></div>`;
    }
    fit();
    persist();
  };

  const fit = () => {
    const room = window.innerHeight - $(".top").offsetHeight - 70;
    const scale = Math.min(1, room / 868);
    document.documentElement.style.setProperty("--phone-scale", scale.toFixed(3));
    const desk = $(".desk");
    if (desk) {
      const w = desk.clientWidth;
      const s = Math.min(1, w / 1280, (window.innerHeight - 200) / 800);
      desk.style.setProperty("--desk-scale", s.toFixed(3));
    }
  };

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-k]");
    if (b) {
      state[b.dataset.k] = b.dataset.v;
      if (b.dataset.k === "v" && b.dataset.v === "desktop" && !["dzien", "ekipa", "dodaj", "gra", "ty"].includes(state.s)) state.s = "dzien";
      render();
      return;
    }
    if (e.target.closest("[data-replay]")) {
      state.s = "intro";
      render();
    }
  });

  window.addEventListener("message", e => {
    const m = e.data;
    if (!m || m.orbit !== "screen" || state.v !== "phone") return;
    const changed = m.screen !== state.s || m.theme !== state.t;
    if (!changed) return;
    state.s = m.screen;
    state.t = m.theme;
    buttons($("#themes"), [["light", "Jasny"], ["dark", "Ciemny"]], "t");
    document.documentElement.dataset.t = state.t;
    document.querySelectorAll(".screens button[data-v]").forEach(btn => btn.classList.toggle("on", btn.dataset.v === state.s));
    const cardEl = document.querySelector(".card");
    if (cardEl) cardEl.outerHTML = card(state.d);
    persist();
  });

  document.addEventListener("keydown", e => {
    if (e.target.closest("input")) return;
    const ids = SCREENS.map(([id]) => id);
    const i = ids.indexOf(state.s);
    if (e.key === "ArrowRight") state.s = ids[(i + 1) % ids.length];
    else if (e.key === "ArrowLeft") state.s = ids[(i - 1 + ids.length) % ids.length];
    else if (["1", "2", "3"].includes(e.key)) state.d = Object.keys(DIRS)[Number(e.key) - 1];
    else if (e.key === "t" || e.key === "T") state.t = state.t === "dark" ? "light" : "dark";
    else return;
    render();
  });

  window.addEventListener("resize", fit);
  render();
})();
