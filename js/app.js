const app = document.getElementById("app");
const leftbar = document.getElementById("leftbar");
const rightbar = document.getElementById("rightbar");
const topbarCenter = document.getElementById("topbar-center");
const searchInput = document.getElementById("search");
const searchDrop = document.getElementById("searchDrop");
const themeBtn = document.getElementById("themeBtn");
let state = {};

/* ---------- Theme ---------- */

function applyTheme(t) {
  document.body.classList.toggle("light", t === "light");
  themeBtn.textContent = t === "light" ? "🌙" : "☀️";
}
let theme = localStorage.getItem("f1tv:theme") || "dark";
applyTheme(theme);
themeBtn.addEventListener("click", () => {
  theme = theme === "light" ? "dark" : "light";
  localStorage.setItem("f1tv:theme", theme);
  applyTheme(theme);
});

/* ---------- Favorites ---------- */

function getFavs() {
  try {
    return JSON.parse(localStorage.getItem("f1tv:favs")) || { drivers: [], teams: [] };
  } catch {
    return { drivers: [], teams: [] };
  }
}
function isFav(type, id) {
  const f = getFavs();
  return (type === "driver" ? f.drivers : f.teams).includes(id);
}
function toggleFav(type, id) {
  const f = getFavs();
  const arr = type === "driver" ? f.drivers : f.teams;
  const i = arr.indexOf(id);
  i >= 0 ? arr.splice(i, 1) : arr.push(id);
  localStorage.setItem("f1tv:favs", JSON.stringify(f));
}
function starBtn(type, id) {
  const active = isFav(type, id);
  return `<button class="star ${active ? "active" : ""}" data-fav="${type}:${id}" title="В обрані">${active ? "★" : "☆"}</button>`;
}

/* ---------- Search ---------- */

function searchResults(q) {
  q = q.toLowerCase();
  if (q.length < 2) return { drivers: [], teams: [] };
  return {
    drivers: state.drivers.filter(d =>
      d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q)).slice(0, 6),
    teams: state.constructors.filter(c =>
      teamDisplay(c.name, c.id).toLowerCase().includes(q)).slice(0, 4),
  };
}

function renderSearchDrop() {
  const { drivers, teams } = searchResults(searchInput.value.trim());
  if (!drivers.length && !teams.length) { searchDrop.hidden = true; return; }
  searchDrop.innerHTML = `
    ${drivers.map(d => `
      <div class="sd-item" data-nav="#driver/${d.code}">
        ${driverPhoto(d)}<span class="sd-name">${d.name}</span>
        <span class="sd-sub">${teamDisplay(d.constructorName, d.constructorId)}</span>
      </div>`).join("")}
    ${teams.map(t => `
      <div class="sd-item" data-nav="#team/${t.id}">
        ${teamLogo(t.id, t.name)}<span class="sd-name">${teamDisplay(t.name, t.id)}</span>
        <span class="sd-sub">${t.points} очк.</span>
      </div>`).join("")}`;
  searchDrop.hidden = false;
}

searchInput.addEventListener("input", renderSearchDrop);
searchInput.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    const first = searchDrop.querySelector("[data-nav]");
    if (first) { location.hash = first.dataset.nav.slice(1); searchInput.blur(); }
  }
  if (e.key === "Escape") { searchDrop.hidden = true; searchInput.blur(); }
});
searchDrop.addEventListener("mousedown", e => {
  const item = e.target.closest("[data-nav]");
  if (item) { location.hash = item.dataset.nav.slice(1); searchInput.value = ""; searchDrop.hidden = true; }
});
document.addEventListener("click", e => {
  if (!e.target.closest(".search-wrap")) searchDrop.hidden = true;
});

/* ---------- Init & routing ---------- */

init();

async function init() {
  renderLoading();
  try {
    const [season, drivers, constructors, winners, photos, sprints] = await Promise.all([
      loadSeason(), loadDriverStandings(), loadConstructorStandings(), loadWinners(),
      loadHeadshots(), loadSprintWinners(),
    ]);
    state = { season, drivers, constructors, winners, photos, sprints };
    renderSidebars();
    renderTopbar();
    renderView(currentView());
  } catch (err) {
    renderError(err);
  }
}

function currentView() {
  return location.hash.replace("#", "") || "home";
}

window.addEventListener("hashchange", () => {
  setActiveTab();
  if (state.season) renderView(currentView());
});

document.addEventListener("click", e => {
  const tab = e.target.closest("[data-tt]");
  if (tab) {
    const wrap = tab.closest(".subtabs");
    wrap.querySelectorAll("[data-tt]").forEach(a => a.classList.toggle("active", a === tab));
    document.querySelectorAll("[data-tt-section]").forEach(s => {
      s.hidden = s.dataset.ttSection !== tab.dataset.tt;
    });
    return;
  }
  const star = e.target.closest("[data-fav]");
  if (star) {
    const [type, id] = star.dataset.fav.split(":");
    toggleFav(type, id);
    renderSidebars();
    renderView(currentView());
  }
});

