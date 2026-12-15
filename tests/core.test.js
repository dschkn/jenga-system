import { test } from "node:test";
import assert from "node:assert/strict";
import {
  seed,
  view,
  apply,
  reconcile,
  modules,
  plus,
  today,
} from "../apps/api/domain.js";
const day = today("Europe/Moscow"),
  time = Date.parse(day + "T19:00Z");
function setup() {
  let s = seed(),
    get = (i) => s.users.find((u) => u.id === i);
  let run = (i, a, now = time) => {
    let n = structuredClone(s);
    apply(n, get(i), a, modules, now);
    reconcile(n, now);
    Object.assign(s, n);
  };
  let read = (i) => view(s, get(i), modules, time);
  return { s, run, read };
}
const mark = (id, held) => ({ op: "mark", id, held });
test("Q05–08 Q10 Q13 ledger, finalization and corrected reversal", () => {
  let { s, run, read } = setup();
  const first = () => read("anna").lessons.find((x) => x.id === "first");
  assert.equal(first().progress.number, 6);
  const close = { op: "close", teacher: "anna", date: day };
  assert.throws(() => run("anna", close));
  assert.throws(() => run("anna", mark("third", true)));
  run("anna", mark("first", true));
  run("anna", mark("first", true));
  assert.deepEqual(first().progress, {
    used: 6,
    total: 10,
    left: 4,
    number: 6,
  });
  assert.equal(
    read("owner").lessons.find((x) => x.id === "second").progress.number,
    7,
  );
  run("anna", mark("second", false));
  run("anna", close);
  run("anna", close);
  assert.equal(s.tasks.filter((t) => t.key === "miss:second").length, 1);
  assert.equal(first().locked, true);
  assert.throws(() => run("anna", mark("second", true)));
  assert.throws(() => run("admin", mark("first", false)));
  run("owner", { ...mark("first", false), reason: "Уточнение" });
  assert.equal(first().progress.used, 5);
  assert.equal(s.ledger.at(-1).units, -1);
  run("owner", { op: "reopen", reason: "Ошибка", teacher: "anna", date: day });
  run("anna", mark("second", true));
  assert.ok(s.tasks.find((t) => t.key === "miss:second").resolved);
});
test("Q09 group absence is independent", () => {
  let { s, run } = setup();
  assert.throws(() => run("leo", mark("class", true)));
  run("leo", { ...mark("class", true), marks: { s1: true, s2: false } });
  assert.equal(s.ledger.length, 5);
  assert.ok(!s.tasks.some((t) => t.key === "miss:class"));
});
test("Q10 expired, exhausted and foreign package exceptions", () => {
  for (let override of [
    { units: 5 },
    { until: plus(day, -1) },
    { student: "s1" },
  ]) {
    let { s, run } = setup();
    Object.assign(s.packages[0], override);
    run("anna", mark("first", true));
    assert.equal(s.ledger.length, 5);
    assert.ok(s.tasks.some((x) => x.key.startsWith("package:")));
  }
});
const lesson = {
  op: "lesson",
  title: "Тест",
  people: ["s0"],
  kind: "individual",
  teacher: "anna",
  date: plus(day, 1),
  time: "15:00",
  end: "16:00",
  room: "Studio",
};
test("Q04 Q11 adjacent allowed, conflicts blocked, reassignment, DST", () => {
  const { s, run, read } = setup();
  run("owner", lesson);
  const id = s.lessons.at(-1).id;
  for (let diff of [
    { teacher: "leo", room: "Other" },
    { people: ["s1"], room: "Other" },
    { teacher: "leo", people: ["s1"] },
  ]) {
    assert.throws(() => run("owner", { ...lesson, ...diff }), /Пересечение/);
  }
  run("owner", { ...lesson, id, teacher: "leo" });
  assert.ok(!read("anna").lessons.some((l) => l.id === id));
  run("owner", { op: "cancel", id });
  assert.ok(s.lessons.at(-1).cancelled);
  s.tz = "Europe/Berlin";
  for (let date of ["2027-03-28", "2027-10-31"])
    assert.throws(
      () => run("owner", { ...lesson, time: "02:30", date }),
      /время/,
    );
});
test("Q12 reservations and unavailable intervals", () => {
  let { s, run } = setup();
  let slot = {
    op: "slot",
    kind: "blocked",
    time: "15:00",
    end: "16:00",
    dates: [plus(day, 1), plus(day, 2)],
  };
  run("anna", slot);
  assert.equal(s.slots.length, 2);
  assert.throws(() => run("owner", lesson));
  assert.throws(() => run("anna", { ...slot, time: "14:30" }));
  run("anna", { op: "removeSlot", id: s.slots[0].id });
  run("anna", { ...slot, dates: [plus(day, 1)], kind: "trial" });
  assert.throws(() => run("owner", lesson));
  run("owner", { ...lesson, kind: "trial" });
});
test("Q15 scheduler catchup and deduplication", () => {
  const { s } = setup();
  s.groups[0].date = plus(day, 14);
  for (let i of [0, 7, 11, 13, 16]) {
    reconcile(s, time + 86400000 * i);
    reconcile(s, time + 86400000 * i);
    assert.equal(s.tasks.filter((t) => t.key.startsWith("groups")).length, 1);
  }
  assert.equal(s.tasks.filter((t) => t.key === "shift:anna" + day).length, 1);
  s.groups[0].date = plus(day, 30);
  reconcile(s, time);
  assert.ok(s.tasks.find((t) => t.key.startsWith("groups")).resolved);
});
test("Q16 event series edit, cancel, no ledger", () => {
  let { s, run } = setup();
  run("owner", { ...lesson, kind: "event", count: 3 });
  let id = s.lessons.at(-2).id;
  run("owner", {
    ...lesson,
    id,
    kind: "event",
    scope: "future",
    date: plus(day, 8),
    room: "B",
  });
  assert.equal(s.lessons.filter((l) => l.room === "B").length, 2);
  run("owner", { op: "cancel", id, scope: "all" });
  assert.equal(s.lessons.filter((l) => l.cancelled).length, 3);
  assert.equal(s.ledger.length, 5);
});
test("Q17 contracts immutable with archived dictionary and strict variables", () => {
  let { s, run } = setup(),
    a = {
      op: "contract",
      student: "s0",
      course: "course",
      date: day,
      template: "{client} {course}",
    };
  assert.throws(() => run("admin", { ...a, template: "{secret}" }));
  run("admin", a);
  run("owner", {
    op: "dictionary",
    id: "course",
    archived: true,
    name: "Новый",
  });
  assert.match(s.contracts.at(-1).text, /Немецкий/);
  assert.throws(() => run("admin", a));
});
test("Q03 Q22 teacher projection, permissions and module gates", () => {
  let { s, run, read } = setup(),
    t = read("anna");
  for (let key of [
    "payments",
    "packages",
    "ledger",
    "contracts",
    "groups",
    "leads",
    "tasks",
  ])
    assert.equal(t[key], undefined);
  assert.equal(t.students.length, 1);
  assert.equal(t.students[0].contact, undefined);
  for (let a of [
    lesson,
    mark("class", true),
    { op: "chat", teacher: "leo", text: "Hi" },
    { op: "group" },
    { op: "task" },
  ])
    assert.throws(() => run("anna", a));
  assert.throws(() =>
    apply(s, s.users[0], { op: "chat", teacher: "anna", text: "Hi" }, []),
  );
});
test("Q09 explicit group package debits per attending participant", () => {
  const { s, run } = setup();
  for (const student of ["s1", "s2"])
    run("admin", {
      op: "package",
      kind: "group",
      units: 3,
      student,
      date: day,
      until: plus(day, 30),
    });
  run("admin", {
    ...lesson,
    kind: "group",
    group: "g",
    teacher: "leo",
    links: s.packages.slice(1).map((p) => p.id),
  });
  let id = s.lessons.at(-1).id;
  run(
    "leo",
    { ...mark(id, true), marks: { s1: true, s2: false } },
    time + 86400000,
  );
  assert.equal(s.ledger.length, 6);
  assert.equal(s.ledger.at(-1).student, "s1");
});
test("Q11 same group blocks overlap despite changed roster, room and teacher", () => {
  const { s, run } = setup();
  run("admin", { ...lesson, kind: "group", group: "g" });
  s.groups[0].people = ["s0"];
  assert.throws(
    () =>
      run("admin", {
        ...lesson,
        kind: "group",
        group: "g",
        teacher: "leo",
        room: "B",
      }),
    /Пересечение/,
  );
});
test("Q15 escalating reminders, cooldown, snooze, overdue, low balance and catch-up", () => {
  const { s, run } = setup();
  s.groups[0].date = plus(day, 14);
  s.students[1].date = plus(day, -15);
  s.payments.push({
    id: "pay",
    date: plus(day, 1),
    amount: 200,
    student: "s0",
    stage: "Ожидается",
  });
  s.packages[0].units = 7;
  reconcile(s, time);
  const task = (k) => s.tasks.find((t) => t.key.startsWith(k) && !t.resolved);
  for (let k of [
    "payments",
    "students",
    "contracts",
    "low:",
    "leads",
    "groups",
  ])
    assert.ok(task(k));
  const id = task("groups").id;
  run("senior", {
    op: "move",
    id,
    assignee: "admin",
    stage: "Отложено",
    wake: plus(day, 2),
  });
  reconcile(s, time + 86400000);
  assert.equal(task("groups").stage, "Отложено");
  reconcile(s, time + 2 * 86400000);
  assert.equal(task("groups").stage, "В работе");
  assert.match(task("payments").title, /просрочено/);
  for (const n of [7, 3, 1]) {
    reconcile(s, time + (14 - n) * 86400000);
    assert.equal(task("groups").threshold, n);
    assert.equal(task("groups").id, id);
  }
  assert.equal(task("groups").priority, 3);
  run(
    "admin",
    { op: "payment", id: "pay", reason: "Подтверждено" },
    time + 13 * 86400000,
  );
  assert.ok(!task("payments"));
  run("senior", { op: "move", id, stage: "Готово" }, time + 13 * 86400000);
  reconcile(s, time + 18 * 86400000);
  assert.equal(task("groups").stage, "Готово");
  const copy = setup().s;
  copy.groups[0].date = plus(day, 4);
  reconcile(copy, time);
  reconcile(copy, time + 86400000, { cooldownHours: 48 });
  assert.equal(copy.tasks.find((t) => t.key.startsWith("groups")).priority, 1);
});
