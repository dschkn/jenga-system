# RC1

Основной код GitHub 1ce6af808609a13e713e64d20fc3a6374a3b4932. Проверяемое дерево 8ef5a1b0abdac128f83ee7a7b1eaf5f7427ab8fa. После него добавлена документация. npm ci, build, seed, reset, 14 тестов Node, 3 браузера, проверка PostgreSQL и упаковка Mac/Android выполнены. Подробности в docs/QA_REPORT.md.

Продолжение на Mac после npm ci и npm run build — bash apps/ios/build.sh, затем smoke на Mac, симуляторе и телефонах согласно docs/DEPLOYMENT.md. До финального релиза закрыть QA-матрицу, вопросы подписей и прав, резервирование приватной истории и эксплуатационные ограничения. Не удалять legacy.
