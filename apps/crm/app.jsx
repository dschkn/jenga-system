import React, { useState as state, useEffect as effect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  MessageSquare,
  Inbox,
  Phone,
  GraduationCap,
  UsersRound,
  CheckSquare,
  BookOpen,
  Calendar,
  CalendarClock,
  PartyPopper,
  FileText,
  Shield,
  LogOut,
  ChevronRight,
  ChevronLeft,
  Plus,
  X,
  Menu,
  Send,
  ArrowUpRight,
  Layers,
  Clock,
} from "lucide-react";
import { mobile, Shift } from "../teacher/mobile";
import { scheduleAcademicHours } from "../../packages/groupSchedule";
import "./app.css";
const crm = [
  ["Главное", LayoutDashboard],
  ["Расписание", Calendar],
  ["Задачи", CheckSquare],
  ["Чаты", MessageSquare, "chat"],
  ["Заявки", FileText, "leads"],
  ["Клиенты", GraduationCap],
  ["Группы", UsersRound],
  ["Мероприятия", PartyPopper, "events"],
  ["Преподаватели", BookOpen],
  ["Смены админов", CalendarClock, "adminShifts"],
  ["Администраторы", UsersRound],
  ["Права доступа", Shield],
  ["Справочники", Layers],
  ["Договоры", FileText, "contracts"],
  ["Звонки", Phone],
  ["Входящие", Inbox],
];
const teacher = location.pathname === "/teacher",
  client = teacher ? "teacher" : "crm";
const days = (d, n) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
const nice = (d) =>
  new Date(d + "T12:00Z").toLocaleDateString("ru", {
    day: "numeric",
    month: "long",
    weekday: "short",
    timeZone: "UTC",
  });
