// bun scripts/proto/serve.ts <dist> <port> [public]: static files with gzip and byte ranges, like GitHub Pages. PREFIX sets the folder it answers under.
import { join } from "node:path";
const [dir, port, pub] = process.argv.slice(2); const zipped = new Map<string, Uint8Array>();
Bun.serve({ port: Number(port), hostname: "127.0.0.1", async fetch(req) {
  let p = decodeURIComponent(new URL(req.url).pathname); const B = process.env.PREFIX ?? "/crt-portfolio/"; if (!p.startsWith(B)) { console.log("OUTSIDE", p); return new Response("no", { status: 404 }); }
  p = p.slice(B.length) || "index.html"; let f = Bun.file(join(dir, p)); if (pub && !(await f.exists())) f = Bun.file(join(pub, p)); if (!(await f.exists())) return new Response("no", { status: 404 });
  const h: Record<string,string> = { "content-type": f.type, "cache-control": "max-age=600", "accept-ranges": "bytes" };
  const r = req.headers.get("range")?.match(/bytes=(\d+)-(\d*)/);
  if (r) { const a = +r[1], b = r[2] ? +r[2] : f.size - 1; return new Response(f.slice(a, b + 1), { status: 206, headers: { ...h, "content-range": `bytes ${a}-${b}/${f.size}` } }); }
  if (/\.(js|css|html|json|svg|gltf|glb|bin)$/.test(p)) { if (!zipped.has(p)) zipped.set(p, Bun.gzipSync(new Uint8Array(await f.arrayBuffer()), { level: 6 })); return new Response(zipped.get(p), { headers: { ...h, "content-encoding": "gzip" } }); }
  return new Response(f, { headers: h }); } });
console.log("up", port);
