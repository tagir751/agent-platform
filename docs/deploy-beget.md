# Развёртывание TAGIR Workbench на VPS Beget

Приложение — Next.js-сервер. Браузер не получает `DATABASE_URL` и ключи модели. Живая память остаётся в закрытой схеме `pavel` проекта Supabase `pavel-lab`.

Этот документ описывает Ubuntu VPS на Beget: Node.js, systemd, Nginx и TLS. Секреты хранятся только в `/etc/tagir-workbench.env` на сервере.

## 1. Что подготовить заранее

1. Применить миграции `supabase/migrations/0001`–`0008` к `pavel-lab`. Для уже живой базы достаточно новой `0008_transcripts_and_workbench_runs.sql`. Файл идемпотентный и не удаляет существующие таблицы.
2. Взять серверный `DATABASE_URL`. Это строка PostgreSQL вида `postgresql://USER:PASSWORD@HOST:5432/postgres`, а не API-ключ Supabase и не JWT `service_role`.
   - Dashboard → Project Settings → Database → Connection string.
   - Если VPS Beget только IPv4, выбирайте **Session Pooler** (`*.pooler.supabase.com:5432`). Direct host `db.<project>.supabase.co` часто резолвится только в IPv6.
   - Не используйте anon-ключ и не кладите connection string в браузер.
3. Подготовить `DEEPSEEK_API_KEY`. Ключ появится только на сервере.
4. Задать `WORKBENCH_PASSWORD` и `WORKBENCH_SESSION_SECRET`. Без них production закрывает рабочие маршруты.

Пока `0008` не применена, модуль транскриптов вернёт явную ошибку с именем миграции и не станет писать историю в локальный JSON на production.

Перед применением выполните pre-check из `docs/verify-0008.sql`. После применения — post-check из того же файла. Редакцию `TAGIR-METHODOLOGY v0.8` не меняйте.

## 2. Пакеты на Ubuntu

```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx git
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v
```

Нужен Node.js 20 или новее.

## 3. Код и сборка

```bash
sudo mkdir -p /opt/tagir-workbench
sudo chown "$USER":"$USER" /opt/tagir-workbench
git clone https://github.com/tagir751/agent-platform.git /opt/tagir-workbench
cd /opt/tagir-workbench
git checkout cursor/deepseek-audio-mvp-7cea   # или main после слияния
npm ci
npm run build
```

## 4. Переменные окружения

Создайте `/etc/tagir-workbench.env` с правами `600`:

```bash
NODE_ENV=production
TAGIR_KNOWLEDGE_MODE=postgres
TAGIR_PERSISTENCE=postgres
TAGIR_PROVIDER=deepseek
DATABASE_URL=postgresql://postgres.PROJECT_REF:PASSWORD@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
DEEPSEEK_API_KEY=...
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
WORKBENCH_PASSWORD=...
WORKBENCH_SESSION_SECRET=...
TRUST_PROXY=true
TAGIR_DATA_DIR=/var/lib/tagir-workbench
PORT=3000
```

Не добавляйте эти значения в `NEXT_PUBLIC_*`. Не коммитьте файл.

Если ключ DeepSeek ещё не выдан, временно поставьте `TAGIR_PROVIDER=mock`. Интерфейс честно пометит ответы как mock. Живой разбор записей без ключа остановится с понятной ошибкой.

## 5. systemd

`/etc/systemd/system/tagir-workbench.service`:

```ini
[Unit]
Description=TAGIR Workbench
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/opt/tagir-workbench
EnvironmentFile=/etc/tagir-workbench.env
ExecStart=/usr/bin/npm run start
# npm run start слушает только 127.0.0.1:3000. Не открывайте этот порт наружу.
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Выдайте пользователю `www-data` доступ на чтение каталога приложения. Если `www-data` не может читать `/opt/tagir-workbench`, запустите сервис от отдельного пользователя `tagir`.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now tagir-workbench
sudo systemctl status tagir-workbench
curl -sS http://127.0.0.1:3000/api/health
```

Готовый ответ healthcheck: `"ok": true`, база reachable, persistence durable.

PM2 допустим как замена systemd:

```bash
sudo npm install -g pm2
pm2 start npm --name tagir-workbench -- start
# start привязан к 127.0.0.1, внешний доступ к 3000 должен быть закрыт.
pm2 save
pm2 startup
```

Переменные при PM2 всё равно берите из серверного env-файла, не из репозитория.

## 6. Nginx и TLS

`/etc/nginx/sites-available/tagir-workbench`:

```nginx
limit_req_zone $binary_remote_addr zone=workbench_login:10m rate=5r/m;

server {
  listen 80;
  server_name example.beget.tech;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
  }

  location = /api/auth/login {
    limit_req zone=workbench_login burst=5 nodelay;
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Nginx перезаписывает `X-Real-IP` и `X-Forwarded-For` адресом `$remote_addr`, поэтому клиент не может подставить чужой IP. На сервере задайте `TRUST_PROXY=true`, иначе приложение игнорирует эти заголовки. `limit_req` на `/api/auth/login` продолжает ограничивать попытки даже после перезапуска Node.js.

Production `npm run start` слушает только `127.0.0.1:3000`. Прямой внешний запрос к порту 3000 обошёл бы Nginx и мог бы подставить свой `X-Real-IP`. Если по какой-то причине процесс всё же слушает `0.0.0.0`, закройте порт 3000 firewall-ом:

```bash
sudo ufw deny 3000/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

```bash
sudo ln -s /etc/nginx/sites-available/tagir-workbench /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d example.beget.tech
```

Подставьте свой домен Beget.

## 7. Проверка после выкладки

1. `GET /api/health` возвращает 200.
2. В настройках видны Live PostgreSQL, durable persistence и DeepSeek, если ключ задан.
3. Раздел «Аудиозаписи и анализ» принимает вставку текста или `.txt`/`.md`.
4. После «Собрать контекст» открывается инспектор. Генерация начинается только после подтверждения.
5. История запусков читается после перезапуска сервиса: она лежит в `pavel.agent_runs`, не в локальном JSON.
6. Вход закрыт паролем. `/api/health` не показывает строку подключения.
6a. Node слушает только `127.0.0.1:3000`. Проверьте: `ss -lntp | grep 3000` показывает localhost, а `curl http://<внешний-IP>:3000/api/health` снаружи не проходит.
7. Дымовая проверка: `npm run verify:live`. Она смотрит только `/api/health`, отсутствие утечки строки подключения и вход. Это не end-to-end тест.
8. Полная живая проверка — только явно: `npm run verify:live -- --e2e`. Она проверяет таблицы `0008`, отправляет синтетический транскрипт `[VERIFY_LIVE_TEST]`, вызывает DeepSeek и читает записи из `pavel.transcripts`, `pavel.transcript_analyses` и `pavel.agent_runs`. По умолчанию удаляет синтетический транскрипт и разбор. Связанный `agent_run` остаётся audit tombstone: из него стираются текст, контекст, выход и ссылка на транскрипт. Удалять этот run нельзя: успешный запуск пишет `activity_log` с `agent_run_id`, а журнал append-only. `--keep` оставляет синтетические записи. `activity_log` не изменяется. `pool.end()` выполняется даже при ошибке очистки.

## 8. Обновление

```bash
cd /opt/tagir-workbench
git pull
npm ci
npm run build
sudo systemctl restart tagir-workbench
```

Новые SQL-файлы из `supabase/migrations/` применяются к `pavel-lab` отдельно, до рестарта приложения.
