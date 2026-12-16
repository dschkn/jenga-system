import http from "node:http";
import fs from "node:fs";
import {
  randomBytes,
  randomUUID,
  createHash,
  timingSafeEqual,
  scryptSync,
} from "node:crypto";
import {
  seed,
  check,
  apply,
  str,
  view,
  reconcile,
  modules,
  conflictTask,
} from "./domain.js";
const env = process.env,
  live = env.NODE_ENV === "production",
  root = env.DATA || "data/demo",
  port = Number(env.PORT || 3300);
if (
  (env.NODE_ENV &&
    !["production", "demo", "test", "development"].includes(env.NODE_ENV)) ||
  (live &&
    (!env.DATABASE_URL ||
      !env.ORIGIN?.startsWith("https://") ||
      !env.SCHOOL ||
      !env.OWNER_EMAIL ||
      !env.OWNER_PASSWORD ||
      env.OWNER_PASSWORD.length < 16 ||
      env.OWNER_EMAIL.endsWith(".test"))) ||
  (!live && env.DATABASE_URL)
)
  throw Error("Invalid environment");
const features = modules.filter(
    (x) => !(env.DISABLE || "").split(",").includes(x),
  ),
  rules = JSON.parse(env.RULES || "{}");
const hash = (x) => createHash("sha256").update(x).digest("hex");
const digest = (password, salt = randomBytes(16).toString("hex")) =>
  salt + ":" + scryptSync(password, salt, 64).toString("hex");
