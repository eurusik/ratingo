<div align="center">

<h1><img src="apps/storefront/public/icons/icon-192.png" width="40" height="40" align="absmiddle" alt="" />&nbsp;Ratingo</h1>

Трекер серіалів і фільмів українською. Безкоштовний назавжди і не зникне разом з твоєю історією.

**[ratingo.top](https://ratingo.top)**

🆕 **Нове у v2.1:** описи серій українською і нагадування про прем'єри серіалів. [Читати анонс →](https://github.com/eurusik/ratingo/discussions/545)

<br />

<a href="https://ratingo.top"><img src="assets/readme/home.jpg" width="800" height="444" alt="Головна Ratingo: що вийшло цього тижня" /></a>

</div>

## Так-так, ще один трекер

Знаю, їх сотні. Я теж так думав і пробував їх один за одним. Звикав, вів списки, відмічав кожну серію. А потім вони зникали. Хтось втомлювався підтримувати свій проєкт, когось продавали. TV Time, яким користувалися мільйони людей, одного дня просто закрився, і роки чиїхось переглядів зникли разом з ним.

Тоді я зрозумів, що мені потрібен не ще один трекер, а трекер, який не зникне. Тому Ratingo з першого дня відкритий. Навіть якщо колись я не зможу його тримати, він житиме далі, бо кожен може підняти його в себе: на Raspberry Pi, на сервері за 5 доларів чи на старому ноутбуці, який давно припадає пилом.

І він завжди буде безкоштовним. Не тому, що я так обіцяю, а тому, що код уже відкритий: навіть якщо я колись передумаю, ти просто запустиш його в себе.

## Що там можна

- Щодня бачити, що вийшло, і чи варто це дивитись
- Бачити рейтинги TMDB, Trakt, IMDb і Metacritic поруч, а ще Ratingo Score
- Відмічати серії й не губитись, на якій зупинився
- Читати описи серій українською без спойлерів
- Отримувати нагадування про нові серії та прем'єри
- Перенести свою історію з Kinobaza, IMDb чи TMDB
- Поставити сайт на телефон як застосунок

Безкоштовно і без реклами на [ratingo.top](https://ratingo.top).

## Хто я

Привіт, я Євген Русаков. Свій шлях у розробці я почав в Electronic Arts. Мабуть, ти чув про неї ще з дитинства, якщо ганяв у легендарний Need for Speed Underground чи годинами сидів у The Sims. Я прийшов туди робити Battlelog для легендарної Battlefield 3, яка вийшла у 2011 році. На той час це була революційна платформа: сервери, друзі, статистика і запуск гри прямо з браузера. Можливо, тут є олди, які його пам'ятають. А пішов я, коли ми випустили останнє оновлення Battlelog для Battlefield 4, яка, як на мене, досі GOAT серед усіх Battlefield.

Потім я пішов з ігрової індустрії в Mastercard, а далі в e-commerce. Робив фронтенд для Rozetka і Сільпо, де займав позицію техліда і відповідав за фронтенд-архітектуру та UI загалом. Зараз у monobank я працюю над market by mono.

Ratingo я почав робити для себе в листопаді 2025. Минув рік, і тепер ним користуються щодня. Людей поки небагато, але вони повертаються і постійно пишуть відгуки. Саме завдяки вашим відгукам і пропозиціям я його й покращую.

## Відкритий код, а не твої дані

Відкрито тут тільки код. Твої паролі ніде не лежать у відкритому вигляді: зберігається лише їхній хеш, тож прочитати пароль не може ніхто, навіть я. Ключі від сервера в репозиторій не потрапляють. Що з твоїх списків бачать інші, вирішуєш ти в налаштуваннях приватності.

Твоя історія завжди буде в тебе. Раз на місяць Ratingo надсилатиме на пошту файл з усім, що ти відмітив: серіали, серії, оцінки і списки. Навіть якщо сайт колись зникне, твоя історія лишиться в тебе в пошті, і її можна буде перенести куди завгодно. Над цим я зараз працюю в [#550](https://github.com/eurusik/ratingo/issues/550).

А якщо піднімеш Ratingo в себе, твої дані будуть тільки на твоєму сервері.

## Підняти в себе

> Поки це запуск для тих, хто дружить з Docker і консоллю. Версію в одну команду, де потрібен лише ключ TMDB, а все інше за бажанням, я готую в [#549](https://github.com/eurusik/ratingo/issues/549).

Зараз знадобиться Node 22+, Docker і безкоштовні ключі [TMDB](https://www.themoviedb.org/settings/api), [Trakt](https://trakt.tv/oauth/applications) і [OMDb](https://www.omdbapi.com/apikey.aspx).

| Ключ | Що дає | Зараз |
|---|---|---|
| TMDB | фільми, серіали, серії, постери | обов'язковий |
| Trakt | тренди і «що всі чекають» | обов'язковий, стане за бажанням |
| OMDb | рейтинги IMDb і Metacritic | обов'язковий, стане за бажанням |
| MDBList | Rotten Tomatoes | за бажанням |
| Google | вхід через Google | за бажанням |
| S3 (R2, MinIO) | свої аватарки | за бажанням |

```bash
git clone https://github.com/eurusik/ratingo.git && cd ratingo
npm install
docker compose up -d redis postgres-v2
cp apps/api/.env.example apps/api/.env   # сюди свій ключ TMDB
openssl rand -hex 32                     # двічі: для ACCESS_TOKEN_SECRET і REFRESH_TOKEN_SECRET у apps/api/.env
npm run db:migrate --workspace=api
npm run dev:api
npm run dev:worker                       # наповнює каталог, головна оживе за кілька хвилин
npm run dev:storefront                   # відкрий localhost:3003
```

**In English:** Ratingo is an open source (MIT) movie and TV tracker in Ukrainian. You can run the whole stack yourself: NestJS API, BullMQ worker, Next.js site, Postgres and Redis. For now you need Node 22+, Docker and free TMDB, Trakt and OMDb keys; the commands are above. A one-command setup with only a TMDB key is coming in [#549](https://github.com/eurusik/ratingo/issues/549).

## Зроби своє

Форкай, міняй, запускай свою версію для іншої країни чи мови. Ліцензія MIT, питати не треба.

А якщо хочеш зробити Ratingo кращим для всіх:

- **Знайшов баг чи маєш ідею?** [Пиши в issues](https://github.com/eurusik/ratingo/issues/new/choose), я відповідаю.
- **Хочеш покодити?** Глянь [Roadmap](https://github.com/eurusik/ratingo/issues/412), обери задачу і напиши в ній, що береш. Допоможу довести до кінця. Деталі в [CONTRIBUTING.md](CONTRIBUTING.md).
- **Просто поговорити?** [Discussions](https://github.com/eurusik/ratingo/discussions).

## Під капотом

```
apps/api          NestJS, Fastify, Drizzle, PostgreSQL, BullMQ
apps/storefront   Next.js 16, React 19, TanStack Query
```

Ratingo Score дає класиці з 200 тисячами голосів і серіалу, що вийшов у п'ятницю, одне число, яке можна чесно порівнювати. Як він рахується, видно в коді. У кожного джерела даних своя черга, тож коли Trakt притормозить, TMDB синхронізується далі.

---

Якщо Ratingo тобі подобається, постав зірочку. Мені буде приємно знати, що я такий не один 💙💛

<p align="center">Зроблено в Україні 🇺🇦</p>
