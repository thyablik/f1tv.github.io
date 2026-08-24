const API_BASE = "https://api.jolpi.ca/ergast/f1";
const OPENF1_BASE = "https://api.openf1.org/v1";
const CACHE_PREFIX = "f1tv:";
const DEFAULT_TTL = 5 * 60 * 1000;

async function apiGet(path, ttl = DEFAULT_TTL) {
  const key = CACHE_PREFIX + path;
  const cached = readCache(key);
  if (cached && Date.now() - cached.ts < ttl) return cached.data;
  try {
    const res = await fetch(`${API_BASE}/${path}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    writeCache(key, json);
    return json;
  } catch (err) {
    if (cached) return cached.data;
    throw err;
  }
}

function readCache(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {}
}

/* ---------- Headshots (OpenF1) ---------- */

async function loadHeadshots() {
  const key = CACHE_PREFIX + "headshots";
  const cached = readCache(key);
  if (cached && Date.now() - cached.ts < 24 * 60 * 60 * 1000) return cached.data;
  try {
    const map = {};
    await mergeDrivers(`${OPENF1_BASE}/drivers?session_key=latest`, map);
    try {
      const year = new Date().getFullYear();
      const meetings = await (await fetch(`${OPENF1_BASE}/meetings?year=${year}`)).json();
      const now = Date.now();
      const lastPast = meetings
        .filter(m => new Date(m.date_start) < now)
        .sort((a, b) => new Date(b.date_start) - new Date(a.date_start))[0];
      if (lastPast) {
        const sessions = await (await fetch(
          `${OPENF1_BASE}/sessions?meeting_key=${lastPast.meeting_key}&session_name=Race`
        )).json();
        if (sessions[0]) {
          await mergeDrivers(`${OPENF1_BASE}/drivers?session_key=${sessions[0].session_key}`, map);
        }
      }
    } catch {}
    writeCache(key, map);
    return map;
  } catch {
    return cached ? cached.data : {};
  }
}

async function mergeDrivers(url, map) {
  const res = await fetch(url);
  if (!res.ok) return;
  const list = await res.json();
  for (const d of list) {
    if (d.name_acronym && d.headshot_url && !map[d.name_acronym]) {
      map[d.name_acronym] = d.headshot_url;
    }
  }
}

/* ---------- Normalized loaders ---------- */

async function loadSeason() {
  const json = await apiGet("current.json", 60 * 60 * 1000);
  const races = json.MRData.RaceTable.Races.map(r => ({
    round: +r.round,
    name: r.raceName,
    country: r.Circuit.Location.country,
    locality: r.Circuit.Location.locality,
    circuit: r.Circuit.circuitName,
    datetime: new Date(`${r.date}T${r.time || "15:00:00Z"}`),
  }));
  const now = new Date();
  return { season: json.MRData.RaceTable.season, races, past: races.filter(r => r.datetime < now), upcoming: races.filter(r => r.datetime >= now) };
}

async function loadDriverStandings() {
  const json = await apiGet("current/driverstandings.json");
  const list = json.MRData.StandingsTable.StandingsLists[0];
  if (!list) return [];
  return list.DriverStandings.map(s => ({
    pos: +s.position,
    points: +s.points,
    wins: +s.wins,
    id: s.Driver.driverId,
    code: s.Driver.code,
    name: `${s.Driver.givenName} ${s.Driver.familyName}`,
    num: s.Driver.permanentNumber,
    nationality: s.Driver.nationality,
    constructorId: s.Constructors[0]?.constructorId,
    constructorName: s.Constructors[0]?.name,
  }));
}

async function loadDriverResults(driverId) {
  const json = await apiGet(`current/drivers/${driverId}/results.json`);
  return (json.MRData.RaceTable.Races || []).map(r => {
    const res = r.Results[0];
    return {
      round: +r.round,
      name: r.raceName,
      date: r.date,
      pos: res.positionText,
      grid: +res.grid,
      status: res.status,
      points: +res.points,
      fastest: res.Fastest?.lap?.rank === "1",
    };
  });
}

async function loadDriverSprints(driverId) {
  const json = await apiGet(`current/drivers/${driverId}/sprint.json`);
  return (json.MRData.RaceTable.Races || []).map(r => {
    const res = r.SprintResults[0];
    return {
      round: +r.round,
      name: r.raceName,
      date: r.date,
      pos: res.positionText,
      points: +res.points,
    };
  });
}

async function loadDriverQuali(driverId) {
  const json = await apiGet(`current/drivers/${driverId}/qualifying.json`);
  return (json.MRData.RaceTable.Races || []).map(r => ({
    round: +r.round,
    name: r.raceName,
    pos: r.QualifyingResults[0].position,
  }));
}

async function loadConstructorStandings() {
  const json = await apiGet("current/constructorstandings.json");
  const list = json.MRData.StandingsTable.StandingsLists[0];
  if (!list) return [];
  return list.ConstructorStandings.map(s => ({
    pos: +s.position,
    points: +s.points,
    wins: +s.wins,
    id: s.Constructor.constructorId,
    name: s.Constructor.name,
    nationality: s.Constructor.nationality,
  }));
}

async function loadWinners() {
  const json = await apiGet("current/results/1.json?limit=40");
  return (json.MRData.RaceTable.Races || []).map(r => ({
    round: +r.round,
    name: r.raceName,
    date: r.date,
    winnerCode: r.Results[0].Driver.code,
    winnerName: `${r.Results[0].Driver.givenName} ${r.Results[0].Driver.familyName}`,
    constructorId: r.Results[0].Constructor.constructorId,
    constructorName: r.Results[0].Constructor.name,
  }));
}

async function loadPoles() {
  const json = await apiGet("current/qualifying/1.json?limit=40");
  return (json.MRData.RaceTable.Races || []).map(r => {
    const q = r.QualifyingResults[0];
    return {
      round: +r.round,
      name: r.raceName,
      date: r.date,
      driverCode: q.Driver.code,
      driverName: `${q.Driver.givenName} ${q.Driver.familyName}`,
      constructorId: q.Constructor.constructorId,
      constructorName: q.Constructor.name,
    };
  });
}

async function loadLastQuali() {
  const json = await apiGet("current/last/qualifying.json");
  const race = json.MRData.RaceTable.Races[0];
  if (!race) return null;
  return {
    round: +race.round,
    name: race.raceName,
    date: race.date,
    rows: race.QualifyingResults.map(q => ({
      pos: q.position,
      code: q.Driver.code,
      name: `${q.Driver.givenName} ${q.Driver.familyName}`,
      constructorId: q.Constructor.constructorId,
      constructorName: q.Constructor.name,
      time: q.Q3 || q.Q2 || q.Q1 || "—",
    })),
  };
}

async function loadSprintWinners() {
  const json = await apiGet("current/sprint/1.json?limit=30");
  return (json.MRData.RaceTable.Races || []).map(r => ({
    round: +r.round,
    name: r.raceName,
    winnerCode: r.SprintResults[0].Driver.code,
    winnerName: `${r.SprintResults[0].Driver.givenName} ${r.SprintResults[0].Driver.familyName}`,
    constructorId: r.SprintResults[0].Constructor.constructorId,
  }));
}

/* ---------- Metadata maps ---------- */

const F1_CDN = "https://media.formula1.com/image/upload/f_auto,c_limit,q_75,w_240/content/dam/fom-website/teams/2024";

const TEAM_META = {
  mclaren:      { color: "#FF8000", logo: `${F1_CDN}/mclaren` },
  ferrari:      { color: "#E8002D", logo: `${F1_CDN}/ferrari` },
  red_bull:     { color: "#3671C6", name: "Red Bull", logo: `${F1_CDN}/red-bull-racing` },
  mercedes:     { color: "#27F4D2", logo: `${F1_CDN}/mercedes` },
  aston_martin: { color: "#229971", name: "Aston Martin", logo: `${F1_CDN}/aston-martin` },
  alpine:       { color: "#0093CC", logo: `${F1_CDN}/alpine` },
  williams:     { color: "#64C4FF", logo: `${F1_CDN}/williams` },
  rb:           { color: "#6692FF", name: "Racing Bulls", logo: `${F1_CDN}/rb` },
  haas:         { color: "#B6BABD", logo: `${F1_CDN}/haas` },
  sauber:       { color: "#00E701", name: "Audi" },
  audi:         { color: "#00E701", name: "Audi" },
  cadillac:     { color: "#00A3E0" },
};

function teamColor(id) {
  return TEAM_META[id]?.color || "#5a6b82";
}
function teamDisplay(name, id) {
  return TEAM_META[id]?.name || name;
}

const FLAGS = {
  British: "gb", Dutch: "nl", Monegasque: "mc", Australian: "au", German: "de",
  Finnish: "fi", Spanish: "es", French: "fr", Thai: "th", Argentine: "ar",
  Argentinian: "ar", Mexican: "mx", Japanese: "jp", Chinese: "cn", American: "us",
  Brazilian: "br", Canadian: "ca", Italian: "it", "New Zealander": "nz",
  Danish: "dk", Swiss: "ch", Belgian: "be", Polish: "pl", Russian: "ru",
  Swedish: "se", Austrian: "at", Colombian: "co", Indonesian: "id",
  Venezuelan: "ve", Portuguese: "pt", Qatari: "qa", Hungarian: "hu", Irish: "ie",
  "South African": "za", Emirati: "ae", "Saudi Arabian": "sa",
};

function flag(nationality) {
  const cc = FLAGS[nationality] || "un";
  return `https://flagcdn.com/w20/${cc}.png`;
}
