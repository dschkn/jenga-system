import { randomUUID as uid } from "node:crypto";
export function check(ok, msg = "Нет доступа", status = 403) {
  if (!ok) throw Object.assign(new Error(msg), { status });
}
const valid = (ok, msg = "Проверьте поля") => check(ok, msg, 422);
export function str(v, n = 120) {
  valid(typeof v === "string" && v.trim() && v.length <= n);
  return v.trim();
}
const one = (xs, id) => {
  let x = xs.find((x) => x.id === id);
  check(x, "Запись не найдена", 404);
  return x;
};
const iso = (d) => new Date(d).toISOString().slice(0, 10);
export const plus = (date, n) => iso(Date.parse(date) + 86400000 * n);
export const today = (tz, now = Date.now()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: tz }).format(now);
function stamp(date, time, tz) {
  valid(
    /^\d{4}-\d\d-\d\d$/.test(date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
  );
  const raw = Date.parse(date + "T" + time + "Z");
  valid(Number.isFinite(raw) && iso(raw) === date);
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz,
    dateStyle: "short",
    timeStyle: "short",
  });
  const offsets = [-1, 1].map((n) => {
    let t = raw + n * 86400000;
    return Date.parse(fmt.format(t).replace(" ", "T") + "Z") - t;
  });
  const times = [...new Set(offsets)]
    .map((o) => raw - o)
    .filter((t) => fmt.format(t) === date + " " + time);
  valid(times.length === 1, "Несуществующее или неоднозначное время");
  return times[0];
}
export const modules = [
  "chat",
  "events",
  "contracts",
  "leads",
  "finance",
  "adminShifts",
];
export function seed(empty = false, tz = "Europe/Moscow") {
  const d = today(tz),
    users = [{ id: "owner", role: "owner", name: "Александра Лето" }];
  const s = {
    tz,
    name: process.env.SCHOOL || "Школа «Север»",
    users,
    students: [],
    lessons: [],
    slots: [],
    groups: [],
    tasks: [],
    messages: [],
    reads: [],
    closed: [],
    packages: [],
    ledger: [],
    contracts: [],
    dictionary: [],
    leads: [],
    payments: [],
    adminShifts: [],
  };
  if (empty) return s;
  users.push(
    { id: "senior", role: "senior", name: "Иван Зимин" },
    { id: "admin", role: "admin", name: "Ева Озёрная" },
    { id: "anna", role: "teacher", name: "Анна Ветрова" },
    { id: "leo", role: "teacher", name: "Лев Соснов" },
  );
  s.students = ["Мира Орлова", "Ян Мостов", "Лиза Рощина"].map((name, i) => ({
    name,
    id: "s" + i,
    contact: "student" + i + "@example.test",
  }));
  s.groups.push({
    id: "g",
    name: "Deutsch · A1",
    teacher: "leo",
    people: ["s1", "s2"],
    date: plus(d, 7),
    stage: "Набор",
  });
  s.packages.push({
    id: "p",
    student: "s0",
    units: 10,
    kind: "individual",
    date: plus(d, -90),
    until: plus(d, 90),
  });
  function lesson(
    id,
    date,
    time,
    teacher,
    kind,
    people,
    title,
    room = "Аудитория 1",
  ) {
    let end = String(+time.slice(0, 2) + 1).padStart(2, "0") + ":00";
    s.lessons.push({
      id,
      date,
      time,
      end,
      start: stamp(date, time, tz),
      finish: stamp(date, end, tz),
      teacher,
      kind,
      people,
      title,
      room,
      group: kind === "group" ? "g" : "",
      series: id,
    });
  }
  for (let i = 5; i; i--) {
    let date = plus(d, -i - 4),
      id = "old" + i;
    lesson(id, date, "10:00", "anna", "individual", ["s0"], "Немецкий · B1");
    Object.assign(s.lessons.at(-1), {
      held: true,
      marks: { s0: true },
      number: 6 - i,
    });
    s.ledger.push({ id, lesson: id, student: "s0", package: "p", units: 1 });
    s.closed.push({ teacher: "anna", date });
  }
  lesson("first", d, "09:00", "anna", "individual", ["s0"], "Немецкий · B1");
  lesson(
    "second",
    d,
    "12:00",
    "anna",
    "individual",
    ["s0"],
    "Разговорная практика",
  );
  lesson(
    "third",
    plus(d, 1),
    "14:00",
    "anna",
    "individual",
    ["s0"],
    "Немецкий · B1",
  );
  lesson(
    "class",
    d,
    "11:00",
    "leo",
    "group",
    ["s1", "s2"],
    "Deutsch · A1",
    "Аудитория 2",
  );
  lesson("open", plus(d, -3), "14:00", "leo", "trial", ["s2"], "Знакомство");
  lesson(
    "club",
    plus(d, 1),
    "17:00",
    "leo",
    "event",
    ["s1", "s2"],
    "Киноклуб · Berlin",
    "Большой зал",
  );
  s.messages.push({
    id: uid(),
    teacher: "anna",
    sender: "owner",
    text: "Анна, материалы для занятия уже в аудитории.",
    at: Date.now(),
  });
  s.leads.push({
    id: "lead",
    name: "Ника Полевая",
    contact: "nika@example.test",
    date: plus(d, -5),
    stage: "Новая",
  });
  s.dictionary.push({ id: "course", name: "Немецкий B1" });
  s.contracts.push({
    id: "c",
    student: "s0",
    course: "course",
    stage: "Черновик",
    text: "Мира Орлова — Немецкий B1, 10 занятий.",
    date: plus(d, 3),
  });
  return s;
}
const overlaps = (l, x) => l.start < x.finish && x.start < l.finish;
const active = (l) => !l.cancelled && l.kind !== "event";
const used = (s, p) =>
  s.ledger.reduce((a, e) => a + (e.package === p.id ? e.units : 0), 0);
