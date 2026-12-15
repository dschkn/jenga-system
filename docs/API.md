# Контракт RC1

GET /health возвращает JSON ok после SELECT 1. POST /api принимает application/json, Origin своего сервера и X-Client со значением crm или teacher. Ответы без кэширования. Даты YYYY-MM-DD, часы HH:mm. Пример входа в локальную копию через curl.

```bash
url=http://127.0.0.1:3300
jar=$(mktemp)
call() { curl -sS -b "$jar" -c "$jar" -H "Origin: $url" -H 'X-Client: teacher' -H 'Content-Type: application/json' --data "$1" "$url/api"; }
call '{"op":"login","email":"anna@example.test","password":"Jenga-demo-10"}'
call '{"op":"state"}'
call '{"op":"logout"}'
rm "$jar"
```

Сессии разделены cookie по клиенту, срок 8 часов. При temporary требуется password с новым password. State возвращает me, revision, tz, today, features, demo и разрешённые коллекции. Для изменений передавать op, уникальный key, последнюю revision, ID изменяемого объекта в id. При потере ответа повторять те же данные и ключ. Повтор возвращает duplicate. При конфликте перечитать state и проверить ввод. Сообщения и прочтение независимы от ревизии расписания. Успех 200, неверные данные 400/422, сессия 401, доступ 403, отсутствующая запись 404, конфликт 409, объём 413, лимит 429.

| op | Поля |
|---|---|
| account | name, email, role, password для создания или сброса, disabled |
| lesson | title, kind (individual/group/trial/event), teacher, people[], group, room, date, time, end, count, package или links[], scope single/future/all |
| cancel | id, scope |
| mark | id, held boolean, marks с boolean на каждого участника группы, для администратора reason, опционально charge |
| close / reopen | teacher, date, для открытия reason |
| slot / removeSlot | dates[], time, end, kind blocked/trial либо id |
| chat / read | teacher, для отправки text |
| task / move | title либо id, stage, before, assignee |
| lead / student | name, contact, stage, contacted, skills |
| group | name, teacher, people[], stage, date |
| dictionary | name, archived |
| package | student, units, date, until, kind |
| payment | student, amount в копейках, date либо id и reason |
| contract | student, course, date, template со значениями {client}, {school}, {course}, {date} либо id и stage |
| adminShift | user, date, time, end |

Точные примеры в tests/api.test.js и tests/core.test.js. Внешних вызовов рассылки нет.

Для move допустима wake (будущая локальная дата возврата из «Отложено», по умолчанию завтра). RULES.cooldownHours ограничивает частоту эскалации одной задачи.
