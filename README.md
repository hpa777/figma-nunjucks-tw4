# figma-nunjucks-tw4

Агентский скил (Agent Skills) для вёрстки из Figma MCP в Nunjucks (`.njk`/`.html`) на Tailwind CSS v4 в проектах Vite + `vite-plugin-nunjucks`.

## Что делает скил и когда срабатывает

Скил учит агента превращать структурированные данные Figma MCP (`figma_get_figma_data`) и скачанные ассеты в семантичный, адаптивный и поддерживаемый Nunjucks-шаблон с Tailwind CSS v4:

- работа с `figma_get_figma_data` и `figma_download_figma_images` (включая получение ассетов и визуального эталона);
- конвертация Figma/JSX-данных в Nunjucks: шаблоны, partials, макросы, циклы;
- токены Tailwind CSS v4 через `@theme`, канонические классы вместо arbitrary-значений, синтаксис и переименования v4;
- семантика, доступность, состояния (`hover`, `focus-visible`, `disabled`);
- работа с ассетами в Vite (SVG, изображения, шрифты);
- чек-лист самопроверки и опциональная визуальная приёмка через Playwright MCP.

Скил срабатывает автоматически, когда агенту дают ссылку или `node-id` из Figma либо просят сверстать экран, секцию, компонент или перенести токены в `@theme`.

## Требования

- **Figma MCP** — обязателен (инструменты `figma_get_figma_data`, `figma_download_figma_images`).
- **Playwright MCP** — опционален (визуальная сверка в браузере).
- Проект: Vite + `vite-plugin-nunjucks` + Tailwind CSS v4 (CSS-first, без `tailwind.config.js`).
- **Node.js >= 18** — нужен только для установщика `scripts/install.mjs` и тестов; сам скил — обычный `SKILL.md`.

## Быстрый старт

```bash
git clone https://github.com/hpa777/figma-nunjucks-tw4.git
cd figma-nunjucks-tw4
```

### Глобальная установка

```bash
# во все поддерживаемые агенты (Claude Code, Kilo Code, .agents)
node scripts/install.mjs

# только в одного агента
node scripts/install.mjs --agent claude
node scripts/install.mjs --agent kilo
node scripts/install.mjs --agent agents

# в нескольких агентов
node scripts/install.mjs --agent claude,kilo

# ссылкой на репозиторий вместо копии
node scripts/install.mjs --agent all --mode link
```

### Локальная установка в проект

`--scope local` использует **текущую директорию** как корень проекта, поэтому запускай команду из корня проекта, указав путь к скрипту в клоне репозитория:

```bash
cd /path/to/your-project
node /path/to/figma-nunjucks-tw4/scripts/install.mjs --scope local --agent claude
```

### Режимы `copy` и `link`

- `copy` (по умолчанию) — копирует каталог `skills/figma-nunjucks-tw4` в целевой путь. Обновление требует повторной установки после `git pull`.
- `link` — создаёт POSIX symlink или Windows junction на каталог `skills/figma-nunjucks-tw4` в клоне репозитория. Обновления из `git pull` подхватываются автоматически.

### Опции установщика

| Опция | Значения | По умолчанию | Описание |
|---|---|---|---|
| `--agent` | `all`, `claude`, `kilo`, `agents` (через запятую) | `all` | Целевые агенты |
| `--scope` | `global`, `local` | `global` | Домашний каталог или текущая директория проекта |
| `--mode` | `copy`, `link` | `copy` | Копирование или ссылка на источник |
| `--force` | — | выкл. | Перезаписать существующую цель / удалить несовпадающий каталог |
| `--uninstall` | — | выкл. | Удалить скил из выбранных целей |
| `--help` | — | — | Краткая справка |

## Целевые пути

Целевой путь: `<base>/skills/figma-nunjucks-tw4`.

| Агент | Глобально (`--scope global`) | Локально (`--scope local`) |
|---|---|---|
| Claude Code | `~/.claude/skills/figma-nunjucks-tw4` | `<project>/.claude/skills/figma-nunjucks-tw4` |
| Kilo Code | `~/.kilo/skills/figma-nunjucks-tw4` | `<project>/.kilo/skills/figma-nunjucks-tw4` |
| Agent Skills (Codex и др.) | `~/.agents/skills/figma-nunjucks-tw4` | `<project>/.agents/skills/figma-nunjucks-tw4` |

