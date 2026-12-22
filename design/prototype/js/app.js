(() => {
  const data = structuredClone(window.ORBIT_DATA);
  const query = new URLSearchParams(location.search);
  const DIRS = ["papier", "orbita", "paczka"];
  const D = DIRS.includes(query.get("d")) ? query.get("d") : "orbita";
  const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
  let theme = query.get("t") === "dark" || query.get("t") === "light" ? query.get("t") : systemDark ? "dark" : "light";
  const root = document.documentElement;
  root.dataset.d = D;
  root.dataset.t = theme;
  if (query.get("still") === "1") root.classList.add("still");

  const SCREENS = ["intro", "login", "dzien", "ekipa", "dodaj", "gra", "ty", "pusto", "pusto-ekipa", "ladowanie"];
  const TABBED = { dzien: "dzien", ekipa: "ekipa", dodaj: "ekipa", gra: "gra", ty: "ty", pusto: "dzien", "pusto-ekipa": "ekipa", ladowanie: "ekipa", intro: "dzien" };

  const state = {
    screen: SCREENS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "dzien",
    sheet: null,
    draft: { amount: "84,50", title: "Kawa i szarlotka", cat: "food", payer: "me", among: ["me", "ela", "jarema", "mietek"] },
    spin: 0,
    winner: null,
    game: "Koło",
    introOn: true,
    toast: null,
  };
  if (state.screen === "dodaj") state.sheet = "expense";

  const app = document.getElementById("app");
  const person = id => data.people.find(p => p.id === id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const money = (cents, sign = false) => {
    const abs = Math.abs(cents) / 100;
    const text = abs.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u00a0/g, " ");
    const pre = sign ? (cents < 0 ? "−" : cents > 0 ? "+" : "") : "";
    return `${pre}${text} zł`;
  };
  const moneyParts = cents => {
    const [whole, frac] = (Math.abs(cents) / 100).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u00a0/g, " ").split(",");
    return { whole, frac };
  };
  const av = (id, cls = "") => {
    const p = person(id);
    return `<span class="av ${cls}" style="--h:${p.hue}" title="${esc(p.full)}">${esc(p.full[0])}</span>`;
  };
  const dative = { ela: "Eli", jarema: "Jaremie", mietek: "Mietkowi", me: "tobie" };
  const nominative = id => (id === "me" ? "Ty" : person(id).name);

  const balances = () => {
    const bal = Object.fromEntries(data.people.map(p => [p.id, 0]));
    for (const e of data.expenses) {
      const among = e.among ?? data.people.map(p => p.id);
      const share = Math.floor(e.cents / among.length);
      let rest = e.cents - share * among.length;
      bal[e.payer] += e.cents;
      for (const id of among) {
        bal[id] -= share + (rest-- > 0 ? 1 : 0);
      }
    }
    return bal;
  };
  const settle = () => {
    const bal = balances();
    const debt = Object.entries(bal).filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
    const cred = Object.entries(bal).filter(([, v]) => v > 0).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
    const out = [];
    let i = 0;
    let j = 0;
    while (i < debt.length && j < cred.length) {
      const pay = Math.min(debt[i].v, cred[j].v);
      if (pay > 0) out.push({ from: debt[i].id, to: cred[j].id, cents: pay });
      debt[i].v -= pay;
      cred[j].v -= pay;
      if (debt[i].v === 0) i++;
      if (cred[j].v === 0) j++;
    }
    return out.sort((a, b) => (b.from === "me" || b.to === "me") - (a.from === "me" || a.to === "me"));
  };
  const myShare = e => {
    const among = e.among ?? data.people.map(p => p.id);
    return among.includes("me") ? Math.round(e.cents / among.length) : 0;
  };
  const total = () => data.expenses.reduce((s, e) => s + e.cents, 0);

  const statusbar = () => `<div class="sb"><span class="sb-time">${data.clock}</span><span class="sb-icons">
    <svg viewBox="0 0 18 12" width="18" height="12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
    <svg viewBox="0 0 16 12" width="16" height="12"><path d="M8 11.5l2.4-2.9a3.6 3.6 0 0 0-4.8 0zM3.6 6.1a6.8 6.8 0 0 1 8.8 0l1.6-1.9A9.4 9.4 0 0 0 2 4.2zM.5 2.4a12.2 12.2 0 0 1 15 0L16 1.8A13 13 0 0 0 0 1.8z"/></svg>
    <svg viewBox="0 0 27 12" width="27" height="12"><rect x=".5" y=".5" width="23" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="17" height="8" rx="2"/><rect x="25" y="4" width="1.6" height="4" rx=".8" opacity=".4"/></svg>
  </span></div>`;

  const tabbar = active => {
    const tab = (id, ic, label) =>
      `<button class="tab ${active === id ? "on" : ""}" data-go="${id}" aria-current="${active === id ? "page" : "false"}">${icon(ic)}<span>${label}</span></button>`;
    return `<nav class="tabbar" aria-label="Nawigacja">
      <a class="rail-brand" data-go="dzien">${mark()}<span>Orbit</span></a>
      ${tab("dzien", "day", "Dzień")}${tab("ekipa", "crew", "Ekipa")}
      <button class="tab-add" data-act="add" aria-label="Dodaj">${icon("plus")}<span class="rail-only">Dodaj</span></button>
      ${tab("gra", "games", "Gry")}${tab("ty", "you", "Ty")}
    </nav>`;
  };

  const segment = (items, on, act) =>
    `<div class="seg" role="tablist">${items.map(i => `<button class="${i === on ? "on" : ""}" data-act="${act}" data-v="${esc(i)}">${esc(i)}</button>`).join("")}</div>`;

  const habitRow = h => {
    const dots = h.week.map((v, i) => `<i class="${v ? "on" : ""} ${i === 1 ? "today" : ""}"></i>`).join("");
    const streak = h.streak > 0 ? `<span class="streak">${icon("flame")}${h.streak}</span>` : `<span class="streak zero">${h.when ?? "nowa seria"}</span>`;
    if (D === "paczka")
      return `<button class="habit ${h.done ? "done" : ""}" data-act="habit" data-id="${h.id}" aria-pressed="${h.done}">
        <span class="habit-check">${icon("check")}</span>
        <span class="habit-name">${esc(h.name)}</span>
        ${streak}
      </button>`;
    return `<button class="habit ${h.done ? "done" : ""}" data-act="habit" data-id="${h.id}" aria-pressed="${h.done}">
      <span class="habit-check">${D === "papier" ? `<svg viewBox="0 0 24 24"><path class="tick" d="M5 12.8l4.4 4.2L19.5 6.5" pathLength="1"/></svg>` : icon("check")}</span>
      <span class="habit-body"><span class="habit-name">${esc(h.name)}</span>${D === "papier" ? `<span class="week">${dots}</span>` : ""}</span>
      ${streak}
    </button>`;
  };

  const todoRow = t => `<button class="todo ${t.done ? "done" : ""}" data-act="todo" data-id="${t.id}" aria-pressed="${t.done}">
    <span class="todo-check">${D === "papier" ? `<svg viewBox="0 0 24 24"><path class="tick" d="M5 12.8l4.4 4.2L19.5 6.5" pathLength="1"/></svg>` : icon("check")}</span>
    <span class="todo-title">${esc(t.title)}</span>
    ${t.late ? `<span class="tag late">${t.late}</span>` : t.due ? `<span class="tag">${t.due}</span>` : ""}
  </button>`;

  const planList = () => `<ol class="plan">${data.plan
    .map(p =>
      p.now
        ? `<li class="now"><span class="plan-time num">${data.clock}</span><span class="now-line"><i></i>teraz · daily za 1 h 33 min</span></li>`
        : `<li class="${p.done ? "past" : ""}"><span class="plan-time num">${p.time}</span><span class="plan-body"><b>${esc(p.title)}</b><small>${esc(p.meta)}</small></span>${p.tag ? `<span class="tag">${p.tag}</span>` : ""}</li>`,
    )
    .join("")}</ol>`;

  const goals = () => `<ul class="goals">${data.goals
    .map(g => `<li><span class="goal-title">${esc(g.title)}</span><span class="goal-bar"><i style="width:${(g.now / g.of) * 100}%"></i></span><span class="goal-n num">${g.now}/${g.of}</span></li>`)
    .join("")}</ul>`;

  const sectionHead = (title, extra = "") => `<div class="sec-head"><h2>${title}</h2>${extra}</div>`;

  const weekStrip = () => `<div class="week-strip">${data.week
    .map(w => `<button class="wd ${w.today ? "today" : ""}" data-act="soon"><span>${w.d}</span><b class="num">${w.n}</b><em>${"<i></i>".repeat(Math.min(w.dots, 3))}</em></button>`)
    .join("")}</div>`;

  const habitsDone = () => data.habits.filter(h => h.done).length;
  const todosOpen = () => data.todos.filter(t => !t.done).length;

  const dayOrbit = () => {
    const n = data.habits.length;
    const dots = data.habits
      .map((h, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        const x = 60 + Math.cos(a) * 50;
        const y = 60 + Math.sin(a) * 50;
        return `<circle class="orb-dot ${h.done ? "on" : ""}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6"/>`;
      })
      .join("");
    const frac = habitsDone() / n;
    return `<svg class="day-orbit" viewBox="0 0 120 120"><circle class="orb-track" cx="60" cy="60" r="50"/><circle class="orb-prog" cx="60" cy="60" r="50" pathLength="100" style="stroke-dasharray:${frac * 100} 100"/>${dots}</svg>`;
  };

  const dayHeader = () => {
    const t = data.today;
    if (D === "papier")
      return `<header class="page-head">
        <p class="kicker">${t.weekday}</p>
        <h1><mark>${t.day} ${t.month}</mark></h1>
        <p class="lead"><span data-k="habits-left">${data.habits.length - habitsDone()}</span> nawyki i <span data-k="todos-left">${todosOpen()}</span> zadania na dziś. Pierwsze spotkanie o&nbsp;9:15.</p>
        ${weekStrip()}
      </header>`;
    if (D === "orbita")
      return `<header class="page-head">
        <div class="head-row"><p class="kicker">${t.weekday}, ${t.day} ${t.month}</p>${av("me", "sm")}</div>
        <div class="orbit-hero">
          <div class="orbit-fig">${dayOrbit()}<span class="orbit-n"><b class="num" data-k="habits-done">${habitsDone()}</b><small>z ${data.habits.length} nawyków</small></span></div>
          <div class="orbit-next"><small>Następne</small><b>Daily z zespołem</b><span class="num">9:15 · za 1 h 33 min</span><small class="sep"><span data-k="todos-left">${todosOpen()}</span> zadania otwarte</small></div>
        </div>
        ${weekStrip()}
      </header>`;
    return `<header class="page-head block">
      <div class="head-row"><p class="kicker">${t.day} ${t.month}</p>${av("me", "sm")}</div>
      <h1>${t.weekday}</h1>
      <p class="lead"><b class="num" data-k="left-all">${data.habits.length - habitsDone() + todosOpen()}</b> rzeczy do odhaczenia</p>
      ${weekStrip()}
    </header>`;
  };

  const screenDzien = () => `${dayHeader()}
    <div class="seg-wrap">${segment(["Dziś", "Plan", "Notatki"], "Dziś", "soon")}</div>
    <div class="cols">
      <div>
        <section class="sec">${sectionHead("Nawyki", `<span class="sec-meta num" data-k="habits-ratio">${habitsDone()}/${data.habits.length}</span>`)}<div class="habits">${data.habits.map(habitRow).join("")}</div></section>
        <section class="sec">${sectionHead("Zadania", `<button class="link" data-act="soon">Wszystkie</button>`)}<div class="todos">${data.todos.map(todoRow).join("")}</div></section>
      </div>
      <div>
        <section class="sec">${sectionHead("Plan dnia", `<button class="link" data-act="soon">Kalendarz</button>`)}${planList()}</section>
        <section class="sec">${sectionHead("Ten tydzień")}${goals()}</section>
      </div>
    </div>`;

  const groupHead = () => `<div class="group-head">
      <button class="group-pick" data-act="soon"><b>${esc(data.group.name)}</b>${icon("down")}</button>
      <span class="group-meta">${data.group.meta}</span>
    </div>`;

  const balanceHero = () => {
    const mine = balances().me;
    const { whole, frac } = moneyParts(mine);
    const verb = mine < 0 ? "Wisisz" : mine > 0 ? "Należy ci się" : "Jesteś na zero";
    const tone = mine < 0 ? "neg" : mine > 0 ? "pos" : "zero";
    const mineSettle = settle().find(s => s.from === "me");
    const hint = mineSettle ? `Oddaj ${dative[mineSettle.to]} ${money(mineSettle.cents)} i jesteś na zero.` : "Nikomu nic nie wisisz.";
    if (D === "orbita") {
      const s = settle();
      const others = data.people.filter(p => p.id !== "me");
      const bal = balances();
      const nodes = others
        .map((p, i) => {
          const a = Math.PI + (i / (others.length - 1)) * Math.PI;
          const x = 50 + Math.cos(a) * 40;
          const y = 92 + Math.sin(a) * 74;
          return `<span class="node" style="left:${x}%;top:${y}%">${av(p.id)}<small class="num ${bal[p.id] < 0 ? "neg" : "pos"}">${money(bal[p.id], true).replace(" zł", "")}</small></span>`;
        })
        .join("");
      return `<section class="hero tone-${tone}">
        <div class="crew-orbit"><svg viewBox="0 0 100 50" preserveAspectRatio="none"><path d="M10 50A40 37 0 0 1 90 50"/></svg>${nodes}</div>
        <p class="hero-verb">${verb}</p>
        <p class="hero-amount num"><span>${whole}</span><small>,${frac} zł</small></p>
        <p class="hero-hint">${hint}</p>
        <div class="hero-actions"><button class="btn primary" data-act="settle">Oddaję ${dative[mineSettle?.to] ?? ""}</button><button class="btn ghost" data-act="soon">Historia</button></div>
      </section>`;
    }
    return `<section class="hero tone-${tone}">
      <p class="hero-verb">${verb}</p>
      <p class="hero-amount num"><span>${mine < 0 ? "−" : ""}${whole}</span><small>,${frac} zł</small></p>
      <p class="hero-hint">${hint}</p>
      <div class="hero-actions"><button class="btn primary" data-act="settle">Oddaję</button><button class="btn ghost" data-act="soon">Historia</button></div>
    </section>`;
  };

  const settleList = () => {
    const rows = settle()
      .map(s => {
        const mine = s.from === "me" || s.to === "me";
        const action = s.from === "me" ? `<button class="btn small primary" data-act="settle">Oddaję</button>` : s.to === "me" ? `<button class="btn small" data-act="soon">Przypomnij</button>` : "";
        return `<li class="${mine ? "mine" : ""}">
          <span class="pair">${av(s.from)}<i class="arrow">${icon("arrow")}</i>${av(s.to)}</span>
          <span class="who"><b>${nominative(s.from)} → ${nominative(s.to)}</b><small class="num">${money(s.cents)}</small></span>
          ${action}
        </li>`;
      })
      .join("");
    return rows ? `<ul class="settle">${rows}</ul>` : `<p class="muted">Wszyscy są kwita.</p>`;
  };

  const expenseList = () => {
    const days = [...new Set(data.expenses.map(e => e.day))];
    return days
      .map(
        day => `<div class="day-group"><h3>${day}</h3><ul class="expenses">${data.expenses
          .filter(e => e.day === day)
          .map(
            e => `<li class="${e.fresh ? "fresh" : ""}"><span class="cat">${icon(e.cat)}</span>
              <span class="ex-body"><b>${esc(e.title)}</b><small>${e.payer === "me" ? "Ty płaciłaś" : `${person(e.payer).name} płacił${["ela"].includes(e.payer) ? "a" : ""}`} · ${(e.among ?? data.people).length} os.</small></span>
              <span class="ex-amt"><b class="num">${money(e.cents)}</b><small class="num">twoje ${money(myShare(e))}</small></span></li>`,
          )
          .join("")}</ul></div>`,
      )
      .join("");
  };

  const screenEkipa = () => `<header class="page-head ${D === "paczka" ? "block" : ""}">${groupHead()}${balanceHero()}</header>
    <div class="cols">
      <section class="sec">${sectionHead("Kto komu", `<span class="sec-meta">po uproszczeniu</span>`)}${settleList()}</section>
      <section class="sec">${sectionHead("Wydatki", `<span class="sec-meta num">razem ${money(total())}</span>`)}${expenseList()}</section>
    </div>`;

  const sheetExpense = () => {
    const d = state.draft;
    const cents = Math.round(parseFloat((d.amount || "0").replace(",", ".")) * 100) || 0;
    const per = d.among.length ? cents / d.among.length : 0;
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "del"];
    return `<div class="scrim" data-act="close"></div>
    <section class="sheet" role="dialog" aria-label="Nowy wydatek">
      <div class="grab"></div>
      <div class="sheet-head"><button class="link" data-act="close">Anuluj</button><b>Nowy wydatek</b><span class="sheet-group">${esc(data.group.name.split(" · ")[1] ?? data.group.name)}</span></div>
      <div class="amount-field"><span class="num amount ${d.amount ? "" : "empty"}">${d.amount || "0"}</span><span class="cur">zł</span></div>
      <input class="title-input" value="${esc(d.title)}" placeholder="Za co? np. pizza" data-act="title" aria-label="Za co">
      <div class="chips">${data.categories.map(c => `<button class="chip ${d.cat === c.id ? "on" : ""}" data-act="cat" data-v="${c.id}">${icon(c.id)}${c.label}</button>`).join("")}</div>
      <div class="split">
        <div class="split-row"><span class="split-label">Płaci</span><span class="avs">${data.people.map(p => `<button class="pick ${d.payer === p.id ? "on" : ""}" data-act="payer" data-v="${p.id}">${av(p.id)}<small>${p.name}</small></button>`).join("")}</span></div>
        <div class="split-row"><span class="split-label">Dzielimy</span><span class="avs">${data.people.map(p => `<button class="pick multi ${d.among.includes(p.id) ? "on" : ""}" data-act="among" data-v="${p.id}">${av(p.id)}<small>${p.name}</small></button>`).join("")}</span></div>
        <p class="split-note num">${d.among.length ? `po ${money(Math.round(per))} na osobę, równo` : "wybierz, kto się zrzuca"}</p>
      </div>
      <div class="keypad">${keys.map(k => `<button data-act="key" data-v="${k}" class="${k === "del" ? "del" : ""}">${k === "del" ? icon("left") : k}</button>`).join("")}</div>
      <button class="btn primary wide" data-act="save" ${cents && d.among.length ? "" : "disabled"}>Dodaj ${money(cents)}</button>
    </section>`;
  };

  const wheel = () => {
    const ppl = data.people;
    const n = ppl.length;
    const seg = 360 / n;
    const arc = (i, r) => {
      const a0 = ((i * seg - 90) * Math.PI) / 180;
      const a1 = (((i + 1) * seg - 90) * Math.PI) / 180;
      return `M100 100L${100 + r * Math.cos(a0)} ${100 + r * Math.sin(a0)}A${r} ${r} 0 0 1 ${100 + r * Math.cos(a1)} ${100 + r * Math.sin(a1)}Z`;
    };
    const labels = ppl
      .map((p, i) => {
        const a = ((i + 0.5) * seg - 90) * (Math.PI / 180);
        const x = 100 + Math.cos(a) * 62;
        const y = 100 + Math.sin(a) * 62;
        const deg = (i + 0.5) * seg - 90;
        const turn = deg > 90 && deg < 270 ? deg + 180 : deg;
        return `<text class="t${i}" x="${x}" y="${y}" transform="rotate(${turn} ${x} ${y})">${p.full}</text>`;
      })
      .join("");
    return `<div class="wheel-wrap"><span class="pointer"></span>
      <svg class="wheel" viewBox="0 0 200 200" style="transform:rotate(${state.spin}deg)">
        ${ppl.map((p, i) => `<path class="slice s${i}" d="${arc(i, 96)}"/>`).join("")}
        <circle class="wheel-rim" cx="100" cy="100" r="96"/>
        ${labels}
        <circle class="wheel-hub" cx="100" cy="100" r="16"/>
      </svg></div>`;
  };

  const screenGra = () => `<header class="page-head ${D === "paczka" ? "block" : ""}">
      <div class="head-row"><h1>Gry</h1><span class="chip-static">${icon("crew")} 4 przy stole</span></div>
      <div class="game-tabs">${data.games.map(g => `<button class="${g === state.game ? "on" : ""}" data-act="${g === "Koło" ? "noop" : "soon"}">${g}</button>`).join("")}</div>
    </header>
    <section class="game">
      <p class="game-q">Kto stawia kawę?</p>
      ${wheel()}
      <p class="game-result" aria-live="polite">${state.winner ? `<b>${person(state.winner).full === "Jadzia" ? "Ty" : person(state.winner).full}</b> stawia. Bez dyskusji.` : "Losuje jedno urządzenie, widzą wszyscy przy stole."}</p>
      <button class="btn primary wide" data-act="spin">${icon("spin")} Kręć kołem</button>
      <p class="muted center">Ostatnio: Jarema stawiał pizzę, sobota</p>
    </section>`;

  const row = (ic, label, right = icon("right"), act = "soon") =>
    `<button class="row" data-act="${act}">${icon(ic)}<span>${label}</span><span class="row-end">${right}</span></button>`;
  const toggle = (on, act = "flip") => `<span class="switch ${on ? "on" : ""}" data-act="${act}" role="switch" aria-checked="${on}"><i></i></span>`;

  const screenTy = () => `<header class="page-head ${D === "paczka" ? "block" : ""}">
      <div class="me">${av("me", "lg")}<div><h1>${data.me.name}</h1><p class="muted">@${data.me.login} · ${data.me.since}</p></div></div>
      <p class="me-line">Najdłuższa seria <b class="num">12 dni</b> · nawyki w grudniu <b class="num">86%</b> · wydane z ekipą <b class="num">1 140 zł</b></p>
    </header>
    <section class="sec">${sectionHead("Twoje")}<div class="rows">${row("chart", "Statystyki")}${row("dumbbell", "Treningi", `<small>3 w tym miesiącu</small>${icon("right")}`)}${row("note", "Notatki")}</div></section>
    <section class="sec">${sectionHead("Wygląd")}<div class="rows">
      <div class="row static">${icon(theme === "dark" ? "moon" : "sun")}<span>Motyw</span><span class="row-end">${segment(["Jasny", "Ciemny", "Auto"], theme === "dark" ? "Ciemny" : "Jasny", "theme")}</span></div>
      <div class="row static">${icon("spin")}<span>Intro przy starcie</span><span class="row-end">${toggle(state.introOn, "intro-flip")}</span></div>
    </div></section>
    <section class="sec">${sectionHead("Powiadomienia")}<div class="rows">
      <div class="row static">${icon("bell")}<span>Nawyki rano<small>codziennie o 7:30</small></span><span class="row-end">${toggle(true)}</span></div>
      <div class="row static">${icon("receipt")}<span>Nowy wydatek w ekipie</span><span class="row-end">${toggle(true)}</span></div>
    </div></section>
    <section class="sec">${sectionHead("Ekipa")}<div class="rows">${row("crew", "Grupy", `<small>2</small>${icon("right")}`)}${row("share", "Zaproś do ekipy")}</div></section>
    <section class="sec"><div class="rows">${row("logout", "Wyloguj", "", "soon")}</div><p class="muted center small">Orbit 2.0 · prototyp kierunku</p></section>`;

  const screenLogin = () => `<div class="login">
    <div class="login-art">${mark("big")}</div>
    <h1 class="wordmark">Orbit</h1>
    <p class="login-lead">Twój dzień i wspólne rachunki ekipy.<br>W jednym miejscu, bez kłótni o pieniądze.</p>
    <form class="login-form" onsubmit="return false">
      <label><span>Login</span><input autocomplete="username" value="jadzia"></label>
      <label><span>Hasło</span><input type="password" autocomplete="current-password" placeholder="••••••••"></label>
      <button class="btn primary wide" data-go="dzien">Wejdź</button>
    </form>
    <p class="muted center small">Konto zakłada osoba, która prowadzi ekipę.</p>
  </div>`;

  const screenPusto = () => `<header class="page-head ${D === "paczka" ? "block" : ""}">
      ${D === "orbita" ? `<div class="head-row"><p class="kicker">${data.today.weekday}, ${data.today.day} ${data.today.month}</p>${av("me", "sm")}</div>` : `<p class="kicker">${D === "paczka" ? `${data.today.day} ${data.today.month}` : data.today.weekday}</p>`}
      <h1>${D === "papier" ? `<mark>${data.today.day} ${data.today.month}</mark>` : D === "paczka" ? data.today.weekday : "Czysta karta"}</h1>
    </header>
    <section class="empty">
      <div class="empty-art">${mark("empty-mark")}</div>
      <h2>Pusty dzień, dobry początek</h2>
      <p>Dodaj jeden nawyk na rano. Zacznij od czegoś, co zajmuje minutę.</p>
      <div class="suggest">${["Szklanka wody", "Spacer 15 minut", "10 stron książki", "Łóżko pościelone"].map(s => `<button class="chip" data-act="soon">${icon("plus")}${s}</button>`).join("")}</div>
      <button class="btn ghost" data-act="add">Albo dodaj zadanie</button>
    </section>`;

  const screenPustoEkipa = () => `<header class="page-head ${D === "paczka" ? "block" : ""}">${groupHead().replace(esc(data.group.name), "Majówka 2027").replace(data.group.meta, "3 osoby · nowa grupa")}</header>
    <section class="empty">
      <div class="empty-art">${mark("empty-mark")}</div>
      <h2>Nikt jeszcze nic nie zapłacił</h2>
      <p>Pierwszy rachunek z wyjazdu dodasz w trzech dotknięciach. Orbit sam policzy, kto komu ile odda.</p>
      <button class="btn primary" data-act="add">${icon("plus")} Dodaj pierwszy wydatek</button>
      <button class="btn ghost" data-act="soon">${icon("share")} Zaproś resztę</button>
    </section>`;

  const screenLadowanie = () => `<header class="page-head ${D === "paczka" ? "block" : ""}">${groupHead()}
      <section class="hero skel-hero"><i class="sk w30"></i><i class="sk w60 tall"></i><i class="sk w80"></i></section>
    </header>
    <div class="offline">${icon("offline")}<span>Bez sieci. Pokazuję ostatni znany stan, zmiany wyślę, gdy wróci zasięg.</span></div>
    <section class="sec">${sectionHead("Kto komu")}<ul class="settle">${[1, 2].map(() => `<li><span class="pair"><i class="sk dot"></i><i class="sk dot"></i></span><span class="who"><i class="sk w50"></i><i class="sk w30"></i></span></li>`).join("")}</ul></section>
    <section class="sec">${sectionHead("Wydatki")}<ul class="expenses">${[1, 2, 3, 4].map(() => `<li><span class="cat sk"></span><span class="ex-body"><i class="sk w70"></i><i class="sk w40"></i></span><span class="ex-amt"><i class="sk w100"></i></span></li>`).join("")}</ul></section>`;

  const introOverlay = () => `<div class="intro" data-act="skip" aria-hidden="true">
    <div class="intro-stage">${mark("intro-mark")}<span class="intro-word">Orbit</span></div>
  </div>`;

  const toastHtml = () => (state.toast ? `<div class="toast" role="status">${esc(state.toast)}</div>` : "");

  const body = () => {
    switch (state.screen) {
      case "login":
        return screenLogin();
      case "ekipa":
      case "dodaj":
        return screenEkipa();
      case "gra":
        return screenGra();
      case "ty":
        return screenTy();
      case "pusto":
        return screenPusto();
      case "pusto-ekipa":
        return screenPustoEkipa();
      case "ladowanie":
        return screenLadowanie();
      default:
        return screenDzien();
    }
  };

  let introShown = false;
  const render = () => {
    const scroller = app.querySelector(".scroll");
    const keep = scroller && scroller.dataset.screen === state.screen ? scroller.scrollTop : 0;
    const tabbed = TABBED[state.screen];
    const showIntro = state.screen === "intro" && !introShown;
    app.className = `app screen-${state.screen} ${tabbed ? "tabbed" : ""}`;
    app.innerHTML = `${statusbar()}
      <main class="scroll" data-screen="${state.screen}">${body()}</main>
      ${tabbed ? tabbar(tabbed) : ""}
      ${state.sheet === "expense" ? sheetExpense() : ""}
      ${showIntro ? introOverlay() : ""}
      ${toastHtml()}
      <div class="home-ind"></div>`;
    app.querySelector(".scroll").scrollTop = keep;
    if (showIntro) {
      introShown = true;
      const overlay = app.querySelector(".intro");
      const end = () => overlay.isConnected && overlay.remove();
      overlay.querySelectorAll("animateMotion").forEach(a => a.beginElement());
      if (query.get("hold") !== "1") overlay.addEventListener("animationend", e => e.animationName === "intro-out" && end());
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) setTimeout(end, 250);
    }
    parent.postMessage({ orbit: "screen", screen: state.screen, theme }, "*");
  };

  const go = screen => {
    state.screen = screen;
    state.sheet = screen === "dodaj" ? "expense" : null;
    history.replaceState(null, "", `${location.search}#${screen}`);
    render();
  };

  let toastTimer;
  const toast = text => {
    state.toast = text;
    render();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      state.toast = null;
      app.querySelector(".toast")?.remove();
    }, 1600);
  };

  const refreshCounts = () => {
    const set = (k, v) => app.querySelectorAll(`[data-k="${k}"]`).forEach(n => (n.textContent = v));
    set("habits-done", habitsDone());
    set("habits-left", data.habits.length - habitsDone());
    set("habits-ratio", `${habitsDone()}/${data.habits.length}`);
    set("todos-left", todosOpen());
    set("left-all", data.habits.length - habitsDone() + todosOpen());
    const svg = app.querySelector(".day-orbit");
    if (svg) svg.outerHTML = dayOrbit();
  };

  app.addEventListener("click", event => {
    const goEl = event.target.closest("[data-go]");
    if (goEl) {
      event.preventDefault();
      go(goEl.dataset.go);
      return;
    }
    const el = event.target.closest("[data-act]");
    if (!el) return;
    const { act, v, id } = el.dataset;
    const d = state.draft;
    switch (act) {
      case "skip":
        el.remove();
        break;
      case "habit": {
        const h = data.habits.find(x => x.id === id);
        h.done = !h.done;
        h.streak += h.done ? 1 : -1;
        el.classList.toggle("done", h.done);
        el.setAttribute("aria-pressed", h.done);
        const s = el.querySelector(".streak");
        if (s && h.streak > 0) s.innerHTML = `${icon("flame")}${h.streak}`;
        refreshCounts();
        if (navigator.vibrate) navigator.vibrate(8);
        break;
      }
      case "todo": {
        const t = data.todos.find(x => x.id === id);
        t.done = !t.done;
        el.classList.toggle("done", t.done);
        el.setAttribute("aria-pressed", t.done);
        refreshCounts();
        break;
      }
      case "add":
        if (TABBED[state.screen] === "ekipa" || state.screen === "pusto-ekipa") {
          state.sheet = "expense";
          state.draft = { amount: "", title: "", cat: "food", payer: "me", among: data.people.map(p => p.id) };
          render();
          setTimeout(() => app.querySelector(".sheet")?.classList.add("open"), 10);
        } else toast("Tu otworzy się szybkie zadanie, nawyk albo notatka");
        break;
      case "close":
        state.sheet = null;
        if (state.screen === "dodaj") state.screen = "ekipa";
        render();
        break;
      case "key":
        if (v === "del") d.amount = d.amount.slice(0, -1);
        else if (v === ",") d.amount = d.amount.includes(",") ? d.amount : `${d.amount || "0"},`;
        else if (!/,\d\d$/.test(d.amount) && d.amount.replace(",", "").length < 7) d.amount = d.amount === "0" ? v : d.amount + v;
        render();
        break;
      case "cat":
        d.cat = v;
        if (!d.title) d.title = "";
        render();
        break;
      case "payer":
        d.payer = v;
        render();
        break;
      case "among":
        d.among = d.among.includes(v) ? d.among.filter(x => x !== v) : [...d.among, v];
        render();
        break;
      case "save": {
        const cents = Math.round(parseFloat(d.amount.replace(",", ".")) * 100);
        data.expenses.forEach(e => delete e.fresh);
        data.expenses.unshift({ id: `n${Date.now()}`, title: d.title || data.categories.find(c => c.id === d.cat).label, cents, payer: d.payer, cat: d.cat, day: "Dziś", among: [...d.among], fresh: true });
        state.sheet = null;
        state.screen = "ekipa";
        history.replaceState(null, "", `${location.search}#ekipa`);
        render();
        toast(`Dodano ${money(cents)}. Saldo przeliczone.`);
        break;
      }
      case "settle":
        toast("Tu potwierdzisz przelew albo BLIK. Odbiorca dostanie powiadomienie.");
        break;
      case "spin": {
        if (app.querySelector(".wheel.spinning")) break;
        const idx = Math.floor(Math.random() * data.people.length);
        const seg = 360 / data.people.length;
        const target = 360 - (idx + 0.5) * seg;
        const base = state.spin - (state.spin % 360);
        state.spin = base + 360 * 5 + target;
        state.winner = null;
        const w = app.querySelector(".wheel");
        w.classList.add("spinning");
        w.style.transform = `rotate(${state.spin}deg)`;
        app.querySelector(".game-result").textContent = "Kręci się…";
        setTimeout(() => {
          state.winner = data.people[idx].id;
          render();
        }, root.classList.contains("still") ? 0 : 3200);
        break;
      }
      case "theme": {
        theme = v === "Ciemny" ? "dark" : v === "Jasny" ? "light" : systemDark ? "dark" : "light";
        root.dataset.t = theme;
        render();
        break;
      }
      case "intro-flip":
        state.introOn = !state.introOn;
        render();
        break;
      case "flip":
        el.classList.toggle("on");
        break;
      case "soon":
        toast("W prototypie ten widok jest tylko zaznaczony");
        break;
    }
  });

  app.addEventListener("input", event => {
    if (event.target.dataset.act === "title") state.draft.title = event.target.value;
  });

  window.addEventListener("message", event => {
    const m = event.data;
    if (!m || m.orbit !== "set") return;
    if (m.theme) {
      theme = m.theme;
      root.dataset.t = theme;
    }
    if (m.screen) {
      if (m.screen === "intro") introShown = false;
      go(m.screen);
    } else render();
  });

  window.addEventListener("hashchange", () => {
    const s = location.hash.slice(1);
    if (SCREENS.includes(s) && s !== state.screen) go(s);
  });

  render();
  if (state.sheet === "expense") app.querySelector(".sheet")?.classList.add("open", "instant");
})();
