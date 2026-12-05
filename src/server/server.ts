// The server — a TypeScript port of the Go app's main.go.
// Node's built-in http only: no framework, no runtime
// dependencies. The API surface mirrors the Go original
// endpoint for endpoint, so the face cannot tell the two
// apart.

import * as http from "http";
import * as fs from "fs";
import * as path from "path";
import { Day, Exercise, Progress, Session } from "./model";
import { BuildSteps, WorkEntries } from "./steps";
import { Store } from "./store";

const PORT = parseInt(process.env.PORT || "8080", 10);
const DATA_DIR = process.env.DATA_DIR || "/data";
const STATIC_DIR = process.env.STATIC_DIR || path.join(__dirname, "..", "..", "static");
const SEED_FILE = process.env.SEED_FILE || path.join(__dirname, "..", "..", "data-seed", "seed-state.json");

const store = new Store(DATA_DIR, SEED_FILE);

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const outOfRange = () => new ApiError(400, "index out of range");

function writeJSON(res: http.ServerResponse, status: number, v: unknown): void {
  const body = JSON.stringify(v);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(body);
}
function writeError(res: http.ServerResponse, status: number, msg: string): void {
  writeJSON(res, status, { error: msg });
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > 4 << 20) {
        reject(new ApiError(400, "body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function decodeJSON<T>(req: http.IncomingMessage): Promise<T> {
  const raw = await readBody(req);
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new ApiError(400, "bad JSON");
  }
}

function newID(prefix: string): string {
  return `${prefix}-${Date.now()}${Math.floor(Math.random() * 1e6)}`;
}

// --- plan handlers -------------------------------------------------

function replacePlan(res: http.ServerResponse, raw: string): void {
  let plan: Day[];
  if (raw.trimStart().startsWith("[")) {
    plan = JSON.parse(raw) as Day[];
  } else {
    plan = (JSON.parse(raw) as { plan: Day[] }).plan;
  }
  if (!plan) plan = [];
  for (const d of plan) if (!d.exercises) d.exercises = [];
  store.update((st) => {
    st.plan = plan;
  });
  writeJSON(res, 200, store.getState().plan);
}

function dayIndex(raw: string): number {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) throw new ApiError(400, "bad day index");
  return n;
}

async function handleDay(req: http.IncomingMessage, res: http.ServerResponse, parts: string[]): Promise<void> {
  const di = dayIndex(parts[1]);
  const st = store.getState();
  // /api/days/{i}
  if (parts.length === 2) {
    if (req.method === "PUT") {
      const patch = await decodeJSON<{ title: string; focus: string }>(req);
      store.update((s) => {
        if (di < 0 || di >= s.plan.length) throw outOfRange();
        s.plan[di].title = patch.title;
        s.plan[di].focus = patch.focus;
      });
      writeJSON(res, 200, store.getState().plan);
      return;
    }
    if (req.method === "DELETE") {
      store.update((s) => {
        if (di < 0 || di >= s.plan.length) throw outOfRange();
        s.plan.splice(di, 1);
      });
      writeJSON(res, 200, store.getState().plan);
      return;
    }
    throw new ApiError(405, "method not allowed");
  }
  // /api/days/{i}/exercises[/{j}[/move]]
  if (parts[2] !== "exercises") throw new ApiError(404, "no such endpoint");
  if (parts.length === 3 && req.method === "POST") {
    const ex = await decodeJSON<Exercise>(req);
    if (!ex.id) ex.id = newID("ex");
    store.update((s) => {
      if (di < 0 || di >= s.plan.length) throw outOfRange();
      s.plan[di].exercises.push(ex);
    });
    writeJSON(res, 200, ex);
    return;
  }
  if (parts.length < 4) throw new ApiError(404, "no such endpoint");
  const ei = parseInt(parts[3], 10);
  if (Number.isNaN(ei)) throw new ApiError(400, "bad exercise index");
  void st;
  if (parts.length === 5 && parts[4] === "move" && req.method === "POST") {
    const body = await decodeJSON<{ dir: string }>(req);
    if (body.dir !== "up" && body.dir !== "down") {
      throw new ApiError(400, `dir must be "up" or "down"`);
    }
    store.update((s) => {
      if (di < 0 || di >= s.plan.length || ei < 0 || ei >= s.plan[di].exercises.length) throw outOfRange();
      const exs = s.plan[di].exercises;
      const swap = body.dir === "down" ? ei + 1 : ei - 1;
      if (swap < 0 || swap >= exs.length) throw outOfRange();
      [exs[ei], exs[swap]] = [exs[swap], exs[ei]];
    });
    writeJSON(res, 200, store.getState().plan);
    return;
  }
  if (parts.length === 4) {
    if (req.method === "PUT") {
      const ex = await decodeJSON<Exercise>(req);
      store.update((s) => {
        if (di < 0 || di >= s.plan.length || ei < 0 || ei >= s.plan[di].exercises.length) throw outOfRange();
        if (!ex.id) ex.id = s.plan[di].exercises[ei].id;
        s.plan[di].exercises[ei] = ex;
      });
      writeJSON(res, 200, ex);
      return;
    }
    if (req.method === "DELETE") {
      store.update((s) => {
        if (di < 0 || di >= s.plan.length || ei < 0 || ei >= s.plan[di].exercises.length) throw outOfRange();
        s.plan[di].exercises.splice(ei, 1);
      });
      writeJSON(res, 200, store.getState().plan);
      return;
    }
    throw new ApiError(405, "method not allowed");
  }
  throw new ApiError(404, "no such endpoint");
}

