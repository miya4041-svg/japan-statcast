// 手元確認用の簡易サーバー: node scripts/serve.mjs  → http://localhost:8080
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const types = { ".html": "text/html; charset=utf-8", ".json": "application/json; charset=utf-8" };
createServer(async (req, res) => {
  const p = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
  try {
    const body = await readFile("docs" + decodeURIComponent(p));
    res.writeHead(200, { "Content-Type": types[p.slice(p.lastIndexOf("."))] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("Not found"); }
}).listen(8080, () => console.log("http://localhost:8080"));