function setActiveTab() {
  const view = currentView();
  const base = view.startsWith("team/") ? "teams" : view.startsWith("driver/") ? "drivers" : view;
  document.querySelectorAll("#tabs a").forEach(a => {
    a.classList.toggle("active", a.dataset.view === base);
  });
}

function renderView(view) {
  setActiveTab();
  if (view.startsWith("team/")) return renderTeamPage(view.slice(5));
  if (view.startsWith("driver/")) return renderDriverPage(view.slice(7));
  switch (view) {
    case "drivers":      return renderDrivers();
    case "constructors": return renderConstructors();
    case "teams":        return renderTeams();
    case "quali":        return renderQuali();
    case "schedule":     return renderSchedule();
    default:             return renderHome();
  }
}

/* ---------- Shared bits ---------- */

function flagImg(nationality) {
  return `<img class="flag" src="${flag(nationality)}" alt="" loading="lazy">`;
}
function fmtDate(d) {
  return d.toLocaleDateString("uk-UA", { day: "numeric", month: "long", year: "numeric" });
}
function fmtShort(d) {
  return d.toLocaleDateString("uk-UA", { day: "numeric", month: "short" });
}
function fmtShortISO(iso) {
  return fmtShort(new Date(iso + "T12:00:00"));
}
function natByCode(code) {
  const d = state.drivers.find(x => x.code === code);
  return d ? d.nationality : "";
}
function driverByCode(code) {
  return state.drivers.find(x => x.code === code);
}
function driverLink(d) {
  return `<a class="driver-link" href="#driver/${d.code}">${d.name}</a>`;
}

