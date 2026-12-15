import React from "react";
import { Calendar, MessageSquare, Clock, User } from "lucide-react";
export const mobile = [
  ["Расписание", Calendar],
  ["Доступность", Clock],
  ["Чаты", MessageSquare],
  ["Профиль", User],
];
export function Shift({ list, date, me, send, write }) {
  const lessons = list.filter((x) => x.kind !== "event" && !x.cancelled);
  const open = lessons.filter((x) => x.held === undefined || !x.ended).length;
  const summary =
    lessons.filter((x) => x.held).length +
    " из " +
    lessons.length +
    " проведено";
  return (
    <>
      {!!lessons.length && (
        <section>
          <b>{summary}</b>
          <p>
            {lessons[0].locked
              ? "Смена закрыта"
              : open
                ? "Осталось завершить и отметить · " + open
                : "Все занятия отмечены"}
          </p>
          {!lessons[0].locked && (
            <button
              className="primary full"
              disabled={!!open}
              onClick={() =>
                confirm(summary + ". Закрыть смену?") &&
                send({ op: "close", teacher: me.id, date })
              }
            >
              Закрыть смену
            </button>
          )}
        </section>
      )}
      {write}
    </>
  );
}