const closed = (s, l) =>
  s.closed.some((x) => x.date === l.date && x.teacher === l.teacher);
function pack(s, l, i) {
  const link = l.links?.[i] || l.package;
  return s.packages
    .filter(
      (p) =>
        p.student === i &&
        p.kind === l.kind &&
        p.date <= l.date &&
        l.date <= p.until &&
        (!link || link === p.id) &&
        (l.kind === "individual" || link === p.id),
    )
    .sort((a, b) => a.until.localeCompare(b.until))
    .find((p) => used(s, p) < p.units);
}
function task(s, key, title, source, open = true) {
  let t = s.tasks.find((t) => t.key === key && !t.resolved);
  if (!open) {
    if (t) Object.assign(t, { resolved: true, stage: "Готово" });
    return;
  }
  if (!t)
    s.tasks.unshift({
      id: uid(),
      key,
      priority: /^(miss|shift|conflict|package):/.test(key) ? 4 : 1,
      title,
      source,
      stage: "Неразобранное",
      at: Date.now(),
    });
  else t.title = title;
}
export function reconcile(s, now = Date.now(), rules = {}) {
  const d = today(s.tz, now),
    work = new Date(d).getUTCDay() % 6 !== 0;
  for (const t of s.tasks)
    if (t.stage === "Отложено" && t.wake && t.wake <= d) {
      t.stage = t.assignee ? "В работе" : "Неразобранное";
      delete t.wake;
    }
  for (const l of s.lessons.filter(active)) {
    let name = one(s.users, l.teacher).name;
    task(
      s,
      "miss:" + l.id,
      "Не проведено · " +
        l.title +
        " · " +
        name +
        " · " +
        l.date +
        " " +
        l.time +
        " · " +
        l.people.map((i) => one(s.students, i).name).join(", ") +
        " " +
        (l.reason || ""),
      l.id,
      l.held === false,
    );
    if (l.date < d && (work || closed(s, l)))
      task(
        s,
        "shift:" + l.teacher + l.date,
        "Смена не закрыта · " + name + " · " + l.date,
        l.id,
        !closed(s, l),
      );
  }
  for (const [kind, rows, days, caption] of [
    ["groups", s.groups, 14, "Старт группы"],
    ["contracts", s.contracts, 7, "Подписание"],
    ["payments", s.payments, 7, "Оплата"],
    ["leads", s.leads, -3, "Нет контакта"],
    ["students", s.students, -14, "Связаться"],
  ]) {
    for (const x of rows) {
      const delta = (Date.parse(x.date) - Date.parse(d)) / 86400000;
      const key = kind + x.id + x.date;
      for (const old of s.tasks.filter(
        (t) => t.source === x.id && t.key?.startsWith(kind) && t.key !== key,
      ))
        task(s, old.key, "", "", false);
      const steps = rules[kind] ?? (days < 0 ? [days] : [days, 7, 3, 1, 0]);
      const step = steps.filter((v) => delta <= v).sort((a, b) => a - b)[0];
      task(
        s,
        key,
        caption +
          " · " +
          (x.name || s.students.find((a) => a.id === x.student)?.name || "") +
          " · " +
          x.date +
          (delta < 0 ? " · просрочено" : " · " + delta + " дн."),
        x.id,
        step !== undefined &&
          !["Подписан", "Архив", "Клиент", "Идёт", "Оплачено"].includes(
            x.stage,
          ),
      );
      const pending = s.tasks.find((t) => t.key === key && !t.resolved);
      if (pending) {
        const level = delta < 0 || step <= 1 ? 3 : step <= 3 ? 2 : 1;
        pending.threshold = step;
        if (
          !pending.lastEscalation ||
          (level > pending.priority &&
            now - pending.lastEscalation >=
              (rules.cooldownHours ?? 0) * 3600000)
        ) {
          pending.priority = level;
          pending.lastEscalation = now;
        }
      }
    }
  }
  for (const p of s.packages)
    task(
      s,
      "low:" + p.id,
      "Осталось занятий · " +
        (p.units - used(s, p)) +
        " · " +
        one(s.students, p.student).name,
      p.student,
      p.units - used(s, p) <= (rules.low ?? 2) && p.until >= d,
    );
}
export function view(s, u, features, now = Date.now()) {
  let teacher = u.role === "teacher";
  let lessons = s.lessons
    .filter(
      (l) =>
        (!teacher || l.teacher === u.id) &&
        (l.kind !== "event" || features.includes("events")),
    )
    .sort((a, b) => a.start - b.start);
  let result = {
    ...s,
    users: s.users.map(({ id, name, role, disabled, email }) => ({
      id,
      name,
      role,
      disabled,
      email,
    })),
    packages: s.packages.map((p) => ({ ...p, used: used(s, p) })),
  };
  if (teacher)
    result = {
      tz: s.tz,
      name: s.name,
      users: [u],
      students: s.students
        .filter((x) => lessons.some((l) => l.people.includes(x.id)))
        .map(({ id, name }) => ({ id, name })),
      slots: s.slots.filter((x) => x.teacher === u.id),
      closed: s.closed.filter((x) => x.teacher === u.id),
    };
  result.lessons = lessons.map((l) => {
    let x = {
      ...l,
      locked: closed(s, l),
      ended: l.finish <= now,
      started: l.start <= now,
    };
    if (teacher) {
      delete x.reason;
      delete x.package;
      delete x.links;
    }
    if (l.kind === "individual" && !l.cancelled) {
      let i = l.people[0],
        entry = s.ledger.find(
          (e) =>
            e.lesson === l.id &&
            e.units === 1 &&
            !s.ledger.some((v) => v.reversal === e.id),
        );
      let p = entry ? one(s.packages, entry.package) : pack(s, l, i);
      if (p) {
        let count = used(s, p),
          planned = s.lessons.filter(
            (a) =>
              active(a) &&
              a.held === undefined &&
              a.start <= l.start &&
              a.people.includes(i) &&
              pack(s, a, i)?.id === p.id,
          ).length;
        x.progress = {
          used: count,
          total: p.units,
          left: p.units - count,
          number: l.number ?? (l.held === undefined ? count + planned : null),
        };
      }
    }
    return x;
  });
  result.messages = features.includes("chat")
    ? s.messages
        .filter((m) => !teacher || m.teacher === u.id)
        .map((m) => ({ ...m, author: one(s.users, m.sender).name }))
    : [];
  result.reads = s.reads.filter((r) => r.user === u.id);
  for (const mod of ["contracts", "leads", "adminShifts"])
    if (!features.includes(mod)) delete result[mod];
  if (!features.includes("finance")) delete result.payments;
  if (!teacher) {
    const hidden = ["contracts", "leads", "payments"].filter((k) => !result[k]);
    result.tasks = s.tasks.filter(
      (t) => !hidden.some((k) => s[k].some((x) => x.id === t.source)),
    );
  }
  return { ...result, me: u, features, today: today(s.tz, now) };
}
export function apply(s, u, a, features, now = Date.now()) {
  const { op, id } = a,
    admin = u.role !== "teacher",
    owner = u.role === "owner",
    senior = owner || u.role === "senior";
  const d = today(s.tz, now),
    teacher = (i) => {
      let t = one(s.users, i);
      valid(t.role === "teacher" && !t.disabled);
      return t;
    };
  const self = (i) => {
    teacher(i);
    check(admin || i === u.id);
  };
  const people = (ids) => {
    valid(
      Array.isArray(ids) && ids.length > 0 && ids.length === new Set(ids).size,
    );
    ids.forEach((i) => one(s.students, i));
    return ids;
  };
  const need = (m) => check(features.includes(m));
  if (op === "chat" || op === "read") {
    need("chat");
    self(a.teacher);
    if (op === "chat")
      s.messages.push({
        id: uid(),
        sender: u.id,
        teacher: a.teacher,
        text: str(a.text, 2000),
        at: now,
      });
    else {
      s.reads = s.reads.filter(
        (r) => r.user !== u.id || r.teacher !== a.teacher,
      );
      s.reads.push({ user: u.id, teacher: a.teacher, at: now });
    }
    return;
  }
  if (op === "slot" || op === "removeSlot") {
    check(!admin);
    if (op === "removeSlot") {
      let x = one(s.slots, id);
      check(x.teacher === u.id && x.start > now);
      s.slots = s.slots.filter((y) => y !== x);
      return;
    }
    valid(
      ["trial", "blocked"].includes(a.kind) &&
        Array.isArray(a.dates) &&
        a.dates.length <= 31 &&
        a.dates.length,
    );
    for (let date of a.dates) {
      let l = {
        id: uid(),
        date,
        time: a.time,
        end: a.end,
        teacher: u.id,
        kind: a.kind,
        start: stamp(date, a.time, s.tz),
        finish: stamp(date, a.end, s.tz),
      };
      valid(l.start > now && l.start < l.finish);
      check(
        ![...s.slots, ...s.lessons].some(
          (x) => !x.cancelled && x.teacher === u.id && overlaps(l, x),
        ),
        "Пересечение. Согласуйте с администратором",
        409,
      );
      s.slots.push(l);
    }
    return;
  }
  if (op === "close" || op === "reopen") {
    self(a.teacher);
    if (op === "reopen") {
      check(senior);
      str(a.reason);
      s.closed = s.closed.filter(
        (x) => x.teacher !== a.teacher || x.date !== a.date,
      );
      return;
    }
    if (closed(s, a)) return;
    let list = s.lessons.filter(
      (l) => active(l) && l.date === a.date && l.teacher === a.teacher,
    );
    valid(
      list.length && list.every((l) => l.finish <= now && l.held !== undefined),
      "Остались незавершённые или неотмеченные занятия",
    );
    s.closed.push({ teacher: a.teacher, date: a.date, at: now });
    return;
  }
  if (op === "mark") {
    const l = one(s.lessons, id);
    self(l.teacher);
    if (admin) str(a.reason);
    check(admin || !closed(s, l));
    valid(
      active(l) && l.finish <= now && typeof a.held === "boolean",
      "Занятие ещё не завершено или отменено",
    );
    const marks = {};
    for (const i of l.people) {
      const present = l.kind === "group" && a.held ? a.marks?.[i] : a.held;
      valid(typeof present === "boolean", "Отметьте всех учеников");
      marks[i] = present;
      let e = s.ledger.find(
        (e) =>
          e.lesson === id &&
          e.student === i &&
          e.units === 1 &&
          !s.ledger.some((v) => v.reversal === e.id),
      );
      const charge =
        present || !!(admin && a.charge === true && l.kind === "individual");
      if (e && !charge) {
        s.ledger.push({ ...e, id: uid(), units: -1, reversal: e.id });
        delete l.number;
      }
      let missing = false;
      if (
        charge &&
        !e &&
        (l.kind === "individual" ||
          (l.kind === "group" &&
            (l.links?.[i] ||
              (l.package && one(s.packages, l.package).student === i))))
      ) {
        const p = pack(s, l, i);
        if (p) {
          l.number = used(s, p) + 1;
          s.ledger.push({
            id: uid(),
            student: i,
            lesson: id,
            package: p.id,
            units: 1,
          });
        } else missing = true;
      }
      task(
        s,
        "package:" + id + i,
        "Проверить пакет · " + one(s.students, i).name,
        id,
        missing,
      );
    }
    Object.assign(l, {
      held: a.held,
      marks,
      reason: a.reason ? str(a.reason) : "",
    });
    return;
  }
  check(admin);
  if (op === "lesson" || op === "cancel") {
    const old = id ? one(s.lessons, id) : null;
    if (old?.kind === "event" || a.kind === "event") need("events");
    if (old)
      valid(
        !old.cancelled && old.start > now && old.held === undefined,
        "Изменять можно только будущие занятия",
      );
    let list =
      old && ["future", "all"].includes(a.scope)
        ? s.lessons.filter(
            (x) =>
              x.series === old.series &&
              x.start > now &&
              !x.cancelled &&
              x.held === undefined &&
              (a.scope === "all" || x.start >= old.start),
          )
        : [old];
    if (op === "cancel") {
      valid(old);
      for (let l of list) l.cancelled = true;
      return;
    }
    const kind = a.kind;
    valid(
      ["group", "individual", "trial", "event"].includes(kind) &&
        (!old || old.kind === kind),
    );
    teacher(a.teacher);
    let group = kind === "group" ? one(s.groups, a.group) : null;
    let ids = people(group?.people || a.people);
    valid(group || kind === "event" || ids.length === 1);
    if (a.package) {
      let p = one(s.packages, a.package);
      valid(ids.includes(p.student) && p.kind === kind);
    }
    const links = {};
    if (kind === "group")
      for (const id of a.links || []) {
        let p = one(s.packages, id);
        valid(
          p.kind === kind && ids.includes(p.student) && !links[p.student],
          "Проверьте привязки пакетов",
        );
        links[p.student] = p.id;
      }
    stamp(a.date, a.time, s.tz);
    const count = old ? list.length : Number(a.count || 1),
      series = old?.series || uid();
    valid(Number.isInteger(count) && count > 0 && count <= 52);
    s.lessons = s.lessons.filter((x) => !list.includes(x));
    for (let i = 0; i < count; i++) {
      let date = plus(
        a.date,
        old
          ? (Date.parse(list[i].date) - Date.parse(old.date)) / 86400000
          : 7 * i,
      );
      let l = {
        id: list[i]?.id || uid(),
        series,
        date,
        time: a.time,
        end: a.end,
        start: stamp(date, a.time, s.tz),
        finish: stamp(date, a.end, s.tz),
        title: str(a.title),
        kind,
        people: ids,
        group: group?.id || "",
        teacher: a.teacher,
        room: str(a.room),
        package: a.package || "",
        links,
      };
      valid(
        l.finish > l.start && !closed(s, l) && (!old || l.start > now),
        "Проверьте время и смену",
      );
      let conflict =
        s.lessons.find(
          (x) =>
            !x.cancelled &&
            overlaps(l, x) &&
            (x.teacher === l.teacher ||
              x.room.toLowerCase() === l.room.toLowerCase() ||
              x.people.some((i) => ids.includes(i)) ||
              (group && x.group === l.group)),
        ) ||
        s.slots.find(
          (x) =>
            x.teacher === l.teacher &&
            overlaps(l, x) &&
            !(kind === "trial" && x.kind === "trial"),
        );
      if (conflict)
        throw Object.assign(
          new Error("Пересечение расписания · " + date + " " + l.time),
          { status: 409, conflict: conflict.id },
        );
      s.lessons.push(l);
    }
    return;
  }
  if (op === "task") {
    s.tasks.unshift({
      id: uid(),
      title: str(a.title, 500),
      stage: "Неразобранное",
      at: now,
    });
    return;
  }
  if (op === "move") {
    let t = one(s.tasks, id);
    check(!t.resolved);
    valid(
      ["Неразобранное", "В работе", "Отложено", "Готово"].includes(a.stage),
    );
    if (a.assignee !== undefined) {
      check(senior);
      if (a.assignee) valid(one(s.users, a.assignee).role !== "teacher");
      t.assignee = a.assignee;
    }
    if (a.stage === "Отложено") {
      const wake = a.wake || plus(d, 1);
      stamp(wake, "12:00", s.tz);
      valid(wake > d, "Выберите будущую дату");
      t.wake = wake;
    } else delete t.wake;
    t.stage = a.stage;
    s.tasks = s.tasks.filter((x) => x !== t);
    s.tasks.splice(
      Math.max(
        0,
        s.tasks.findIndex((x) => x.id === a.before),
      ),
      0,
      t,
    );
    return;
  }
  if (["student", "lead", "group", "dictionary", "adminShift"].includes(op)) {
    let k = op === "dictionary" ? op : op + "s";
    if (op === "lead" || op === "adminShift") need(k);
    if (op === "dictionary") check(senior);
    let x = id ? one(s[k], id) : { id: uid() };
    if (!id) s[k].push(x);
    if (op === "adminShift") {
      valid(one(s.users, a.user).role !== "teacher");
      let start = stamp(a.date, a.time, s.tz),
        finish = stamp(a.date, a.end, s.tz);
      valid(
        start < finish &&
          !s[k].some(
            (y) =>
              y !== x && y.user === a.user && overlaps(y, { start, finish }),
          ),
      );
      Object.assign(x, {
        user: a.user,
        date: a.date,
        time: a.time,
        end: a.end,
        start,
        finish,
      });
      return;
    }
    x.name = str(a.name);
    if (op === "dictionary") x.archived = !!a.archived;
    if (op === "student" || op === "lead") {
      x.contact = str(a.contact).toLowerCase();
      valid(
        !s[k].some((y) => y !== x && y.contact === x.contact),
        "Такой контакт уже существует",
      );
      if (a.contacted || (!id && op === "lead")) x.date = d;
      if (op === "lead") {
        valid(["Новая", "В работе", "Клиент", "Архив"].includes(a.stage));
        valid(x.stage !== "Клиент");
        x.stage = str(a.stage);
        if (a.stage === "Клиент") {
          valid(
            !s.students.some((y) => y.contact === x.contact),
            "Клиент уже существует",
          );
          s.students.push({ ...x, id: uid(), stage: "Активен" });
        }
      } else x.skills = str(a.skills || "—");
    }
    if (op === "group") {
      valid(["Набор", "Идёт", "Архив"].includes(a.stage));
      teacher(a.teacher);
      stamp(a.date, "12:00", s.tz);
      Object.assign(x, {
        date: a.date,
        people: people(a.people),
        teacher: a.teacher,
        stage: str(a.stage),
      });
    }
    return;
  }
  if (op === "package") {
    one(s.students, a.student);
    valid(
      Number.isInteger(+a.units) &&
        +a.units > 0 &&
        +a.units <= 999 &&
        ["individual", "group"].includes(a.kind),
    );
    valid(stamp(a.date, "00:00", s.tz) <= stamp(a.until, "00:00", s.tz));
    s.packages.push({
      id: uid(),
      student: a.student,
      units: +a.units,
      date: a.date,
      until: a.until,
      kind: a.kind,
    });
    return;
  }
  if (op === "payment") {
    need("finance");
    if (id) {
      let p = one(s.payments, id);
      str(a.reason);
      p.stage = "Оплачено";
      return;
    }
    one(s.students, a.student);
    stamp(a.date, "12:00", s.tz);
    valid(Number.isSafeInteger(+a.amount) && +a.amount > 0);
    s.payments.push({
      id: uid(),
      student: a.student,
      amount: +a.amount,
      date: a.date,
      stage: "Ожидается",
    });
    return;
  }
  if (op === "contract") {
    need("contracts");
    if (id) {
      let x = one(s.contracts, id);
      valid(
        {
          Черновик: ["Отправлен", "Архив"],
          Отправлен: ["Подписан", "Архив"],
          Подписан: ["Архив"],
        }[x.stage]?.includes(a.stage),
      );
      x.stage = a.stage;
      return;
    }
    let client = one(s.students, a.student),
      course = one(s.dictionary, a.course);
    valid(!course.archived);
    stamp(a.date, "12:00", s.tz);
    let template = str(a.template, 5000),
      vars = {
        client: client.name,
        course: course.name,
        date: a.date,
        school: s.name,
      };
    let text = template.replace(/\{([^{}]*)\}/g, (_, k) => {
      valid(Object.hasOwn(vars, k), "Неизвестное поле " + k);
      return vars[k];
    });
    s.contracts.push({
      id: uid(),
      student: a.student,
      course: a.course,
      date: a.date,
      template,
      text,
      stage: "Черновик",
    });
    return;
  }
  check(false);
}
export function conflictTask(s, e) {
  task(s, "conflict:" + e.conflict + e.message, e.message, e.conflict);
}