На Windows `~` — это `%USERPROFILE%`.

## Обновление

```bash
cd /path/to/figma-nunjucks-tw4
git pull
node scripts/install.mjs --agent all
```

Для режима `copy` после `git pull` нужно повторить установку (она обновит существующую копию скила). Для режима `link` повторная установка не требуется — ссылка уже указывает на обновлённый клон.

## Удаление

```bash
node scripts/install.mjs --agent all --uninstall
```

- Ссылка или junction удаляются без затрагивания исходного репозитория.
- Каталог-копия удаляется, только если в нём есть `SKILL.md` с `name: figma-nunjucks-tw4`; посторонний каталог без `--force` не трогается.
- Для локальной установки запускай с `--scope local` из корня проекта.

## Ручная установка без скрипта

Скопируй каталог `skills/figma-nunjucks-tw4` в целевую папку из таблицы путей (замени `.claude` на `.kilo` или `.agents` при необходимости).

### PowerShell — копирование

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
Copy-Item -Recurse ".\skills\figma-nunjucks-tw4" "$HOME\.claude\skills\figma-nunjucks-tw4"
```

### PowerShell — junction

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
New-Item -ItemType Junction -Path "$HOME\.claude\skills\figma-nunjucks-tw4" -Target "$PWD\skills\figma-nunjucks-tw4"
```

### POSIX shell — копирование

```bash
mkdir -p ~/.claude/skills
cp -R ./skills/figma-nunjucks-tw4 ~/.claude/skills/figma-nunjucks-tw4
```

### POSIX shell — symlink

```bash
mkdir -p ~/.claude/skills
ln -s "$(pwd)/skills/figma-nunjucks-tw4" ~/.claude/skills/figma-nunjucks-tw4
```

## Как вызвать скил

- **Автоматически** — агент сам подключает скил по его `description`, когда запрос связан с Figma MCP, Nunjucks и Tailwind CSS v4.
- **Явно** — попроси: `Use figma-nunjucks-tw4` (или «используй скил figma-nunjucks-tw4»).
- В агентах, поддерживающих слэш-команды для скилов (например, Kilo Code), доступно `/figma-nunjucks-tw4`. После установки может понадобиться перезапуск или пересканирование скилов агента (`/reload` в Kilo Code).

## Установка через skills.sh

Репозиторий следует стандартной структуре Agent Skills (`skills/figma-nunjucks-tw4/SKILL.md`), поэтому его можно установить клиентом skills.sh:

```bash
npx skills add hpa777/figma-nunjucks-tw4
```

## Структура репозитория

```
figma-nunjucks-tw4/
├─ skills/figma-nunjucks-tw4/SKILL.md  # канонический скил
├─ scripts/install.mjs                 # установщик (Node.js >= 18, без зависимостей)
├─ scripts/validate.mjs                # валидация SKILL.md по правилам Agent Skills
├─ tests/install.test.mjs              # тесты установщика (node:test)
├─ .github/workflows/ci.yml            # CI: Ubuntu + Windows, Node 20
├─ .gitattributes
├─ .gitignore
├─ LICENSE
└─ README.md
```

## Содержание `SKILL.md`

- **0. Порядок работы** — изучение контекста проекта до обращения к Figma.
- **1. Работа с Figma MCP** — `figma_get_figma_data`, `figma_download_figma_images`, работа с ассетами.
- **2. Конвертация данных Figma → Nunjucks** — шаблоны, partials, макросы, циклы, автоэкранирование.
- **3. Tailwind CSS v4** — токены `@theme`, канонические классы вместо arbitrary, синтаксис и переименования v4.
- **4. Семантика, доступность, состояния**.
- **5. Ассеты (Vite)** — SVG, изображения, шрифты.
- **6. Токены из Figma в `@theme`**.
- **7. Чек-лист самопроверки**.
- **8. Визуальная приёмка через Playwright MCP**.
- **9. Итог для пользователя**.

## Разработка и проверка

```bash
node scripts/validate.mjs
node --test
```

## Лицензия

[MIT](./LICENSE)