function teamLogo(id, name, cls = "team-logo") {
  const disp = teamDisplay(name, id);
  const mono = disp.split(/[\s-]+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const logo = TEAM_META[id]?.logo;
  if (!logo) {
    return `<span class="${cls} fallback" style="--c:${teamColor(id)}"><i>${mono}</i></span>`;
  }
  return `<span class="${cls}" style="--c:${teamColor(id)}"><i>${mono}</i><img src="${logo}" alt="${disp}" loading="lazy" onerror="this.remove()"></span>`;
}

function driverPhoto(d, cls = "avatar", big = false) {
  const src = state.photos?.[d.code];
  const initials = d.name.split(" ").map(w => w[0]).slice(0, 2).join("");
  const url = src && big ? src.replace("/1col/", "/6col/") : src;
  if (!url) {
    return `<span class="${cls} fallback" style="--c:${teamColor(d.constructorId)}"><i>${initials}</i></span>`;
  }
  return `<span class="${cls}" style="--c:${teamColor(d.constructorId)}"><i>${initials}</i><img src="${url}" alt="${d.name}" loading="lazy" onerror="this.remove()"></span>`;
}

const STATUS_UA = {
  "Finished": "Фініш", "Accident": "Аварія", "Collision": "Зіткнення",
  "Engine": "Двигун", "Gearbox": "Коробка передач", "Hydraulics": "Гідравліка",
  "Brakes": "Гальма", "Suspension": "Підвіска", "Wheel": "Колесо",
  "Overheating": "Перегрів", "Disqualified": "Дискваліфікація",
  "Withdrew": "Знявся", "Not classified": "Не класифіковано", "Retired": "Зійшов",
  "Spun off": "Вилетів з траси", "Illness": "Хвороба", "Electrical": "Електрика",
  "Power Unit": "Силова установка", "Damage": "Пошкодження", "Tyre": "Шини",
};
const POS_TEXT_UA = { R: "Сход", D: "ДСК", W: "Знявся", F: "НФ", N: "НК", E: "НД" };

function statusUA(s) {
  if (STATUS_UA[s]) return STATUS_UA[s];
  const m = s.match(/^\+(\d+) Lap/);
  if (m) return `Фініш +${m[1]} коло`;
  return s;
}
function posBadge(pos) {
  if (/^\d+$/.test(pos)) {
    const cls = pos === "1" ? "gold" : pos === "2" ? "silver" : pos === "3" ? "bronze" : +pos <= 10 ? "points" : "none";
    return `<span class="pos-badge ${cls}">P${pos}</span>`;
  }
  return `<span class="pos-badge dnf">${POS_TEXT_UA[pos] || pos}</span>`;
}

/* ---------- Topbar mini-bars ---------- */

function renderTopbar() {
  const next = state.season.upcoming[0];
  const last = state.winners[state.winners.length - 1];
  topbarCenter.innerHTML = `
    ${next ? `
    <a class="scorebar" href="#schedule">
      <span class="sb-time">${fmtShort(next.datetime)}</span>
      <span class="sb-main"><i class="sb-dot"></i>${next.name.replace(" GP", "")} GP</span>
      <span class="sb-right">R${next.round}</span>
    </a>` : ""}
    ${last ? `
    <a class="scorebar dim" href="#schedule">
      <span class="sb-time">підсумок</span>
      <span class="sb-main"><i class="sb-dot" style="background:${teamColor(last.constructorId)}"></i>${last.winnerName}</span>
      <span class="sb-right">${last.name.replace(" GP", "")}</span>
    </a>` : ""}`;
}

/* ---------- Sidebars ---------- */

function renderSidebars() {
  const topD = state.drivers.slice(0, 5);
  const topC = state.constructors.slice(0, 5);
  const upcoming = state.season.upcoming.slice(0, 6);
  const recent = [...state.winners].reverse().slice(0, 6);
  const favs = getFavs();

  leftbar.innerHTML = `
    ${(favs.drivers.length || favs.teams.length) ? `
    <div class="side-panel">
      <h3>Обрані</h3>
      <ol class="side-list">
        ${favs.drivers.map(code => {
          const d = driverByCode(code);
          return d ? `<li>${flagImg(d.nationality)}
            <a href="#driver/${d.code}" class="sl-name">${d.name.split(" ").pop()}</a>
            <span class="sl-pts">${d.points}</span></li>` : "";
        }).join("")}
        ${favs.teams.map(id => {
          const c = state.constructors.find(x => x.id === id);
          return c ? `<li><i class="team-dot" style="background:${teamColor(id)}"></i>
            <a href="#team/${c.id}" class="sl-name">${teamDisplay(c.name, c.id)}</a>
            <span class="sl-pts">${c.points}</span></li>` : "";
        }).join("")}
      </ol>
    </div>` : ""}
    <div class="side-panel">
      <h3>Пілоти · топ-5</h3>
      <ol class="side-list">
        ${topD.map(d => `<li>
          <span class="sl-pos">${d.pos}.</span>
          ${flagImg(d.nationality)}
          <a href="#driver/${d.code}" class="sl-name">${d.name.split(" ").pop()}</a>
          <span class="sl-pts">${d.points}</span>
        </li>`).join("")}
      </ol>
      <a class="side-btn" href="#drivers">Повний залік</a>
    </div>
    <div class="side-panel">
      <h3>Конструктори</h3>
      <ol class="side-list">
        ${topC.map(c => `<li>
          <span class="sl-pos">${c.pos}.</span>
          <i class="team-dot" style="background:${teamColor(c.id)}"></i>
          <a href="#team/${c.id}" class="sl-name">${teamDisplay(c.name, c.id)}</a>
          <span class="sl-pts">${c.points}</span>
        </li>`).join("")}
      </ol>
      <a class="side-btn" href="#constructors">Кубок конструкторів</a>
    </div>`;

  rightbar.innerHTML = `
    <div class="side-panel">
      <h3>Наступні перегони</h3>
      <ul class="side-list races">
        ${upcoming.map(r => `<li>
          <span class="race-date">${fmtShort(r.datetime)}</span>
          <a href="#schedule" class="sl-name">${r.name.replace(" GP", "")} <span class="gp-inline">GP</span></a>
          <span class="race-loc">${r.country}</span>
        </li>`).join("")}
      </ul>
    </div>
    <div class="side-panel">
      <h3>Результати</h3>
      <ul class="side-list races">
        ${recent.map(w => `<li>
          <span class="race-date">R${w.round}</span>
          <a href="#driver/${w.winnerCode}" class="sl-name">${flagImg(natByCode(w.winnerCode))} ${w.winnerName.split(" ").pop()}</a>
          <i class="team-dot" style="background:${teamColor(w.constructorId)}"></i>
        </li>`).join("")}
      </ul>
    </div>`;
}

/* ---------- HOME ---------- */

function renderHome() {
  const next = state.season.upcoming[0];
  const feed = [...state.winners].reverse();

  app.innerHTML = `
    ${next ? heroHTML(next) : ""}
    <h2 class="section">Результати гран-прі</h2>
    <div class="news-feed">
      ${feed.map((w, i) => `
        <a class="news-item" href="#driver/${w.winnerCode}">
          ${flagImg(natByCode(w.winnerCode))}
          <span class="news-title">
            ${i === 0 ? `<span class="news-tag">свіже</span>` : ""}
            <strong>${w.winnerName}</strong> перемагає на ${w.name.replace(" GP", "")} GP
            <span class="news-team"><i class="team-dot" style="background:${teamColor(w.constructorId)}"></i>${teamDisplay(w.constructorName, w.constructorId)}</span>
          </span>
          <span class="news-meta">R${w.round} · ${fmtShortISO(w.date)}</span>
        </a>`).join("")}
    </div>`;

  startCountdown(next);
}

function heroHTML(race) {
  return `
    <div class="hero">
      <div class="hero-label">Наступне гран-прі · раунд ${race.round} · сезон ${state.season.season}</div>
      <div class="hero-name">${race.name.replace(" GP", "")}<span class="gp">GP</span></div>
      <div class="hero-meta">${race.locality}, ${race.country} · ${race.circuit} · ${fmtDate(race.datetime)}</div>
      <div class="countdown" id="countdown"></div>
    </div>`;
}

function startCountdown(race) {
  const el = document.getElementById("countdown");
  if (!el || !race) return;
  const labels = { d: "дн", h: "год", m: "хв", s: "сек" };
  const timer = setInterval(() => {
    if (!document.getElementById("countdown")) { clearInterval(timer); return; }
    const diff = race.datetime - Date.now();
    if (diff <= 0) { el.innerHTML = `<span class="cd-box live">GO! GO! GO!</span>`; return; }
    const d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24,
          m = Math.floor(diff / 6e4) % 60, s = Math.floor(diff / 1e3) % 60;
    el.innerHTML = ["d", "h", "m", "s"].map(k =>
      `<span class="cd-box"><b>${String({ d, h, m, s }[k]).padStart(2, "0")}</b><small>${labels[k]}</small></span>`
    ).join("");
  }, 1000);
}

/* ---------- DRIVERS ---------- */

function renderDrivers() {
  app.innerHTML = `
    <h2 class="section">Чемпіонат пілотів · сезон ${state.season.season}</h2>
    <div class="panel"><table>
      <thead><tr><th></th><th>Пілот</th><th>Команда</th>
        <th class="num">Перемоги</th><th class="num">Очки</th></tr></thead>
      <tbody>${state.drivers.map(d => `
        <tr class="pos-${d.pos}">
          <td class="pos-cell">${d.pos}</td>
          <td><span class="avatar-cell">${driverPhoto(d)}<strong class="dnum" style="color:${teamColor(d.constructorId)}">${d.num ?? ""}</strong>
              ${flagImg(d.nationality)} ${driverLink(d)} <span class="badge">${d.code}</span></span></td>
          <td><a href="#team/${d.constructorId}"><i class="team-dot" style="background:${teamColor(d.constructorId)}"></i>${teamDisplay(d.constructorName, d.constructorId)}</a></td>
          <td class="num">${d.wins}</td>
          <td class="num pts"><strong>${d.points}</strong></td>
        </tr>`).join("")}</tbody>
    </table></div>`;
}

/* ---------- CONSTRUCTORS ---------- */

function renderConstructors() {
  app.innerHTML = `
    <h2 class="section">Кубок конструкторів · сезон ${state.season.season}</h2>
    <div class="panel"><table>
      <thead><tr><th></th><th>Команда</th><th class="num">Перемоги</th><th class="num">Очки</th></tr></thead>
      <tbody>${state.constructors.map(c => `
        <tr class="pos-${c.pos}">
          <td class="pos-cell">${c.pos}</td>
          <td><a class="team-link" href="#team/${c.id}">
            ${teamLogo(c.id, c.name)}<span class="team-dot" style="background:${teamColor(c.id)}"></span><strong>${teamDisplay(c.name, c.id)}</strong></a></td>
          <td class="num">${c.wins}</td>
          <td class="num pts"><strong>${c.points}</strong></td>
        </tr>`).join("")}</tbody>
    </table></div>`;
}

/* ---------- TEAMS LIST ---------- */

function renderTeams() {
  const byTeam = {};
  for (const c of state.constructors) byTeam[c.id] = { meta: c, drivers: [] };
  for (const d of state.drivers) (byTeam[d.constructorId]?.drivers || []).push(d);

  app.innerHTML = `
    <h2 class="section">Команди · сезон ${state.season.season}</h2>
    ${Object.entries(byTeam).sort((a, b) => a[1].meta.pos - b[1].meta.pos).map(([id, t]) => `
      <div class="panel team-card">
        <a class="team-header" href="#team/${id}">
          <div class="bar" style="background:${teamColor(id)}"></div>
          ${teamLogo(id, t.meta.name)}
          <div class="name" style="color:${teamColor(id)}">${teamDisplay(t.meta.name, id)}</div>
          <div class="sub">${t.meta.points} очк. · P${t.meta.pos}</div>
        </a>
        <div class="team-card-photos">
          ${t.drivers.map(d => `
            <a class="tcp-driver" href="#driver/${d.code}">
              ${driverPhoto(d, "avatar lg")}
              <span class="tcp-name">${d.name}</span>
              <span class="tcp-pts">${d.points} очк.</span>
            </a>`).join("")}
        </div>
      </div>`).join("")}`;
}

/* ---------- TEAM PAGE ---------- */

function renderTeamPage(id) {
  const c = state.constructors.find(x => x.id === id);
  if (!c) { renderHome(); return; }
  const roster = state.drivers.filter(d => d.constructorId === id);
  const wins = state.winners.filter(w => w.constructorId === id);
  const best = roster[0];
  const nat = roster[0]?.nationality || c.nationality;
  const color = teamColor(id);

  app.innerHTML = `
    <div class="team-banner" style="--c:${color}">
      <div class="tb-inner">
        ${roster.map(d => `
          <div class="tb-driver">
            ${driverPhoto(d, "avatar banner")}
            <span class="tb-code"><i class="team-dot" style="background:${color}"></i>${d.code}</span>
          </div>`).join("")}
      </div>
      <div class="tb-shade"></div>
    </div>

    <div class="panel team-title">
      ${teamLogo(id, c.name, "team-logo lg")}
      <div class="tt-main">
        <h1 style="color:${color}">${teamDisplay(c.name, id)}</h1>
        <span class="tt-sub">${flagImg(nat)} ${nat} · сезон ${state.season.season}</span>
      </div>
      ${starBtn("team", id)}
      <div class="tt-rank">
        <div><small>Кубок конструкторів</small><b>#${c.pos}</b></div>
        <div><small>Очки</small><b>${c.points}</b></div>
        <div><small>Перемоги</small><b>${c.wins}</b></div>
      </div>
    </div>

    <div class="subtabs">
      <a data-tt="info" class="active">Інфо</a>
      <a data-tt="roster">Ростер</a>
      <a data-tt="results">Результати</a>
    </div>

    <section data-tt-section="info">
      <div class="panel info-panel">
        <div class="info-row"><span>Повна назва</span><b>${c.name}</b></div>
        <div class="info-row"><span>Країна</span><b>${flagImg(nat)} ${nat}</b></div>
        <div class="info-row"><span>Місце в кубку конструкторів</span><b>#${c.pos}</b></div>
        <div class="info-row"><span>Очки</span><b>${c.points}</b></div>
        <div class="info-row"><span>Перемоги в сезоні</span><b>${c.wins}</b></div>
        <div class="info-row"><span>Найкращий пілот</span><b>${best ? `${flagImg(best.nationality)} ${driverLink(best)} · P${best.pos} (${best.points} очк.)` : "—"}</b></div>
      </div>
      <h2 class="section">Очки пілотів команди</h2>
      <div class="panel points-split">
        ${roster.map(d => `
          <div class="ps-row">
            <span class="ps-name">${d.name}</span>
            <div class="ps-bar"><i style="width:${c.points ? Math.round(d.points / c.points * 100) : 0}%;background:${color}"></i></div>
            <span class="ps-pts">${d.points}</span>
          </div>`).join("")}
      </div>
    </section>

    <section data-tt-section="roster" hidden>
      ${roster.map(d => `
        <div class="panel driver-card">
          ${driverPhoto(d, "avatar card")}
          <div class="dc-main">
            <span class="dc-num" style="color:${color}">#${d.num ?? "—"}</span>
            ${driverLink(d)}
            <span class="badge">${d.code}</span> ${flagImg(d.nationality)}
          </div>
          <div class="dc-stats">
            <div><small>Місце</small><b>P${d.pos}</b></div>
            <div><small>Очки</small><b>${d.points}</b></div>
            <div><small>Перемоги</small><b>${d.wins}</b></div>
          </div>
        </div>`).join("")}
    </section>

    <section data-tt-section="results" hidden>
      <h2 class="section">Перемоги команди</h2>
      ${wins.length ? `
      <div class="panel"><table>
        <thead><tr><th>Раунд</th><th>Гран-прі</th><th>Пілот</th><th>Дата</th></tr></thead>
        <tbody>${wins.map(w => `
          <tr>
            <td class="muted">R${w.round}</td>
            <td><strong>${w.name.replace(" GP", "")} <span class="gp-inline">GP</span></strong></td>
            <td>${flagImg(natByCode(w.winnerCode))} ${driverLink(driverByCode(w.winnerCode) || { code: w.winnerCode, name: w.winnerName })}</td>
            <td class="muted">${fmtShortISO(w.date)}</td>
          </tr>`).join("")}</tbody>
      </table></div>` : `<div class="panel empty-note">Перемог у сезоні поки немає.</div>`}
      <h2 class="section">Пілоти в чемпіонаті</h2>
      <div class="panel"><table>
        <thead><tr><th></th><th>Пілот</th><th class="num">Перемоги</th><th class="num">Очки</th></tr></thead>
        <tbody>${roster.map(d => `
          <tr class="pos-${d.pos}">
            <td class="pos-cell">${d.pos}</td>
            <td>${flagImg(d.nationality)} ${driverLink(d)}</td>
            <td class="num">${d.wins}</td>
            <td class="num pts"><strong>${d.points}</strong></td>
          </tr>`).join("")}</tbody>
      </table></div>
    </section>`;
}

/* ---------- DRIVER PAGE ---------- */

async function renderDriverPage(code) {
  const d = driverByCode(code);
  if (!d) return renderHome();
  const color = teamColor(d.constructorId);

  app.innerHTML = `<div class="loading">Завантажуємо результати ${d.name.split(" ").pop()}…</div>`;

  let results = [], sprints = [];
  try {
    [results, sprints] = await Promise.all([loadDriverResults(d.id), loadDriverSprints(d.id)]);
  } catch {}

  const podiums = results.filter(r => /^\d+$/.test(r.pos) && +r.pos <= 3).length;
  const finished = results.filter(r => /^\d+$/.test(r.pos)).map(r => +r.pos);
  const bestFinish = finished.length ? Math.min(...finished) : null;
  const grids = results.filter(r => r.grid > 0).map(r => r.grid);
  const bestGrid = grids.length ? Math.min(...grids) : null;
  const teammate = state.drivers.find(x => x.constructorId === d.constructorId && x.code !== d.code);
  const team = state.constructors.find(c => c.id === d.constructorId);

  app.innerHTML = `
    <div class="driver-banner" style="--c:${color}">
      ${driverPhoto(d, "avatar page", true)}
      <div class="db-info">
        <div class="db-num">${d.num ?? ""}</div>
        <h1>${d.name}</h1>
        <div class="db-meta">
          <span class="badge">${d.code}</span>
          ${flagImg(d.nationality)} ${d.nationality}
          ${team ? ` · <a href="#team/${team.id}"><i class="team-dot" style="background:${color}"></i>${teamDisplay(team.name, team.id)}</a>` : ""}
        </div>
      </div>
      ${starBtn("driver", d.code)}
      <div class="db-rank">
        <div><small>Чемпіонат</small><b>P${d.pos}</b></div>
        <div><small>Очки</small><b>${d.points}</b></div>
        <div><small>Перемоги</small><b>${d.wins}</b></div>
        <div><small>Подіуми</small><b>${podiums}</b></div>
      </div>
    </div>

    <div class="subtabs">
      <a data-tt="info" class="active">Інфо</a>
      <a data-tt="results">Результати</a>
    </div>

    <section data-tt-section="info">
      <div class="panel info-panel">
        <div class="info-row"><span>Команда</span><b>${team ? `<a href="#team/${team.id}"><i class="team-dot" style="background:${color}"></i>${teamDisplay(team.name, team.id)}</a> (P${team.pos}, ${team.points} очк.)` : "—"}</b></div>
        <div class="info-row"><span>Стартовий номер</span><b style="color:${color}">#${d.num ?? "—"}</b></div>
        <div class="info-row"><span>Громадянство</span><b>${flagImg(d.nationality)} ${d.nationality}</b></div>
        <div class="info-row"><span>Місце в чемпіонаті</span><b>P${d.pos}</b></div>
        <div class="info-row"><span>Найкращий фініш</span><b>${bestFinish ? `P${bestFinish}` : "—"}</b></div>
        <div class="info-row"><span>Найкраща кваліфікація</span><b>${bestGrid ? `P${bestGrid}` : "—"}</b></div>
        <div class="info-row"><span>Напарник</span><b>${teammate ? `${driverLink(teammate)} · ${teammate.points} очк. (${teammate.points > d.points ? "попереду" : teammate.points < d.points ? "позаду" : "рівний"} на ${Math.abs(teammate.points - d.points)})` : "—"}</b></div>
      </div>

      <h2 class="section">Порівняння пілотів</h2>
      <div class="panel h2h-panel">
        <div class="h2h-select">
          Порівняти:
          <select id="h2hSelect">
            ${state.drivers.filter(x => x.code !== d.code).map(x =>
              `<option value="${x.code}" ${teammate && x.code === teammate.code ? "selected" : ""}>${x.name}</option>`).join("")}
          </select>
        </div>
        <div id="h2hBody"><div class="loading small">Завантаження…</div></div>
      </div>
    </section>

    <section data-tt-section="results" hidden>
      <h2 class="section">Гран-прі</h2>
      ${results.length ? `
      <div class="panel"><table>
        <thead><tr><th>Раунд</th><th>Гран-прі</th><th class="num">Квал</th><th class="num">Фініш</th><th>Статус</th><th class="num">Очки</th></tr></thead>
        <tbody>${results.map(r => `
          <tr>
            <td class="muted">R${r.round}</td>
            <td><strong>${r.name.replace(" GP", "")} <span class="gp-inline">GP</span></strong>
                ${r.fastest ? `<span class="fl-dot" title="Швидке коло"></span>` : ""}</td>
            <td class="num muted">${r.grid > 0 ? "P" + r.grid : "PL"}</td>
            <td class="num">${posBadge(r.pos)}</td>
            <td class="muted">${/^\d+$/.test(r.pos) ? statusUA("Finished") : statusUA(r.status)}</td>
            <td class="num pts"><strong>${r.points}</strong></td>
          </tr>`).join("")}</tbody>
      </table></div>` : `<div class="panel empty-note">Результатів поки немає.</div>`}
      ${sprints.length ? `
      <h2 class="section">Спринти</h2>
      <div class="panel"><table>
        <thead><tr><th>Раунд</th><th>Гран-прі</th><th class="num">Фініш</th><th class="num">Очки</th></tr></thead>
        <tbody>${sprints.map(r => `
          <tr>
            <td class="muted">R${r.round}</td>
            <td><strong>${r.name.replace(" GP", "")} <span class="gp-inline">SPR</span></strong></td>
            <td class="num">${posBadge(r.pos)}</td>
            <td class="num pts"><strong>${r.points}</strong></td>
          </tr>`).join("")}</tbody>
      </table></div>` : ""}
    </section>`;

  const h2hSelect = document.getElementById("h2hSelect");
  const initial = teammate ? teammate.code : h2hSelect.value;
  loadH2H(d, results, initial);
  h2hSelect.addEventListener("change", () => loadH2H(d, results, h2hSelect.value));
}

async function loadH2H(me, myResults, otherCode) {
  const body = document.getElementById("h2hBody");
  if (!body) return;
  const other = driverByCode(otherCode);
  if (!other) return;
  body.innerHTML = `<div class="loading small">Завантаження…</div>`;

  const [otherResults, myQuali, otherQuali] = await Promise.all([
    loadDriverResults(other.id).catch(() => []),
    loadDriverQuali(me.id).catch(() => []),
    loadDriverQuali(other.id).catch(() => []),
  ]);

  const podiums = res => res.filter(r => /^\d+$/.test(r.pos) && +r.pos <= 3).length;
  const best = res => {
    const f = res.filter(r => /^\d+$/.test(r.pos)).map(r => +r.pos);
    return f.length ? Math.min(...f) : null;
  };
  const myBest = best(myResults), otherBest = best(otherResults);

  const otherResMap = new Map(otherResults.map(r => [r.round, r]));
  let finWins = 0, finTotal = 0;
  for (const mr of myResults) {
    const or = otherResMap.get(mr.round);
    if (!or || !/^\d+$/.test(mr.pos) || !/^\d+$/.test(or.pos)) continue;
    finTotal++;
    if (+mr.pos < +or.pos) finWins++;
  }
  const otherQMap = new Map(otherQuali.map(q => [q.round, +q.pos]));
  let qWins = 0, qTotal = 0;
  for (const q of myQuali) {
    const op = otherQMap.get(q.round);
    if (!op || !/^\d+$/.test(q.pos)) continue;
    qTotal++;
    if (+q.pos < op) qWins++;
  }

  const row = (label, a, b, aWins) => `
    <div class="h2h-row">
      <b class="${aWins === true ? "win" : ""}">${a}</b><span>${label}</span><b class="${aWins === false ? "win" : ""}">${b}</b>
    </div>`;

  body.innerHTML = `
    <div class="h2h-heads">
      <span class="h2h-name" style="color:${teamColor(me.constructorId)}">${me.name.split(" ").pop()}</span>
      <span class="h2h-vs">VS</span>
      <span class="h2h-name" style="color:${teamColor(other.constructorId)}">${other.name.split(" ").pop()}</span>
    </div>
    ${row("Очки", me.points, other.points, me.points > other.points ? true : me.points < other.points ? false : null)}
    ${row("Місце в чемпіонаті", "P" + me.pos, "P" + other.pos, me.pos < other.pos ? true : me.pos > other.pos ? false : null)}
    ${row("Перемоги", me.wins, other.wins, me.wins > other.wins ? true : me.wins < other.wins ? false : null)}
    ${row("Подіуми", podiums(myResults), podiums(otherResults), podiums(myResults) > podiums(otherResults) ? true : podiums(myResults) < podiums(otherResults) ? false : null)}
    ${row("Найкращий фініш", myBest ? "P" + myBest : "—", otherBest ? "P" + otherBest : "—",
      myBest && otherBest ? (myBest < otherBest ? true : myBest > otherBest ? false : null) : null)}
    <div class="h2h-row duel">
      <b class="${finWins > finTotal - finWins ? "win" : ""}">${finWins}</b>
      <span>Фініші один на одного <small>(${finTotal})</small></span>
      <b class="${finTotal - finWins > finWins ? "win" : ""}">${finTotal - finWins}</b>
    </div>
    <div class="h2h-row duel">
      <b class="${qWins > qTotal - qWins ? "win" : ""}">${qWins}</b>
      <span>Кваліфікації один на одного <small>(${qTotal})</small></span>
      <b class="${qTotal - qWins > qWins ? "win" : ""}">${qTotal - qWins}</b>
    </div>`;
}

/* ---------- QUALI ---------- */

async function renderQuali() {
  app.innerHTML = `<div class="loading">Завантажуємо кваліфікації…</div>`;
  let poles = [], last = null;
  try {
    [poles, last] = await Promise.all([loadPoles(), loadLastQuali()]);
  } catch (err) { renderError(err); return; }

  const poleCounts = {};
  for (const p of poles) poleCounts[p.driverCode] = (poleCounts[p.driverCode] || 0) + 1;
  const summary = Object.entries(poleCounts)
    .map(([code, n]) => ({ code, n, d: driverByCode(code) }))
    .sort((a, b) => b.n - a.n);

  app.innerHTML = `
    <h2 class="section">Поули сезону ${state.season.season}</h2>
    <div class="pole-chips">
      ${summary.map(s => `
        <a class="pole-chip" href="#driver/${s.code}" style="--c:${teamColor(s.d?.constructorId)}">
          <b>${s.n}</b><span>${s.d ? s.d.name.split(" ").pop() : s.code}</span>
        </a>`).join("")}
    </div>
    <div class="panel"><table>
      <thead><tr><th>Раунд</th><th>Гран-прі</th><th>Поул</th><th>Команда</th><th>Дата</th></tr></thead>
      <tbody>${poles.map(p => `
        <tr>
          <td class="muted">R${p.round}</td>
          <td><strong>${p.name.replace(" GP", "")} <span class="gp-inline">GP</span></strong></td>
          <td>${flagImg(natByCode(p.driverCode))} ${driverLink(driverByCode(p.driverCode) || { code: p.driverCode, name: p.driverName })}</td>
          <td><i class="team-dot" style="background:${teamColor(p.constructorId)}"></i>${teamDisplay(p.constructorName, p.constructorId)}</td>
          <td class="muted">${fmtShortISO(p.date)}</td>
        </tr>`).join("")}</tbody>
    </table></div>
    ${last ? `
    <h2 class="section">Кваліфікація попереднього ГП · ${last.name.replace(" GP", "")}</h2>
    <div class="panel"><table>
      <thead><tr><th></th><th>Пілот</th><th>Команда</th><th class="num">Час</th></tr></thead>
      <tbody>${last.rows.map(q => `
        <tr class="pos-${q.pos}">
          <td class="pos-cell">${q.pos}</td>
          <td>${flagImg(natByCode(q.code))} ${driverLink(driverByCode(q.code) || { code: q.code, name: q.name })}</td>
          <td><i class="team-dot" style="background:${teamColor(q.constructorId)}"></i>${teamDisplay(q.constructorName, q.constructorId)}</td>
          <td class="num pts"><strong>${q.time}</strong></td>
        </tr>`).join("")}</tbody>
    </table></div>` : ""}`;
}

/* ---------- SCHEDULE ---------- */

function renderSchedule() {
  const pastRounds = new Set(state.season.past.map(r => r.round));
  app.innerHTML = `
    <h2 class="section">Календар · сезон ${state.season.season}</h2>
    <div class="panel"><table>
      <thead><tr><th>Раунд</th><th>Гран-прі</th><th>Траса</th><th>Дата</th><th>Переможець</th><th>Спринт</th></tr></thead>
      <tbody>${state.season.races.map(r => {
        const win = state.winners.find(w => w.round === r.round);
        const spr = state.sprints.find(s => s.round === r.round);
        const done = pastRounds.has(r.round);
        return `<tr class="${done ? "" : "upcoming-row"}">
          <td class="muted">R${r.round}</td>
          <td><strong>${r.name.replace(" GP", "")} <span class="gp-inline">GP</span></strong></td>
          <td class="muted">${r.circuit}</td>
          <td class="muted">${fmtDate(r.datetime)}</td>
          <td>${win ? `<a href="#driver/${win.winnerCode}">${flagImg(natByCode(win.winnerCode))} ${win.winnerName}</a>` : (done ? "—" : `<span class="status-pill upcoming">попереду</span>`)}</td>
          <td>${spr ? `<a href="#driver/${spr.winnerCode}">${spr.winnerName.split(" ").pop()}</a>` : "—"}</td>
        </tr>`;
      }).join("")}</tbody>
    </table></div>`;
}

/* ---------- States ---------- */

function renderLoading() {
  app.innerHTML = `<div class="loading">Завантажуємо дані сезону… 🏎️</div>`;
}

function renderError(err) {
  app.innerHTML = `
    <div class="error-panel panel">
      <h3>Не вдалося завантажити дані з API</h3>
      <p class="muted">${err.message}. Перевір інтернет — кеш порожній або застарілий.</p>
      <button onclick="location.reload()">Повторити</button>
    </div>`;
}