// --- API routing ---------------------------------------------------

async function handleAPI(req: http.IncomingMessage, res: http.ServerResponse, url: URL): Promise<void> {
  const parts = url.pathname.replace(/^\/api/, "").split("/").filter((p) => p !== "");
  const method = req.method || "GET";
  try {
    if (parts.length === 1 && parts[0] === "state" && method === "GET") {
      writeJSON(res, 200, store.getState());
      return;
    }
    if (parts.length === 1 && parts[0] === "plan" && method === "GET") {
      writeJSON(res, 200, store.getState().plan);
      return;
    }
    if (parts.length === 1 && parts[0] === "plan" && method === "PUT") {
      replacePlan(res, await readBody(req));
      return;
    }
    if (parts.length === 1 && parts[0] === "days" && method === "POST") {
      const day = await decodeJSON<Day>(req);
      if (!day.id) day.id = newID("day");
      if (!day.exercises) day.exercises = [];
      store.update((s) => {
        s.plan.push(day);
      });
      writeJSON(res, 201, day);
      return;
    }
    if (parts.length >= 2 && parts[0] === "days") {
      await handleDay(req, res, parts);
      return;
    }
    if (parts.length === 1 && parts[0] === "steps" && method === "GET") {
      const di = parseInt(url.searchParams.get("day") || "", 10);
      if (Number.isNaN(di)) throw new ApiError(400, "day query parameter required");
      const st = store.getState();
      if (di < 0 || di >= st.plan.length) throw new ApiError(400, "day out of range");
      writeJSON(res, 200, BuildSteps(st.plan[di]));
      return;
    }
    if (parts.length === 1 && parts[0] === "progress" && method === "POST") {
      const p = await decodeJSON<Progress>(req);
      if (!p.workSetsDone) p.workSetsDone = {};
      store.update((s) => {
        if (p.dayIndex < 0 || p.dayIndex >= s.plan.length) throw outOfRange();
        s.progress = p;
      });
      writeJSON(res, 200, p);
      return;
    }
    if (parts.length === 1 && parts[0] === "progress" && method === "DELETE") {
      store.update((s) => {
        s.progress = null;
      });
      writeJSON(res, 200, { cleared: true });
      return;
    }
    if (parts.length === 1 && parts[0] === "log" && method === "POST") {
      const r = await decodeJSON<{ dayIndex: number; durationSeconds?: number; startedAt?: number }>(req);
      const now = Math.floor(Date.now() / 1000);
      let duration = r.durationSeconds || 0;
      if (duration <= 0 && r.startedAt) duration = Math.max(0, now - r.startedAt);
      let session: Session | null = null;
      store.update((s) => {
        if (r.dayIndex < 0 || r.dayIndex >= s.plan.length) throw outOfRange();
        const day = s.plan[r.dayIndex];
        session = {
          id: newID("session"),
          date: new Date().toISOString(),
          dayIndex: r.dayIndex,
          dayTitle: day.title,
          durationSeconds: duration,
          entries: WorkEntries(day),
        };
        s.history.unshift(session);
        s.progress = null; // logging a workout clears the saved position
      });
      writeJSON(res, 200, session);
      return;
    }
    if (parts.length === 1 && parts[0] === "history" && method === "GET") {
      writeJSON(res, 200, store.getState().history);
      return;
    }
    if (parts.length === 2 && parts[0] === "history" && method === "DELETE") {
      const id = decodeURIComponent(parts[1]);
      store.update((s) => {
        const i = s.history.findIndex((x) => x.id === id);
        if (i < 0) throw outOfRange();
        s.history.splice(i, 1);
      });
      writeJSON(res, 200, store.getState().history);
      return;
    }
    throw new ApiError(404, "no such endpoint");
  } catch (e) {
    if (e instanceof ApiError) {
      writeError(res, e.status, e.message);
      return;
    }
    throw e;
  }
}

