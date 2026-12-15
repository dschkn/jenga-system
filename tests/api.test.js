import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
const base = "http://127.0.0.1:3379",
  dir = mkdtempSync(tmpdir() + "/jenga-");
const env = {
  ...process.env,
  NODE_ENV: "test",
  PORT: "3379",
  DATA: dir + "/data",
};
let child;
async function start() {
  child = spawn(process.execPath, ["apps/api/server.js"], {
    env,
    stdio: "inherit",
  });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + "/health")).ok) return;
    } catch {}
    await wait(100);
  }
  throw Error("Server timeout");
}
async function stop() {
  if (child && child.exitCode === null) {
    child.kill();
    await once(child, "exit");
  }
}
function session(client) {
  let cookie = "";
  return async (op, body = {}, status = 200, origin = base) => {
    let r = await fetch(base + "/api", {
      method: "POST",
      headers: {
        cookie,
        origin,
        "x-client": client,
        "content-type": "application/json",
      },
      body: JSON.stringify({ op, key: crypto.randomUUID(), ...body }),
    });
    let v = await r.json();
    assert.equal(r.status, status, op + " " + v.error);
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return v;
  };
}
test("Q02–06 Q14 Q21 Q22 Q24 independent sessions, retry, restore", async (t) => {
  t.after(stop);
  await start();
  const crm = session("crm"),
    app = session("teacher"),
    other = session("teacher"),
    pass = "Jenga-demo-10";
  await crm("login", { email: "owner@example.test", password: pass });
  await app("login", { email: "anna@example.test", password: pass });
  await app("state", {}, 403, "https://invalid.test");
  let revision = (await crm("state")).revision;
  let account = {
    revision,
    name: "Новая",
    email: " NEW@example.test ",
    password: "Temporary-001",
    role: "teacher",
    key: "create",
  };
  await crm("account", { ...account, password: "bad" }, 422);
  await crm("account", account);
  await crm("account", account);
  let s = await crm("state");
  assert.equal(s.users.filter((u) => u.email === "new@example.test").length, 1);
  await crm("account", { ...account, key: "other", revision: s.revision }, 409);
  assert.equal(
    (
      await other("login", {
        email: "new@example.test",
        password: account.password,
      })
    ).temporary,
    true,
  );
  assert.equal((await other("state")).lessons, undefined);
  await other("password", { password: "replacement-100" });
  s = await other("state");
  assert.equal(s.lessons.length, 0);
  await other("mark", { id: "first", held: true, revision: s.revision }, 403);
  await other("account", { ...account, revision: s.revision }, 403);
  await other(
    "chat",
    { teacher: "anna", text: "Hi", revision: s.revision },
    403,
  );
  await crm("account", {
    ...account,
    id: s.me.id,
    key: "disable",
    revision: s.revision,
    disabled: true,
  });
  await other("state", {}, 401);
  s = await app("state");
  const msg = {
    teacher: "anna",
    text: "<script>test</script>",
    revision: s.revision,
    key: "chat",
  };
  await Promise.all([app("chat", msg), app("chat", msg)]);
  assert.equal(
    (await crm("state")).messages.filter((m) => m.text === msg.text).length,
    1,
  );
  s = await app("state");
  await crm("read", { teacher: "anna", revision: s.revision });
  let lesson = s.lessons.find((l) => l.id === "first");
  if (!lesson.ended) {
    await crm("lesson", {
      revision: s.revision,
      kind: "individual",
      people: ["s0"],
      date: new Date(Date.parse(s.today) - 86400000).toISOString().slice(0, 10),
      time: "15:00",
      end: "16:00",
      room: "A",
      teacher: "anna",
      title: "Yesterday",
    });
    s = await app("state");
    lesson = s.lessons.find((x) => x.title === "Yesterday");
  }
  let payload = {
    revision: s.revision,
    id: lesson.id,
    held: true,
    key: "debit",
  };
  let pair = await Promise.all([app("mark", payload), app("mark", payload)]);
  assert.equal(pair.filter((x) => x.duplicate).length, 1);
  await app("mark", { ...payload, key: "stale" }, 409);
  s = await crm("state");
  assert.equal(s.packages[0].used, 6);
  await crm(
    "lesson",
    {
      revision: s.revision,
      kind: "individual",
      people: ["s0"],
      date: s.today,
      time: "09:30",
      end: "10:30",
      room: "A",
      teacher: "anna",
      title: "Invalid",
    },
    409,
  );
  assert.ok(
    (await crm("state")).tasks.some((x) => x.key.startsWith("conflict:")),
  );
  await stop();
  cpSync(env.DATA, dir + "/copy", { recursive: true });
  env.DATA = dir + "/copy";
  await start();
  assert.equal((await crm("state")).packages[0].used, 6);
  assert.equal((await app("mark", payload)).duplicate, true);
  assert.ok((await crm("state")).reads.some((x) => x.teacher === "anna"));
  assert.equal(
    (await app("state")).messages.filter((m) => m.text === msg.text).length,
    1,
  );
  let admin = session("crm");
  await admin("login", { email: "admin@example.test", password: pass });
  assert.equal((await admin("state")).reads.length, 0);
  await app("logout");
  await app("state", {}, 401);
  await stop();
  const { PGlite } = await import("@electric-sql/pglite");
  let disk = new PGlite(env.DATA);
  await disk.query("UPDATE sessions SET expires=0");
  await disk.close();
  await start();
  await crm("state", {}, 401);
  await stop();
  const reset = spawnSync(
    process.execPath,
    ["apps/api/server.js", "--reset", "--empty", "--confirm-demo"],
    { env },
  );
  assert.equal(reset.status, 0);
  await start();
  await crm("login", { email: "owner@example.test", password: pass });
  assert.equal((await crm("state")).students.length, 0);
});
test("invalid live configuration refuses start", () => {
  const r = spawnSync(process.execPath, ["apps/api/server.js"], {
    env: { NODE_ENV: "production" },
  });
  assert.notEqual(r.status, 0);
});
