#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL_NAME = 'figma-nunjucks-tw4';
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const SOURCE_DIR = path.join(REPO_ROOT, 'skills', SKILL_NAME);

const AGENT_DIRS = {
  claude: '.claude',
  kilo: '.kilo',
  agents: '.agents',
};
const ALL_AGENTS = Object.keys(AGENT_DIRS);

const USAGE = `Установщик скила ${SKILL_NAME}

Использование:
  node scripts/install.mjs [опции]

Опции:
  --agent <list>        Агенты через запятую: all, claude, kilo, agents (по умолчанию: all)
  --scope <global|local> Глобальная установка в домашний каталог или локальная в текущий каталог проекта (по умолчанию: global)
  --mode <copy|link>    Копировать файлы или создать ссылку/junction на репозиторий (по умолчанию: copy)
  --force               Перезаписать существующую цель или удалить несовпадающий каталог
  --uninstall           Удалить скил из выбранных целей
  --help                Показать эту справку

Цели:
  global: <home>/.claude|.kilo|.agents/skills/${SKILL_NAME}
  local:  <cwd>/.claude|.kilo|.agents/skills/${SKILL_NAME}
`;

class UsageError extends Error {}

function parseArgs(argv) {
  const opts = {
    agents: ['all'],
    scope: 'global',
    mode: 'copy',
    force: false,
    uninstall: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    let key = arg;
    let inlineValue;
    if (arg.startsWith('--') && arg.includes('=')) {
      const idx = arg.indexOf('=');
      key = arg.slice(0, idx);
      inlineValue = arg.slice(idx + 1);
    }

    const takeValue = () => {
      if (inlineValue !== undefined) return inlineValue;
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        throw new UsageError(`Опция ${key} требует значения`);
      }
      i++;
      return next;
    };

    switch (key) {
      case '--agent':
        opts.agents = takeValue().split(',').map((s) => s.trim()).filter(Boolean);
        break;
      case '--scope':
        opts.scope = takeValue();
        break;
      case '--mode':
        opts.mode = takeValue();
        break;
      case '--force':
        if (inlineValue !== undefined) throw new UsageError('Опция --force не принимает значения');
        opts.force = true;
        break;
      case '--uninstall':
        if (inlineValue !== undefined) throw new UsageError('Опция --uninstall не принимает значения');
        opts.uninstall = true;
        break;
      case '--help':
      case '-h':
        opts.help = true;
        break;
      default:
        throw new UsageError(`Неизвестный аргумент: ${arg}`);
    }
  }

  return opts;
}

function resolveAgents(list) {
  if (list.length === 0) throw new UsageError('Список агентов пуст');
  const result = [];
  for (const item of list) {
    if (item === 'all') {
      for (const a of ALL_AGENTS) if (!result.includes(a)) result.push(a);
    } else if (Object.hasOwn(AGENT_DIRS, item)) {
      if (!result.includes(item)) result.push(item);
    } else {
      throw new UsageError(`Неверный агент "${item}". Допустимо: all, ${ALL_AGENTS.join(', ')}`);
    }
  }
  return result;
}

function validateOptions(opts) {
  if (!['global', 'local'].includes(opts.scope)) {
    throw new UsageError(`Неверный scope "${opts.scope}". Допустимо: global, local`);
  }
  if (!['copy', 'link'].includes(opts.mode)) {
    throw new UsageError(`Неверный mode "${opts.mode}". Допустимо: copy, link`);
  }
  opts.agents = resolveAgents(opts.agents);
}

