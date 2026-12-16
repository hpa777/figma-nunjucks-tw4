#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const DEFAULT_SKILL_DIR = path.join(REPO_ROOT, 'skills', 'figma-nunjucks-tw4');

function fail(errors) {
  for (const err of errors) process.stderr.write(`Ошибка: ${err}\n`);
  process.exitCode = 1;
}

function parseFrontmatter(content) {
  const text = content.replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  if (lines[0] !== '---') return { error: 'SKILL.md должен начинаться с YAML frontmatter (строка ---)' };
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---') {
      end = i;
      break;
    }
  }
  if (end === -1) return { error: 'Не найден закрывающий разделитель --- YAML frontmatter' };
  const fields = {};
  for (const line of lines.slice(1, end)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const m = line.match(/^([A-Za-z0-9_-]+):[ \t]*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    fields[m[1]] = value;
  }
  const body = lines.slice(end + 1).join('\n');
  return { fields, body };
}

export function validateSkill(skillDir) {
  const errors = [];
  const skillFile = path.join(skillDir, 'SKILL.md');

  if (!fs.existsSync(skillDir) || !fs.statSync(skillDir).isDirectory()) {
    return { errors: [`Каталог скила не найден: ${skillDir}`] };
  }
  if (!fs.existsSync(skillFile)) {
    return { errors: [`Файл не найден: ${skillFile}`] };
  }

  const content = fs.readFileSync(skillFile, 'utf8');
  const parsed = parseFrontmatter(content);
  if (parsed.error) return { errors: [parsed.error] };

  const { fields, body } = parsed;
  const name = fields.name;
  if (!name) {
    errors.push('Во frontmatter отсутствует поле name');
  } else {
    if (name.length < 1 || name.length > 64) {
      errors.push(`name должен быть длиной 1–64 символа (сейчас ${name.length})`);
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
      errors.push(
        `name "${name}" должен состоять из a-z, 0-9 и дефисов, без дефиса в начале/конце и без двойных дефисов`,
      );
    }
    const dirName = path.basename(path.resolve(skillDir));
    if (name !== dirName) {
      errors.push(`name "${name}" не совпадает с именем каталога "${dirName}"`);
    }
  }

  const description = fields.description;
  if (!description) {
    errors.push('Во frontmatter отсутствует или пустой description');
  } else if (description.length > 1024) {
    errors.push(`description должен быть не длиннее 1024 символов (сейчас ${description.length})`);
  }

  if (fields.compatibility !== undefined && fields.compatibility.length > 500) {
    errors.push(`compatibility должен быть не длиннее 500 символов (сейчас ${fields.compatibility.length})`);
  }

  if (!body.trim()) {
    errors.push('Тело SKILL.md пустое');
  }

  return { errors, name, descriptionLength: description ? description.length : 0 };
}

function main() {
  const arg = process.argv[2];
  const skillDir = arg ? path.resolve(arg) : DEFAULT_SKILL_DIR;
  if (arg && path.basename(skillDir) === 'SKILL.md') {
    const parent = path.dirname(skillDir);
    const result = validateSkill(parent);
    if (result.errors.length) fail(result.errors);
    else process.stdout.write(`OK: ${path.join(parent, 'SKILL.md')} (name=${result.name})\n`);
    return;
  }
  const result = validateSkill(skillDir);
  if (result.errors.length) {
    fail(result.errors);
  } else {
    process.stdout.write(
      `OK: ${path.join(skillDir, 'SKILL.md')} (name=${result.name}, description=${result.descriptionLength} символов)\n`,
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
