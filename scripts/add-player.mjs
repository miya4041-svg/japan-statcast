// 任意の選手を追加する: node scripts/add-player.mjs "Aaron Judge" [...]  または ID 数値
import { readFile, writeFile, mkdir } from "node:fs/promises";
const FILE = "config/extra-players.json";
let cfg = { ids: [] };
try { cfg = JSON.parse(await readFile(FILE, "utf8")); } catch {}
for (const arg of process.argv.slice(2)) {
  let id = /^\d+$/.test(arg) ? Number(arg) : null;
  if (!id) {
    const r = await (await fetch(`https://statsapi.mlb.com/api/v1/people/search?names=${encodeURIComponent(arg)}&sportIds=1`)).json();
    const p = r.people?.[0];
    if (!p) { console.log(`見つかりません: ${arg}`); continue; }
    id = p.id; console.log(`${arg} -> ${p.fullName} (${id})`);
  }
  if (!cfg.ids.includes(id)) cfg.ids.push(id);
}
await mkdir("config", { recursive: true });
await writeFile(FILE, JSON.stringify(cfg));
console.log("登録ID:", cfg.ids.join(", "));