// --- static face ---------------------------------------------------

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

function serveFile(res: http.ServerResponse, file: string, cache = false): void {
  fs.readFile(file, (err, data) => {
    if (err) {
      writeError(res, 404, "not found");
      return;
    }
    const headers: Record<string, string> = {
      "Content-Type": MIME[path.extname(file)] || "application/octet-stream",
    };
    if (cache) headers["Cache-Control"] = "max-age=86400";
    res.writeHead(200, headers);
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  (async () => {
    try {
      if (url.pathname.startsWith("/api/")) {
        await handleAPI(req, res, url);
        return;
      }
      if (req.method !== "GET") {
        writeError(res, 405, "method not allowed");
        return;
      }
      if (url.pathname === "/" || url.pathname === "/index.html") {
        serveFile(res, path.join(STATIC_DIR, "index.html"));
        return;
      }
      if (url.pathname === "/app.js") {
        serveFile(res, path.join(STATIC_DIR, "app.js"));
        return;
      }
      if (url.pathname === "/logo-plate.webp" || url.pathname === "/apple-touch-icon.png" ||
          url.pathname === "/icon-192.png" || url.pathname === "/icon-512.png") {
        serveFile(res, path.join(STATIC_DIR, url.pathname.slice(1)), true);
        return;
      }
      if (url.pathname === "/favicon.ico" || url.pathname === "/favicon-32.png") {
        serveFile(res, path.join(STATIC_DIR, "favicon-32.png"), true);
        return;
      }
      if (url.pathname.startsWith("/photos/")) {
        // The form photos live in the data directory, on the
        // box — the app never reaches out to a CDN for them.
        // A fresh compose-up anywhere has no data photos yet,
        // so the bundled copies in the image answer instead:
        // the app works out of the box, and a photo dropped
        // into the data directory takes over when it appears.
        const name = path.basename(url.pathname);
        const own = path.join(DATA_DIR, "photos", name);
        if (fs.existsSync(own)) {
          serveFile(res, own, true);
        } else {
          serveFile(res, path.join(__dirname, "..", "..", "data-seed", "photos", name), true);
        }
        return;
      }
      writeError(res, 404, "not found");
    } catch (e) {
      writeError(res, 500, e instanceof Error ? e.message : "server error");
    }
  })();
});

server.listen(PORT, () => {
  console.log(`workout-ts: listening on :${PORT}, data in ${DATA_DIR}`);
});