const normalize = (x) => {
  let e = str(x, 180).toLowerCase();
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && (!live || !e.endsWith(".test")),
    "Некорректный адрес",
    422,
  );
  return e;
};
let db, tx;
if (live) {
  const { Pool } = await import("pg");
  db = new Pool({ connectionString: env.DATABASE_URL });
  tx = async (f) => {
    let c = await db.connect();
    try {
      await c.query("BEGIN");
      let v = await f(c);
      await c.query("COMMIT");
      return v;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  };
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  fs.mkdirSync(root, { recursive: true });
  db = new PGlite(root);
  tx = (f) => db.transaction(f);
}
const reset = process.argv.includes("--reset");
if (reset && (live || !process.argv.includes("--confirm-demo")))
  throw Error("Reset refused");
const migration = fs.readFileSync("db/001.sql", "utf8");
if (live) await db.query(migration);
else await db.exec(migration);
async function ledger(c, rows) {
  for (const e of rows)
    await c.query(
      "INSERT INTO ledger(id,lesson,student,package,units,reversal) VALUES($1,$2,$3,$4,$5,$6)",
      [e.id, e.lesson, e.student, e.package, e.units, e.reversal || null],
    );
}
await tx(async (c) => {
  if (reset)
    await c.query("TRUNCATE history,ledger,receipt,sessions,account,school");
  let row = (await c.query("SELECT mode FROM school")).rows[0];
  if (row) {
    if (row.mode !== (live ? "live" : "demo")) throw Error("Mode mismatch");
    return;
  }
  let s = seed(
    live || process.argv.includes("--empty"),
    env.TZ_SCHOOL || "Europe/Moscow",
  );
  for (const u of s.users) {
    u.email = normalize(live ? env.OWNER_EMAIL : u.id + "@example.test");
    await c.query("INSERT INTO account VALUES($1,$2,$3,false)", [
      u.id,
      u.email,
      digest(live ? env.OWNER_PASSWORD : "Jenga-demo-10"),
    ]);
  }
  reconcile(s, Date.now(), rules);
  await ledger(c, s.ledger);
  await c.query("INSERT INTO school VALUES(1,1,$1,$2)", [
    JSON.stringify(s),
    live ? "live" : "demo",
  ]);
});
if (reset || process.argv.includes("--seed")) {
  await (live ? db.end() : db.close());
  process.exit(0);
}
const limiter = new Map();
async function api(a, token, client, ip) {
  const now = Date.now();
  if (a.op === "login") {
    const recent = (limiter.get(ip) || []).filter((n) => now - n < 60000);
    check(recent.length < 25, "Слишком много попыток", 429);
    limiter.set(ip, [...recent, now]);
  }
  return tx(async (c) => {
    const q = async (sql, v = []) => (await c.query(sql, v)).rows[0];
    const { state: s, revision } = await q(
      "SELECT * FROM school WHERE id=1 FOR UPDATE",
    );
    const save = async (actor, op, next, reason = "") => {
      let changes = {};
      for (let k of Object.keys(s))
        if (JSON.stringify(s[k]) !== JSON.stringify(next[k]))
          changes[k] = [s[k], next[k]];
      if (!Object.keys(changes).length && !actor) return;
      await ledger(c, next.ledger.slice(s.ledger.length));
      if (op !== "password")
        await q("UPDATE school SET revision=revision+$2,state=$1", [
          JSON.stringify(next),
          ["chat", "read"].includes(op) ? 0 : 1,
        ]);
      await q(
        "INSERT INTO history(actor,action,reason,changes) VALUES($1,$2,$3,$4)",
        [actor, op, reason, JSON.stringify(changes)],
      );
    };
    if (a === timer) {
      let next = structuredClone(s);
      reconcile(next, now, rules);
      await save(null, "scheduler", next);
      await q("DELETE FROM sessions WHERE expires<$1", [now]);
      return;
    }
    if (a.op === "login") {
      let row = await q("SELECT * FROM account WHERE email=$1", [
        normalize(a.email),
      ]);
      const pass = str(a.password, 128),
        computed = digest(pass, row?.digest.split(":")[0]);
      let user = s.users.find((u) => u.id === row?.id);
      check(
        user &&
          !user.disabled &&
          timingSafeEqual(Buffer.from(row.digest), Buffer.from(computed)) &&
          (user.role === "teacher") === (client === "teacher"),
        "Проверьте адрес, пароль и выбранный кабинет",
        401,
      );
      let key = randomBytes(32).toString("hex");
      await q("INSERT INTO sessions VALUES($1,$2,$3)", [
        hash(key),
        user.id,
        now + 8 * 3600000,
      ]);
      limiter.delete(ip);
      return { key, temporary: row.temporary };
    }
    let session = await q(
      "SELECT a.* FROM sessions s JOIN account a ON a.id=s.uid WHERE s.token=$1 AND s.expires>$2",
      [hash(token), now],
    );
    let u = s.users.find((x) => x.id === session?.id);
    check(
      u && !u.disabled && (u.role === "teacher") === (client === "teacher"),
      "Войдите в систему",
      401,
    );
    if (a.op === "logout") {
      await q("DELETE FROM sessions WHERE token=$1", [hash(token)]);
      return { key: "" };
    }
    if (a.op === "password") {
      check(
        str(a.password, 128).length >= 10 &&
          digest(a.password, session.digest.split(":")[0]) !== session.digest,
        "Нужен новый пароль от 10 символов",
        422,
      );
      await q("UPDATE account SET temporary=false,digest=$1 WHERE id=$2", [
        digest(a.password),
        u.id,
      ]);
      await q("DELETE FROM sessions WHERE uid=$1 AND token<>$2", [
        u.id,
        hash(token),
      ]);
      await save(u.id, "password", s);
      return {};
    }
    if (session.temporary) return { temporary: true };
    if (a.op === "state")
      return { revision, demo: !live, ...view(s, u, features, now) };
    const key = str(a.key),
      fp = hash(
        JSON.stringify({ ...a, password: undefined, revision: undefined }),
      );
    let prior = await q("SELECT * FROM receipt WHERE uid=$1 AND request=$2", [
      u.id,
      key,
    ]);
    if (prior) {
      check(prior.fingerprint === fp, "Другой запрос с тем же ключом", 409);
      return { duplicate: true };
    }
    check(
      ["chat", "read"].includes(a.op) || revision === a.revision,
      "Данные изменились. Проверьте обновления и повторите",
      409,
    );
    let next = structuredClone(s);
    if (a.op === "account") {
      const old = next.users.find((x) => x.id === a.id);
      check(!a.id || old, "Нет профиля", 404);
      check(
        u.role === "owner" ||
          ((u.role === "admin" || u.role === "senior") &&
            a.role === "teacher" &&
            (!old || old.role === "teacher")),
      );
      check(
        ["teacher", "admin", "senior"].includes(a.role) &&
          (!old ||
            (old.role !== "owner" &&
              (old.role === "teacher") === (a.role === "teacher"))),
      );
      let id = old?.id || randomUUID(),
        email = normalize(a.email),
        name = str(a.name);
      check(
        !s.users.some((x) => x.email === email && x.id !== id),
        "Адрес уже занят",
        409,
      );
      if (!old || a.password) {
        check(str(a.password, 128).length >= 10, "Минимум 10 символов", 422);
        await q(
          "INSERT INTO account VALUES($1,$2,$3,true) ON CONFLICT(id) DO UPDATE SET email=$2,digest=$3,temporary=true",
          [id, email, digest(a.password)],
        );
      } else await q("UPDATE account SET email=$1 WHERE id=$2", [email, id]);
      const x = { name, id, email, role: a.role, disabled: !!a.disabled };
      if (old) {
        Object.assign(old, x);
        await q("DELETE FROM sessions WHERE uid=$1", [id]);
      } else next.users.push(x);
    } else {
      try {
        apply(next, u, a, features, now);
      } catch (e) {
        if (!e.conflict) throw e;
        next = structuredClone(s);
        conflictTask(next, e);
        await save(u.id, "conflict", next);
        return { error: e.message, status: 409 };
      }
    }
    reconcile(next, now, rules);
    await save(
      u.id,
      str(a.op),
      next,
      typeof a.reason === "string" ? a.reason.slice(0, 120) : "",
    );
    await q("INSERT INTO receipt VALUES($1,$2,$3)", [u.id, key, fp]);
    return { ok: true };
  });
}
const timer = {};
setInterval(
  () => api(timer).catch(() => console.error("scheduler error")),
  60000,
).unref();
const server = http.createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  );
  const send = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(obj));
  };
  try {
    if (req.url === "/health") {
      await db.query("SELECT 1");
      return send(200, { ok: true });
    }
    if (req.url !== "/api") {
      const pathname = req.url.split("?")[0];
      const legacy =
        ["/teacher", "/server"].includes(pathname) ||
        (live && pathname === "/");
      const route = /^\/(?:[a-z-]+|index\.html)?$/.test(pathname);
      const path = legacy
        ? "/server.html"
        : route && !live
          ? "/index.html"
          : pathname;
      const types = {
        html: "text/html",
        js: "text/javascript",
        css: "text/css",
        png: "image/png",
        jpg: "image/jpeg",
        woff2: "font/woff2",
        webmanifest: "application/manifest+json",
      };
      const ext = path.split(".").at(-1);
      const shared =
        /^\/(app\.(js|css)|jenga-icon\.png|tasks-nordic-forest\.jpg)$/.test(
          path,
        );
      const webAsset =
        /^\/(assets\/[a-zA-Z0-9_-]+\.(js|css|woff2)|manifest\.webmanifest)$/.test(
          path,
        );
      check(
        (legacy || shared || (!live && (route || webAsset))) &&
          fs.existsSync("dist" + path),
        "Нет страницы",
        404,
      );
      if (!legacy && !live)
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
        );
      res.setHeader("Content-Type", types[ext]);
      return res.end(fs.readFileSync("dist" + path));
    }
    check(
      req.method === "POST" &&
        req.headers["content-type"] === "application/json" &&
        req.headers.origin === (env.ORIGIN || "http://" + req.headers.host),
    );
    const client = req.headers["x-client"];
    check(["crm", "teacher"].includes(client));
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      check(body.length <= 32768, "Слишком большой запрос", 413);
    }
    const token =
      (req.headers.cookie || "")
        .split("; ")
        .find((x) => x.startsWith(client + "="))
        ?.split("=")[1] || "";
    let v = await api(
      JSON.parse(body),
      token,
      client,
      req.socket.remoteAddress,
    );
    if (Object.hasOwn(v, "key")) {
      res.setHeader(
        "Set-Cookie",
        client +
          "=" +
          v.key +
          "; HttpOnly; SameSite=Strict; Path=/api" +
          (env.ORIGIN?.startsWith("https:") ? "; Secure" : ""),
      );
      delete v.key;
    }
    send(v.status || 200, v);
  } catch (e) {
    send(e.status || 400, {
      error: e.status ? e.message : "Запрос не выполнен",
    });
  }
});
server.listen(port, env.HOST || "127.0.0.1", () => {
  const actual = server.address().port;
  console.log("Jenga", live ? "live" : "demo", actual);
  process.send?.({ ready: actual });
});
for (let signal of ["SIGINT", "SIGTERM", "disconnect"])
  process.on(signal, () =>
    server.close(async () => {
      await (live ? db.end() : db.close());
      process.exit();
    }),
  );
