// Serve game/ locally so Ember Vault can be played and screenshotted.
// Usage: node serve.ts [port]   (default 8080)

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const gameDir = join(dirname(fileURLToPath(import.meta.url)), "game");
const port = Number(process.argv[2] || 8080);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, "");
  const file = join(gameDir, rel === "" || rel === "." ? "index.html" : rel);
  if (!file.startsWith(gameDir)) {
    res.writeHead(403).end("outside game/");
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});

server.listen(port, () => {
  console.log(`Ember Vault playing at http://localhost:${port}/ (game/ served statically)`);
});