const kinds = {
  individual: "Индивидуальное",
  trial: "Пробное",
  group: "Группа",
  event: "Мероприятие",
  blocked: "Недоступен",
};
const roles = {
  owner: "Владелец",
  senior: "Старший администратор",
  admin: "Администратор",
  teacher: "Преподаватель",
};
const columns = ["Неразобранное", "В работе", "Отложено", "Готово"];
const logo = (
  <strong className="logo">
    <img src="/jenga-icon.png" alt="" />
    Jenga
  </strong>
);
const asOptions = (xs) => Object.fromEntries(xs.map((x) => [x.id, x.name]));
const values = (f) => {
  let data = new FormData(f);
  return {
    ...Object.fromEntries(data),
    ...(f.elements.namedItem("people")
      ? { people: data.getAll("people") }
      : {}),
  };
};
function Field({
  label,
  name,
  type = "text",
  v,
  options,
  optional = false,
  ...props
}) {
  let attr = { name, defaultValue: v, required: !optional, ...props };
  return (
    <label>
      {label}
      {options ? (
        <select {...attr}>
          {Object.entries(options).map(([k, x]) => (
            <option key={k} value={k}>
              {x}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea {...attr} />
      ) : (
        <input type={type} {...attr} />
      )}
    </label>
  );
}
async function request(data) {
  const r = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Client": client },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(12000),
  });
  const v = await r.json();
  if (!r.ok) throw Object.assign(Error(v.error), { status: r.status });
  return v;
}
function App() {
  const [preview, Preview] = state(""),
    [s, set] = state(null),
    [page, P] = state(teacher ? "Расписание" : "Главное"),
    [date, D] = state(""),
    [modal, M] = state(null),
    [err, E] = state(""),
    [busy, B] = state(false),
    [menu, N] = state(false),
    [thread, T] = state(""),
    [search, S] = state(""),
    [retry, R] = state(null),
    [notice, H] = state("");
  const lock = useRef(false),
    seq = useRef(0),
    due = useRef(),
    dialog = useRef();
  const go = (p) => {
    P(p);
    N(false);
    S("");
    M(null);
    window.scrollTo(0, 0);
  };
  const open = (op, x = {}) => {
    Preview("");
    M({ op, x, revision: s.revision });
    E("");
  };
  async function refresh() {
    if (lock.current) return;
    const n = ++seq.current;
    try {
      let v = await request({ op: "state" });
      if (seq.current !== n) return;
      set((old) =>
        v.revision &&
        old?.revision === v.revision &&
        old?.today === v.today &&
        old.messages.length === v.messages.length &&
        JSON.stringify(old.reads) === JSON.stringify(v.reads) &&
        old.lessons.every(
          (l, i) =>
            l.started === v.lessons[i]?.started &&
            l.ended === v.lessons[i]?.ended,
        )
          ? old
          : v,
      );
      D((d) => d || v.today);
      E((x) => (x === "Нет связи с сервером" && !retry ? "" : x));
    } catch (e) {
      if (n !== seq.current) return;
      if (e.status === 401) {
        set(false);
        M(null);
        R(null);
      } else E("Нет связи с сервером");
    }
  }
  effect(() => {
    refresh();
    let i = setInterval(() => {
      if (!document.hidden) refresh();
    }, 2000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(i);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  effect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  async function send(a, then) {
    if (lock.current) return;
    lock.current = true;
    seq.current++;
    B(true);
    E("");
    R(null);
    let data = {
      key:
        crypto.randomUUID?.() ||
        Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
      revision: modal?.revision ?? s?.revision,
      ...a,
    };
    try {
      let v = await request(data);
      if (v.temporary) {
        set({ temporary: true });
        M(null);
      } else if (a.op === "logout") {
        set(false);
        D("");
        T("");
        go(teacher ? "Расписание" : "Главное");
      } else {
        M(null);
        then?.();
        if (!["login", "read"].includes(a.op)) {
          H("Сохранено");
          clearTimeout(due.current);
          due.current = setTimeout(() => H(""), 1500);
        }
      }
    } catch (e) {
      E(e.status ? e.message : "Сохранение не подтверждено");
      if (!e.status && !a.password) R({ data, then });
      if (e.status === 409 && e.message.startsWith("Данные изменились"))
        M(null);
    } finally {
      lock.current = false;
      B(false);
      await refresh();
    }
  }
  const error = err && (
    <div role="alert">
      {err}{" "}
      {retry && (
        <button onClick={() => send(retry.data, retry.then)}>Повторить</button>
      )}
      <button
        aria-label="Скрыть"
        onClick={() => {
          R(null);
          E("");
        }}
      >
        <X />
      </button>
    </div>
  );
  if (!s || s.temporary)
    return (
      <div className="login">
        <section>
          {logo}
          <small>
            {teacher ? "КАБИНЕТ ПРЕПОДАВАТЕЛЯ" : "УПРАВЛЕНИЕ ШКОЛОЙ"}
          </small>
          <h1>{s?.temporary ? "Смените пароль" : "Вход в систему"}</h1>
          {s === null ? (
            "Подключение…"
          ) : (
            <form
              key={String(s?.temporary)}
              onSubmit={(e) => {
                e.preventDefault();
                send({
                  op: s?.temporary ? "password" : "login",
                  ...values(e.target),
                });
              }}
            >
              {!s?.temporary && (
                <Field name="email" label="Электронная почта" type="email" />
              )}
              <Field
                name="password"
                label={
                  s?.temporary ? "Новый пароль · от 10 символов" : "Пароль"
                }
                type="password"
              />
              <button className="primary" disabled={busy}>
                {s?.temporary ? "Сохранить" : "Войти"}
              </button>
            </form>
          )}
          {error}
          {!s?.temporary && (
            <a href={teacher ? "/server" : "/teacher"}>
              {teacher ? "CRM" : "Кабинет преподавателя"} <ArrowUpRight />
            </a>
          )}
        </section>
      </div>
    );
  const { me, users, students, lessons, features, today } = s,
    has = (k) => features.includes(k),
    staff = users.filter((x) => x.role !== "teacher"),
    teachers = users.filter((x) => x.role === "teacher"),
    available = teachers.filter((x) => !x.disabled),
    team = asOptions(available),
    names = asOptions([...users, ...students]),
    senior = ["senior", "owner"].includes(me.role);
  const nav = (teacher ? mobile : crm).filter(
    ([n, _, k]) => (!k || has(k)) && (n !== "Чаты" || has("chat")),
  );
  const chatId = teacher ? me.id : thread || teachers[0]?.id;
  const unread = (i) =>
    s.messages.filter(
      (m) =>
        m.teacher === i &&
        m.sender !== me.id &&
        m.at > (s.reads.find((x) => x.teacher === i)?.at || 0),
    ).length;
  const chat = (i) => {
    T(i);
    go("Чаты");
    if (unread(i)) send({ op: "read", teacher: i });
  };
  const scheduled = lessons.filter((l) => l.date === date);
  const fmt = (t) =>
    new Date(t).toLocaleString("ru", {
      timeZone: s.tz,
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  const options = (xs) => Object.fromEntries(xs.map((x) => [x, x]));
  const btn = (label, op, x) => (
    <button onClick={() => open(op, x)}>{label}</button>
  );
  const add = (op, title = "Добавить", x) => (
    <button className="primary" onClick={() => open(op, x)}>
      <Plus />
      {title}
    </button>
  );
  const logout = (
    <button aria-label="Выйти" onClick={() => send({ op: "logout" })}>
      <LogOut /> Выйти
    </button>
  );
  function composer() {
    return (
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.target;
          send({ op: "chat", teacher: chatId, ...values(f) }, () => f.reset());
        }}
      >
        <input
          required
          name="text"
          maxLength="2000"
          aria-label="Сообщение"
          placeholder={teacher ? "Написать администрации" : "Сообщение…"}
        />
        <button disabled={busy} className="primary" aria-label="Отправить">
          <Send />
        </button>
      </form>
    );
  }
  function jump(x) {
    let l = lessons.find((l) => l.id === x.source);
    if (l) {
      D(l.date);
      go("Расписание");
      open("detail", l);
    } else {
      for (let [k, n] of [
        ["students", "Клиенты"],
        ["groups", "Группы"],
        ["leads", "Заявки"],
        ["contracts", "Договоры"],
        ["payments", "Клиенты"],
      ]) {
        let obj = s[k]?.find((z) => z.id === x.source);
        if (obj) {
          go(n);
          S(obj.name || names[obj.student] || "");
          return;
        }
      }
      open("move", x);
    }
  }
  function task(x, board = false) {
    return (
      <article
        data-task={x.id}
        key={x.id}
        draggable={board && !x.resolved}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", x.id)}
        onDrop={(e) => {
          if (board) {
            e.stopPropagation();
            drop(e, x.stage, x.id);
          }
        }}
      >
        <button className="plain grow" onClick={() => jump(x)}>
          <i className={x.key ? "hot" : ""} />
          {x.wake ? "До " + x.wake + " · " : ""}
          {x.title}
        </button>
        <button
          aria-label="Изменить задачу"
          disabled={x.resolved}
          onClick={() => open("move", x)}
        >
          <ChevronRight />
        </button>
        {board && x.assignee && <small>{names[x.assignee]}</small>}
      </article>
    );
  }
  function drop(e, stage, before) {
    e.preventDefault();
    let id = e.dataTransfer.getData("text/plain");
    if (id && id !== before) send({ op: "move", stage, id, before });
  }
  function card(l, mini = false) {
    const p = l.progress;
    return (
      <section key={l.id} data-lesson={l.id} className={"lesson " + l.kind}>
        <div className="row">
          <b>
            {l.time} – {l.end}
          </b>
          <small>{kinds[l.kind]}</small>
        </div>
        <h3>{l.title}</h3>
        <div>{l.people.map((i) => names[i]).join(", ")}</div>
        <p>
          {!teacher && names[l.teacher] + " · "}
          {l.room}
        </p>
        {p && (
          <p>
            {p.number != null && (
              <b>
                {l.held === undefined ? "План · " : ""}
                {p.number} из {p.total}　
              </b>
            )}
            Списано {p.used}/{p.total} · Осталось {p.left}
          </p>
        )}
        {l.cancelled ? (
          <small>Отменено</small>
        ) : l.held !== undefined ? (
          <small className={l.held ? "yes" : "no"}>
            {l.held ? "Проведено" : "Не проведено"}
            {l.kind !== "group" && (l.held ? " · Был" : " · Не был")}
          </small>
        ) : (
          l.kind !== "event" && <small>Не отмечено</small>
        )}
        {l.marks &&
          l.kind === "group" &&
          l.people.map((i) => (
            <small key={i}>
              {names[i]} · {l.marks[i] ? "Был" : "Не был"}
            </small>
          ))}
        {!mini && !l.cancelled && (
          <div className="actions">
            {l.ended &&
              l.kind !== "event" &&
              (teacher ? !l.locked : true) &&
              (teacher && l.kind !== "group"
                ? ["Был", "Не был"].map((t, i) => (
                    <button
                      key={t}
                      disabled={busy || l.held === !i}
                      onClick={() => send({ op: "mark", id: l.id, held: !i })}
                    >
                      {t}
                    </button>
                  ))
                : btn(
                    l.held === undefined ? "Отметить" : "Исправить",
                    "mark",
                    l,
                  ))}
            {!teacher && (
              <>
                {!l.started && btn("Изменить", "lesson", l)}
                {has("chat") && (
                  <button onClick={() => chat(l.teacher)}>Чат</button>
                )}
                {l.locked && senior && btn("Открыть смену", "reopen", l)}
              </>
            )}
          </div>
        )}
      </section>
    );
  }
  const picker = (
    <div className="actions picker">
      <button aria-label="Раньше" onClick={() => D(days(date, -1))}>
        <ChevronLeft />
      </button>
      <input
        type="date"
        aria-label="Дата"
        value={date}
        onChange={(e) => e.target.value && D(e.target.value)}
      />
      <button aria-label="Позже" onClick={() => D(days(date, 1))}>
        <ChevronRight />
      </button>
      <button onClick={() => D(today)}>Сегодня</button>
      <button onClick={() => D(days(today, 1))}>Завтра</button>
    </div>
  );
  const slot = (x) => (
    <section key={x.id} className={"lesson " + x.kind}>
      {nice(x.date)} · {x.time} – {x.end}
      <h3>{kinds[x.kind]}</h3>
      {teacher && x.start > Date.now() && (
        <button onClick={() => send({ op: "removeSlot", id: x.id })}>
          Удалить
        </button>
      )}
    </section>
  );
  const empty = <p>Пока нет записей</p>;
  const find = (x) => x.toLowerCase().includes(search.toLowerCase());
  function directory(rows, op, render, can = true) {
    let filtered = rows.filter((x) =>
      find(
        [
          x.name,
          x.email,
          x.contact,
          x.text,
          names[x.user],
          names[x.student],
        ].join(" "),
      ),
    );
    return (
      <>
        <div className="row">
          <input
            className="search"
            placeholder="Поиск"
            value={search}
            onChange={(e) => S(e.target.value)}
          />
          {can && add(op)}
        </div>
        <div className="grid">
          {filtered.length
            ? filtered.map((x) => (
                <section key={x.id}>
                  <h3>{x.name}</h3>
                  {render(x)}
                </section>
              ))
            : empty}
        </div>
      </>
    );
  }
  function content() {
    switch (page) {
      case "Главное": {
        const todo = s.tasks
            .filter((x) => !["Готово", "Отложено"].includes(x.stage))
            .sort((a, b) => (b.priority || 0) - (a.priority || 0)),
          list = lessons.filter(
            (x) => x.date === today && !x.cancelled && x.kind !== "event",
          );
        return (
          <>
            <div className="metrics">
              {[
                ["Занятия сегодня", list.length, "Расписание"],
                ["Проведено", list.filter((x) => x.held).length, "Расписание"],
                ["Клиенты", students.length, "Клиенты"],
                ["Открытые задачи", todo.length, "Задачи"],
              ].map(([n, v, p]) => (
                <button
                  key={n}
                  onClick={() => {
                    D(today);
                    go(p);
                  }}
                >
                  <span>
                    {n}
                    <ArrowUpRight />
                  </span>
                  <strong>{v}</strong>
                </button>
              ))}
            </div>
            <div className="split">
              <section>
                <div className="row">
                  <h2>Важное сегодня</h2>
                  {add("task", "Задача")}
                </div>
                {todo.length ? todo.map((x) => task(x)) : empty}
              </section>
              <div>
                <div className="row">
                  <h2>Занятия</h2>
                  {add("lesson", "Занятие")}
                </div>
                {list.length
                  ? list.map((l) => (
                      <div key={l.id} onClick={() => open("detail", l)}>
                        {card(l, true)}
                      </div>
                    ))
                  : empty}
              </div>
            </div>
          </>
        );
      }
      case "Расписание":
        return (
          <>
            <div className="row">
              {picker}
              {!teacher && add("lesson", "Занятие")}
            </div>
            <h2>{nice(date)}</h2>
            {teacher ? (
              <>
                {scheduled.length ? scheduled.map((l) => card(l)) : empty}
                <Shift
                  list={scheduled}
                  date={date}
                  me={me}
                  send={send}
                  write={has("chat") && composer()}
                />
              </>
            ) : (
              <div className="calendar">
                {teachers.map((t) => (
                  <div key={t.id}>
                    <h3>
                      {t.name}
                      {t.disabled ? " · архив" : ""}
                    </h3>
                    {scheduled
                      .filter((l) => l.teacher === t.id)
                      .map((l) => card(l))}
                    {s.slots
                      .filter((x) => x.date === date && x.teacher === t.id)
                      .map(slot)}
                    {!t.disabled &&
                      btn("+ Добавить", "lesson", { teacher: t.id })}
                  </div>
                ))}
              </div>
            )}
          </>
        );
      case "Доступность":
        return (
          <>
            <p>
              Белый · обычное время. Голубой · только пробные. Графит ·
              недоступен.
            </p>
            {add("slot", "Интервалы")}
            {s.slots.map(slot)}
          </>
        );
      case "Профиль":
        return (
          <section>
            <h2>{me.name}</h2>
            <p>{me.email}</p>
            {logout}
          </section>
        );
      case "Задачи":
        return (
          <>
            <div className="row">{add("task", "Задача")}</div>
            <div className="board">
              {columns.map((c) => {
                let rows = s.tasks.filter((x) => x.stage === c);
                return (
                  <div
                    key={c}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, c)}
                  >
                    <h3>
                      {c} · {rows.length}
                    </h3>
                    {rows.map((x) => task(x, true))}
                  </div>
                );
              })}
            </div>
          </>
        );
      case "Чаты":
        return (
          <div className={teacher ? "" : "chats"}>
            {!teacher && (
              <section>
                {teachers.map((t) => (
                  <button
                    className={t.id === chatId ? "primary full" : "full"}
                    key={t.id}
                    onClick={() => chat(t.id)}
                  >
                    {t.name} {unread(t.id) || ""}
                  </button>
                ))}
              </section>
            )}
            {chatId && (
              <section className="thread" key={chatId}>
                <b>{teacher ? "Администрация" : names[chatId]}</b>
                {!!unread(chatId) && (
                  <button onClick={() => chat(chatId)}>
                    Прочитано · {unread(chatId)}
                  </button>
                )}
                <div
                  ref={(el) => {
                    if (el) el.scrollTop = el.scrollHeight;
                  }}
                >
                  {s.messages
                    .filter((m) => m.teacher === chatId)
                    .map((m) => (
                      <div
                        className={
                          m.sender === me.id ? "bubble mine" : "bubble"
                        }
                        key={m.id}
                      >
                        <small>
                          {m.author} · {fmt(m.at)}
                        </small>
                        <span>{m.text}</span>
                      </div>
                    ))}
                </div>
                {composer()}
              </section>
            )}
          </div>
        );
      case "Клиенты":
        return directory(students, "student", (x) => (
          <>
            <p>
              {x.contact} · {x.skills}
            </p>
            {s.groups
              .filter((g) => g.people.includes(x.id))
              .map((g) => (
                <p key={g.id}>{g.name}</p>
              ))}
            {s.packages
              .filter((p) => p.student === x.id)
              .map((p) => (
                <h3 key={p.id}>
                  {kinds[p.kind]} · {p.used}/{p.units} · до {p.until}
                </h3>
              ))}
            {s.payments
              ?.filter((p) => p.student === x.id)
              .map((p) => (
                <p key={p.id}>
                  {p.amount / 100} ₽ · {p.stage}{" "}
                  {p.stage !== "Оплачено" && btn("Оплатить", "payment", p)}
                </p>
              ))}
            <details>
              <summary>Занятия и договоры</summary>
              {lessons
                .filter((l) => l.people.includes(x.id))
                .map((l) => (
                  <p key={l.id}>
                    {l.date} · {l.title}
                  </p>
                ))}
              {s.contracts
                ?.filter((l) => l.student === x.id)
                .map((l) => (
                  <p key={l.id}>{l.text}</p>
                ))}
            </details>
            <div className="actions">
              {btn("Изменить", "student", x)}
              {btn("+ Пакет", "package", { student: x.id })}
              {has("finance") && btn("+ Счёт", "payment", { student: x.id })}
            </div>
          </>
        ));
      case "Заявки":
        return directory(s.leads, "lead", (x) => (
          <>
            <p>
              {x.contact} · {x.stage}
            </p>
            {x.stage !== "Клиент" && btn("Обработать", "lead", x)}
          </>
        ));
      case "Группы":
        return directory(s.groups, "group", (g) => (
          <>
            <p>
              {names[g.teacher]} · {g.date} · {g.stage}
            </p>
            <p>{g.people.map((i) => names[i]).join(", ")}</p>
            {btn("Изменить", "group", g)}
            {btn("+ Занятие", "lesson", {
              kind: "group",
              group: g.id,
              title: g.name,
              teacher: g.teacher,
              date: g.date,
            })}
          </>
        ));
      case "Мероприятия":
        return (
          <>
            {add("lesson", "Мероприятие", { kind: "event" })}
            {lessons
              .filter((l) => l.kind === "event")
              .map((l) => (
                <div key={l.id}>
                  <h3>{nice(l.date)}</h3>
                  {card(l)}
                </div>
              ))}
          </>
        );
      case "Смены админов":
        return directory(s.adminShifts, "adminShift", (x) => (
          <>
            {names[x.user]} · {x.date} · {x.time} – {x.end}
            {btn("Изменить", "adminShift", x)}
          </>
        ));
      case "Преподаватели":
      case "Администраторы": {
        let t = page === "Преподаватели",
          can = t || me.role === "owner";
        return directory(
          t ? teachers : staff,
          "account",
          (x) => (
            <>
              <p>
                {roles[x.role]} · {x.email} {x.disabled && "· Отключён"}
              </p>
              {can && x.role !== "owner" && btn("Изменить", "account", x)}
              {t && has("chat") && (
                <button onClick={() => chat(x.id)}>Чат</button>
              )}
            </>
          ),
          can,
        );
      }
      case "Права доступа":
        return (
          <section>
            {staff.map((x) => (
              <article key={x.id}>
                {x.name} · {roles[x.role]}
                {me.role === "owner" &&
                  x.role !== "owner" &&
                  btn("Роль", "account", x)}
              </article>
            ))}
            <p>
              Владелец управляет администраторами. Старший администратор также
              назначает задачи, ведёт справочники и открывает смены.
              Администратор ведёт занятия и клиентов. Преподаватель видит только
              своё расписание и чат.
            </p>
          </section>
        );
      case "Справочники":
        return directory(
          s.dictionary,
          "dictionary",
          (x) => (
            <>
              {x.archived ? "В архиве" : "Курс"}{" "}
              {senior && btn("Изменить", "dictionary", x)}
            </>
          ),
          senior,
        );
      case "Договоры":
        return directory(s.contracts, "contract", (x) => (
          <>
            <b>
              {names[x.student]} · {x.stage}
            </b>
            <p>{x.text}</p>
            {btn("Открыть", "contract", x)}
          </>
        ));
      default:
        return (
          <section>
            <Clock />
            <h2>Скоро</h2>
            <p>
              {page === "Звонки" ? "Телефония" : "Почта"} пока не подключена.
            </p>
          </section>
        );
    }
  }
  function editor() {
    const { op, x } = modal;
    if (op === "detail") return card(lessons.find((l) => l.id === x.id) || x);
    const field = (
      name,
      label,
      type = "text",
      v = x[name],
      optional = false,
    ) => <Field {...{ name, label, type, v, optional }} />;
    const sel = (name, label, opts, v = x[name], optional = false) => (
      <Field {...{ name, label, options: opts, v, optional }} />
    );
    const flag = (name, label) => (
      <label>
        <input type="checkbox" name={name} defaultChecked={x[name]} />
        {label}
      </label>
    );
    const clients = (
      <fieldset>
        <legend>Участники</legend>
        {students.map((i) => (
          <label key={i.id}>
            <input
              type="checkbox"
              name="people"
              value={i.id}
              defaultChecked={x.people?.includes(i.id)}
            />
            {i.name}
          </label>
        ))}
      </fieldset>
    );
    const when = field("date", "Дата", "date", x.date || date),
      time = (
        <div className="pair">
          {field("time", "Начало", "time", x.time || "10:00")}
          {field("end", "Конец", "time", x.end || "11:00")}
        </div>
      ),
      why = field("reason", "Причина"),
      choose = sel("teacher", "Преподаватель", team),
      person = sel("student", "Клиент", asOptions(students));
    const title = {
      lesson: "Запись в расписании",
      slot: "Доступность",
      mark: "Посещаемость",
      account: "Учётная запись",
      move: "Задача",
      task: "Новая задача",
      contract: "Договор",
      payment: "Оплата",
      package: "Пакет занятий",
      student: "Клиент",
      group: "Группа",
      adminShift: "Смена",
      reopen: "Открыть смену",
      dictionary: "Курс",
      lead: "Заявка",
    }[op];
    const name = field("name", "Название или имя");
    const stages = ["Черновик", "Отправлен", "Подписан", "Архив"];
    function fields() {
      switch (op) {
        case "lesson":
          return (
            <>
              {field("title", "Название")}
              {sel(
                "kind",
                "Формат",
                x.id
                  ? { [x.kind]: kinds[x.kind] }
                  : {
                      individual: kinds.individual,
                      trial: kinds.trial,
                      group: kinds.group,
                      ...(has("events") ? { event: kinds.event } : {}),
                    },
              )}
              {choose}
              {when}
              {time}
              {x.time && (
                <small>
                  {scheduleAcademicHours({
                    startTime: x.time,
                    endTime: x.end,
                  }).toFixed(2)}{" "}
                  акад. ч.
                </small>
              )}
              {field("room", "Аудитория или ссылка")}
              {sel(
                "group",
                "Для группового занятия",
                { "": "Без группы", ...asOptions(s.groups) },
                x.group,
                true,
              )}
              {clients}
              {sel(
                "package",
                "Пакет",
                {
                  "": "Авто для индивидуального",
                  ...Object.fromEntries(
                    s.packages
                      .filter((p) => p.kind === "individual")
                      .map((p) => [
                        p.id,
                        names[p.student] +
                          " · " +
                          kinds[p.kind] +
                          " · " +
                          p.used +
                          "/" +
                          p.units,
                      ]),
                  ),
                },
                x.package,
                true,
              )}
              {s.packages.some((p) => p.kind === "group") && (
                <fieldset>
                  <legend>Списания в группе</legend>
                  {s.packages
                    .filter((p) => p.kind === "group")
                    .map((p) => (
                      <label key={p.id}>
                        <input
                          type="checkbox"
                          name="links"
                          value={p.id}
                          defaultChecked={x.links?.[p.student] === p.id}
                        />
                        {names[p.student]} · {p.used}/{p.units}
                      </label>
                    ))}
                </fieldset>
              )}
              {x.id
                ? sel("scope", "Изменить", {
                    single: "Только эту запись",
                    future: "Эту и следующие",
                    all: "Все будущие в серии",
                  })
                : field("count", "Сколько недель подряд", "number", 1)}
            </>
          );
        case "slot":
          return (
            <>
              {field(
                "dates",
                "Даты через запятую (ГГГГ-ММ-ДД)",
                "text",
                days(today, 1),
              )}
              {time}
              {sel("kind", "Тип", {
                trial: "Только пробные",
                blocked: "Недоступен",
              })}
            </>
          );
        case "mark":
          return (
            <>
              {sel(
                "held",
                "Итог",
                { "": "Выберите", yes: "Проведено", no: "Не проведено" },
                x.held === undefined ? "" : x.held ? "yes" : "no",
              )}
              {x.kind === "group" &&
                x.people.map((i) => (
                  <div key={i}>
                    {sel(
                      "m" + i,
                      names[i],
                      { "": "Не отмечено", yes: "Был", no: "Не был" },
                      x.marks ? (x.marks[i] ? "yes" : "no") : "",
                      true,
                    )}
                  </div>
                ))}
              {!teacher && (
                <>
                  {why}
                  {x.kind === "individual" &&
                    flag("charge", "Списать даже при отсутствии")}
                </>
              )}
            </>
          );
        case "reopen":
          return why;
        case "account":
          return (
            <>
              {name}
              {field("email", "Email", "email")}
              {field(
                "password",
                x.id
                  ? "Новый временный пароль (необязательно)"
                  : "Временный пароль · от 10 символов",
                "password",
                "",
                !!x.id,
              )}
              {sel(
                "role",
                "Роль",
                x.role === "teacher" || page === "Преподаватели"
                  ? { teacher: roles.teacher }
                  : { admin: roles.admin, senior: roles.senior },
              )}
              {flag("disabled", "Отключён")}
            </>
          );
        case "move":
          return (
            <>
              <p>{x.title}</p>
              {sel("stage", "Статус", options(columns))}
              {field(
                "wake",
                "Если отложено, вернуть в работу",
                "date",
                x.wake || days(today, 1),
                true,
              )}
              {senior &&
                sel(
                  "assignee",
                  "Исполнитель",
                  { "": "Не назначен", ...asOptions(staff) },
                  x.assignee,
                  true,
                )}
            </>
          );
        case "task":
          return field("title", "Что сделать", "textarea");
        case "lead":
        case "student":
          return (
            <>
              {name}
              {field("contact", "Контакт")}
              {op === "lead"
                ? sel(
                    "stage",
                    "Стадия",
                    options(["Новая", "В работе", "Клиент", "Архив"]),
                  )
                : field("skills", "Навыки", "text", x.skills, true)}
              {flag("contacted", "Был контакт сегодня")}
            </>
          );
        case "group":
          return (
            <>
              {name}
              {choose}
              {when}
              {sel("stage", "Стадия", options(["Набор", "Идёт", "Архив"]))}
              {clients}
            </>
          );
        case "dictionary":
          return (
            <>
              {name}
              {flag("archived", "В архив")}
            </>
          );
        case "adminShift":
          return (
            <>
              {sel("user", "Администратор", asOptions(staff))}
              {when}
              {time}
            </>
          );
        case "payment":
          return x.id ? (
            why
          ) : (
            <>
              {person}
              {field("amount", "Сумма в копейках", "number")}
              {when}
            </>
          );
        case "package":
          return (
            <>
              {person}
              {sel("kind", "Вид", {
                individual: kinds.individual,
                group: kinds.group,
              })}
              {field("units", "Занятий", "number", 10)}
              {when}
              {field("until", "До", "date", days(today, 90))}
            </>
          );
        case "contract":
          return x.id ? (
            <>
              <div className="print">{x.text}</div>
              <button type="button" onClick={() => window.print()}>
                Печать / PDF
              </button>
              {x.stage !== "Архив" &&
                sel(
                  "stage",
                  "Статус",
                  options([
                    ...new Set([stages[stages.indexOf(x.stage) + 1], "Архив"]),
                  ]),
                )}
            </>
          ) : (
            <>
              {person}
              {sel(
                "course",
                "Курс",
                asOptions(s.dictionary.filter((i) => !i.archived)),
              )}
              {when}
              {field(
                "template",
                "Шаблон",
                "textarea",
                "{school} · Договор с {client}. Курс «{course}». Подписать до {date}.",
              )}
            </>
          );
      }
    }
    function submit(e) {
      e.preventDefault();
      let a = { op, id: x.id, ...values(e.target) };
      if (op === "lesson" && a.kind === "group") {
        a.links = new FormData(e.target).getAll("links");
        a.package = "";
      }
      if (op === "slot") a.dates = a.dates.split(",").map((d) => d.trim());
      if (op === "mark") {
        a.held = a.held === "yes";
        a.charge = !!a.charge;
        a.marks = Object.fromEntries(
          x.people
            .filter((i) => a["m" + i])
            .map((i) => [i, a["m" + i] === "yes"]),
        );
      }
      if (op === "reopen")
        Object.assign(a, { teacher: x.teacher, date: x.date });
      if (e.nativeEvent.submitter?.value === "cancel") {
        if (!confirm("Отменить выбранные занятия? История сохранится.")) return;
        a.op = "cancel";
      }
      send(a, () => {
        if (op === "lesson") D(a.date);
      });
    }
    return (
      <form onSubmit={submit}>
        <h2>{title}</h2>
        {fields()}
        {op === "contract" && !x.id && (
          <>
            <button
              type="button"
              onClick={(e) => {
                const a = values(e.target.form),
                  vars = {
                    client: names[a.student],
                    school: s.name,
                    date: a.date,
                    course: s.dictionary.find((z) => z.id === a.course)?.name,
                  };
                Preview(
                  a.template.replace(
                    /\{([^{}]*)\}/g,
                    (_, k) =>
                      (Object.hasOwn(vars, k) && vars[k]) ||
                      "⟦Нет поля " + k + "⟧",
                  ),
                );
              }}
            >
              Предпросмотр
            </button>
            <p>{preview}</p>
          </>
        )}
        {!(op === "contract" && x.stage === "Архив") && (
          <button className="primary" disabled={busy}>
            Сохранить
          </button>
        )}
        {op === "lesson" && x.id && (
          <button value="cancel">Отменить занятие</button>
        )}
      </form>
    );
  }
  return (
    <div className={teacher ? "mobile" : "crm"}>
      <aside className={menu ? "visible" : ""}>
        {!teacher && logo}
        <nav>
          {nav.map(([title, Icon]) => (
            <button
              key={title}
              className={title === page ? "active" : ""}
              onClick={() =>
                title === "Чаты" && teacher ? chat(me.id) : go(title)
              }
            >
              <Icon />
              {title}
              {title === "Чаты" && teachers.some((t) => unread(t.id) > 0) && (
                <i className="hot" />
              )}
            </button>
          ))}
        </nav>
        {!teacher && logout}
      </aside>
      <main>
        <header>
          <div className="row">
            {teacher ? (
              logo
            ) : (
              <>
                <button
                  className="hamburger"
                  aria-label="Меню"
                  onClick={() => N(!menu)}
                >
                  <Menu />
                </button>
                <b>{s.name}</b>
              </>
            )}
            {s.demo && <small className="tag">ДЕМО</small>}
          </div>
          <div className="row">
            {busy ? "Сохранение…" : notice || <small>{s.tz}</small>}
            <b className="avatar">{me.name[0]}</b>
            {!teacher && me.name}
          </div>
        </header>
        <div className="wrap">
          <div className="row">
            <h1>{page}</h1>
            {!teacher && <span>{nice(today)}</span>}
          </div>
          {!modal && error}
          {content()}
        </div>
      </main>
      {modal && (
        <dialog ref={dialog} onCancel={() => M(null)}>
          <button
            className="close"
            aria-label="Закрыть"
            onClick={() => M(null)}
          >
            <X />
          </button>
          {error}
          {editor()}
        </dialog>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
