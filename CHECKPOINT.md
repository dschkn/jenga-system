# RC1

Интеграция в main выполнена через PR 1, merge 55cfd9dc137a1d94d7b757b7fd752734ec560f50. Проверенная сборка GitHub Actions 49603147611, исходный commit aaf1184aeb21af58afefcaadda3e4d8a446eaefb. Код приложения 1ce6af8. Проверки Node, 3 браузера, PostgreSQL, Android APK, две архитектуры Mac и запуск iOS Simulator описаны в docs/QA_REPORT.md.

Продолжение — проверить связку на Mac и Android в LAN, вход и закрытие смены на телефоне, решить вопросы подписей и прав, резервирования приватной истории и эксплуатационные ограничения. Перед повтором использовать npm ci, npm run build, npm test. Не удалять legacy.
