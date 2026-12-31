# Развёртывание TAGIR Workbench на VPS Beget

Приложение — Next.js-сервер. Браузер не получает `DATABASE_URL` и ключи модели. Живая память остаётся в закрытой схеме `pavel` проекта Supabase `pavel-lab`.

Этот документ описывает Ubuntu VPS на Beget: Node.js, systemd, Nginx и TLS. Секреты хранятся только в `/etc/tagir-workbench.env` на сервере.

## 1. Что подготовить заранее

1. Применить миграции `supabase/migrations/0001`–`0008` к `pavel-lab`. Для уже живой базы достаточно новой `0008_transcripts_and_workbench_runs.sql`. Файл идемпотентный и не удаляет существующие таблицы.
2. Взять серверный `DATABASE_URL` проекта Supabase. Роль должна уметь читать и писать схему `pavel` (обычно `service_role` / postgres через pooler). Не используйте anon-ключ.
3. Подготовить `DEEPSEEK_API_KEY`. Ключ появится только на сервере.

Пока `0008` не применена, модуль транскриптов вернёт явную ошибку с именем миграции и не станет писать историю в локальный JSON на production.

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
git checkout feat/deepseek-audio-mvp   # или main после слияния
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
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/postgres
DEEPSEEK_API_KEY=...
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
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
pm2 save
pm2 startup
```

Переменные при PM2 всё равно берите из серверного env-файла, не из репозитория.

## 6. Nginx и TLS

`/etc/nginx/sites-available/tagir-workbench`:

```nginx
server {
  listen 80;
  server_name example.beget.tech;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
  }
}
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

## 8. Обновление

```bash
cd /opt/tagir-workbench
git pull
npm ci
npm run build
sudo systemctl restart tagir-workbench
```

Новые SQL-файлы из `supabase/migrations/` применяются к `pavel-lab` отдельно, до рестарта приложения.
