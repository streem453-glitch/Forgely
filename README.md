# Forgely — инструкция (без карты, с телефона, ~15 минут)

В архиве:
- `index.html` — сайт
- `worker.js` — серверная часть (Cloudflare Worker)
- `build.yml` — сборщик APK (GitHub Actions)

Нужны только два бесплатных аккаунта: **GitHub** и **Cloudflare**. Карта не нужна.

Как работает: сайт режет zip на куски по 40 МБ и отправляет их через Worker в GitHub Releases. GitHub склеивает куски, собирает APK и кладёт его в Releases. Сайт показывает ссылку на скачивание. Размер архива: до 1 ГБ.

---

## Шаг 1. GitHub

1. Зайди на github.com и создай аккаунт.
2. **+ → New repository**. Имя: `forgely`. Выбери **Public**, поставь галочку **Add a README** → **Create repository**.
3. В репозитории: **Add file → Create new file**. В поле имени впиши ровно:
   `.github/workflows/build.yml`
   Вставь всё содержимое файла `build.yml` → **Commit changes**.
4. Токен: открой github.com/settings/personal-access-tokens/new
   - Token name: `forgely`
   - Expiration: самый длинный срок
   - Repository access: **Only select repositories** → `forgely`
   - Repository permissions:
     - **Actions: Read and write**
     - **Contents: Read and write**
   - **Generate token** → скопируй токен (начинается с `github_pat_`). Больше он не покажется.

## Шаг 2. Cloudflare Worker

1. Зайди на dash.cloudflare.com и зарегистрируйся (карту не просят).
2. **Workers & Pages → Create → Create Worker** (Hello World). Имя: `forgely` → **Deploy**.
3. **Edit code** → удали весь код → вставь содержимое `worker.js` → **Deploy**.
4. Worker → **Settings → Variables and Secrets → Add** и добавь два значения:

   | Имя | Тип | Значение |
   |---|---|---|
   | `REPO` | Text | `твойлогин/forgely` |
   | `GH_TOKEN` | **Secret** | токен `github_pat_...` |

   Нажми **Deploy**.
5. Скопируй адрес Worker вида `https://forgely.твоёимя.workers.dev`.

## Шаг 3. Сайт

1. Открой `index.html` в текстовом редакторе, найди строку
   `const API = "https://apk-forge.YOUR-NAME.workers.dev";`
   и замени адрес на адрес своего Worker.
2. В репозитории GitHub: **Add file → Upload files** → загрузи `index.html` → Commit.
3. **Settings → Pages**: Source = *Deploy from a branch*, Branch = `main`, папка `/ (root)` → **Save**.
4. Через 1–2 минуты сайт откроется на `https://твойлогин.github.io/forgely/`.

## Шаг 4. Проверка

Открой сайт, выбери zip с Android-проектом (внутри нужен `gradlew`) и нажми **Собрать APK**. Первая сборка занимает 3–10 минут.

---

## Если что-то не работает

| Что видишь | Причина и решение |
|---|---|
| «Нет связи с сервером» | Неверный адрес Worker в `index.html` |
| «GitHub: релиз (401/403/404)» | Неверный `GH_TOKEN` или `REPO`, либо у токена нет права **Contents: Read and write** |
| «GitHub: загрузка части (…)» или обрыв на куске | В `index.html` поменяй `40*1048576` на `20*1048576` (куски станут меньше) |
| «GitHub не запустил сборку (404)» | Нет файла `.github/workflows/build.yml` в ветке `main` |
| «GitHub не запустил сборку (403)» | У токена нет права **Actions: Read and write** |
| Висит «в очереди» больше 15 минут | Открой репозиторий → вкладка **Actions** и посмотри ошибку |
| «В архиве нет gradlew» | Проект должен лежать в архиве вместе с файлом `gradlew` |
| Лог с ошибкой Gradle | Ошибка в самом проекте, читай последние строки лога |

## Важно знать

- Репозиторий публичный: архив и готовый APK **на время сборки доступны всем по ссылке**. Не загружай пароли и ключи.
- Загруженные куски удаляются сразу после сборки, а брошенные загрузки раз в сутки подчищаются автоматически.
- Собирается debug-APK.
- GitHub Actions в публичных репозиториях бесплатен без лимита минут. Бесплатный Worker принимает до 100 000 запросов в день, а каждый кусок это один запрос.
- Если токен GitHub истечёт, создай новый и обнови секрет `GH_TOKEN` в Worker.
