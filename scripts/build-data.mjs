// 日本人MLB選手のStatcast指標を取得し docs/data.json を生成する
// 使い方: node scripts/build-data.mjs [season]
import { writeFile, readFile, mkdir } from "node:fs/promises";

const UA = { "User-Agent": "japan-statcast-personal-fan-site/1.0 (non-commercial)" };

// CSV パーサ(引用符対応)
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else if (c !== "\r") cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i]])));
}

async function get(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

const BAT = "pa,exit_velocity_avg,launch_angle_avg,barrel_batted_rate,hard_hit_percent,sweet_spot_percent,xba,xslg,xwoba,k_percent,bb_percent,sprint_speed";
const PIT = "p_formatted_ip,p_k_percent,p_bb_percent,exit_velocity_avg,barrel_batted_rate,hard_hit_percent,xba,xslg,xwoba,xera,p_era";

async function japanese(season) {
  const j = JSON.parse(await get(`https://statsapi.mlb.com/api/v1/sports/1/players?season=${season}`));
  const map = new Map();
  for (const p of j.people) {
    if (p.birthCountry === "Japan") {
      map.set(String(p.id), { name: p.fullName, team: p.currentTeam?.id, pos: p.primaryPosition?.abbreviation });
    }
  }
  return map;
}

// config/extra-players.json で指定した任意の選手(MLBAM ID)を追加
async function extras(map) {
  let ids = [];
  try { ids = (JSON.parse(await readFile("config/extra-players.json", "utf8")).ids || []).map(String); } catch {}
  const need = ids.filter((i) => !map.has(i));
  if (need.length) {
    const j = JSON.parse(await get(`https://statsapi.mlb.com/api/v1/people?personIds=${need.join(",")}&hydrate=currentTeam`));
    for (const p of j.people) map.set(String(p.id), { name: p.fullName, team: p.currentTeam?.id, pos: p.primaryPosition?.abbreviation, extra: true });
  }
}

async function teams(season) {
  const j = JSON.parse(await get(`https://statsapi.mlb.com/api/v1/teams?sportId=1&season=${season}`));
  return new Map(j.teams.map((t) => [t.id, t.abbreviation]));
}

async function leaderboard(type, season, cols) {
  const url = `https://baseballsavant.mlb.com/leaderboard/custom?year=${season}&type=${type}&filter=&min=1&selections=${cols}&chart=false&x=xba&y=xba&r=no&chartType=beeswarm&csv=true`;
  return parseCsv(await get(url));
}

async function build(season) {
  const [ids, tm] = await Promise.all([japanese(season), teams(season)]);
  await extras(ids);
  const out = { season, batters: [], pitchers: [] };
  for (const [type, key, cols] of [["batter", "batters", BAT], ["pitcher", "pitchers", PIT]]) {
    const rows = await leaderboard(type, season, cols);
    for (const r of rows) {
      const id = r.player_id;
      if (!ids.has(id)) continue;
      const info = ids.get(id);
      const [last, first] = (r["last_name, first_name"] || "").split(",").map((s) => s.trim());
      out[key].push({ ...r, id, name: first ? `${first} ${last}` : info.name, team: tm.get(info.team) || "", extra: !!info.extra, pos: info.pos || "" });
    }
  }
  return out;
}

let season = Number(process.argv[2]) || new Date().getFullYear();
let data = await build(season);
// シーズン前などでデータが無ければ前年にフォールバック
if (!data.batters.length && !data.pitchers.length && !process.argv[2]) {
  season -= 1;
  data = await build(season);
}
data.updated = new Date().toISOString();
await mkdir("docs", { recursive: true });
await writeFile("docs/data.json", JSON.stringify(data, null, 1));
console.log(`season=${season} batters=${data.batters.length} pitchers=${data.pitchers.length}`);