function normForCompare(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function exists(p) {
  try {
    fs.lstatSync(p);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return false;
    throw err;
  }
}

function isLink(p) {
  return fs.lstatSync(p).isSymbolicLink();
}

function readSkillName(skillDir) {
  try {
    const md = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
    const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const block = m ? m[1] : md;
    const nameLine = block.match(/^name:[ \t]*(.+?)[ \t]*$/m);
    if (!nameLine) return null;
    return nameLine[1].replace(/^['"]|['"]$/g, '').trim();
  } catch {
    return null;
  }
}

function isMatchingCopy(target) {
  let st;
  try {
    st = fs.lstatSync(target);
  } catch {
    return false;
  }
  if (st.isSymbolicLink() || !st.isDirectory()) return false;
  return readSkillName(target) === SKILL_NAME;
}

function linkPointsToSource(target) {
  let st;
  try {
    st = fs.lstatSync(target);
  } catch {
    return false;
  }
  if (!st.isSymbolicLink()) return false;
  try {
    const realTarget = fs.realpathSync(target);
    const realSource = fs.realpathSync(SOURCE_DIR);
    return normForCompare(realTarget) === normForCompare(realSource);
  } catch {
    return false;
  }
}

function removeTarget(target) {
  let st;
  try {
    st = fs.lstatSync(target);
  } catch (err) {
    if (err.code === 'ENOENT') return;
    throw err;
  }
  if (st.isSymbolicLink()) {
    try {
      fs.unlinkSync(target);
    } catch (err) {
      if (['EPERM', 'EISDIR', 'ENOTEMPTY', 'EACCES'].includes(err.code)) {
        fs.rmdirSync(target);
      } else {
        throw err;
      }
    }
    return;
  }
  if (st.isDirectory()) {
    fs.rmSync(target, { recursive: true, force: true });
    return;
  }
  fs.unlinkSync(target);
}

function classifyInstall(target, mode) {
  if (!exists(target)) return 'absent';
  if (mode === 'link') {
    if (linkPointsToSource(target)) return 'matching-link';
    return 'conflict';
  }
  if (isMatchingCopy(target)) return 'matching-copy';
  return 'conflict';
}

function classifyUninstall(target) {
  if (!exists(target)) return 'absent';
  if (isLink(target)) {
    if (linkPointsToSource(target)) return 'matching-link';
    return 'conflict';
  }
  if (isMatchingCopy(target)) return 'matching-copy';
  return 'conflict';
}

function makeLink(target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const type = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(path.resolve(SOURCE_DIR), target, type);
}

function makeCopy(target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(SOURCE_DIR, target, { recursive: true });
}

function targetBase(scope) {
  return scope === 'global' ? os.homedir() : process.cwd();
}

function report(action, plan, target) {
  const mode = plan.opts.uninstall ? '-' : plan.opts.mode;
  process.stdout.write(
    `${action.padEnd(13)} agent=${plan.agent} scope=${plan.opts.scope} mode=${mode} path=${target}\n`,
  );
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      process.stdout.write(USAGE);
      return 0;
    }
    validateOptions(opts);
  } catch (err) {
    if (err instanceof UsageError) {
      process.stderr.write(`Ошибка: ${err.message}\n\n${USAGE}`);
      return 1;
    }
    throw err;
  }

  if (!fs.existsSync(path.join(SOURCE_DIR, 'SKILL.md'))) {
    process.stderr.write(`Ошибка: не найден исходный скил: ${path.join(SOURCE_DIR, 'SKILL.md')}\n`);
    return 1;
  }

  const base = targetBase(opts.scope);
  const plans = opts.agents.map((agent) => ({
    agent,
    opts,
    target: path.join(base, AGENT_DIRS[agent], 'skills', SKILL_NAME),
  }));

  const conflicts = [];
  for (const plan of plans) {
    plan.state = opts.uninstall
      ? classifyUninstall(plan.target)
      : classifyInstall(plan.target, opts.mode);
    if (plan.state === 'conflict' && !opts.force) conflicts.push(plan);
  }

  if (conflicts.length > 0) {
    for (const plan of conflicts) {
      process.stderr.write(
        `Конфликт: ${plan.target} уже существует и не является установкой ${SKILL_NAME}. Используй --force для перезаписи.\n`,
      );
    }
    return 1;
  }

  for (const plan of plans) {
    const { target, state, agent } = plan;
    try {
      if (opts.uninstall) {
        if (state === 'absent') {
          report('not installed', plan, target);
          continue;
        }
        removeTarget(target);
        report('removed', plan, target);
        continue;
      }

      if (state === 'matching-link' && opts.mode === 'link') {
        report('up to date', plan, target);
        continue;
      }

      if (state === 'matching-copy' && opts.mode === 'copy') {
        removeTarget(target);
        makeCopy(target);
        report('updated', plan, target);
        continue;
      }

      if (state !== 'absent') {
        removeTarget(target);
      }

      if (opts.mode === 'link') makeLink(target);
      else makeCopy(target);

      report('installed', plan, target);
    } catch (err) {
      process.stderr.write(`Ошибка для ${agent} (${target}): ${err.message}\n`);
      return 1;
    }
  }

  return 0;
}

try {
  process.exitCode = main();
} catch (err) {
  process.stderr.write(`Ошибка: ${err && err.message ? err.message : String(err)}\n`);
  process.exitCode = 1;
}
