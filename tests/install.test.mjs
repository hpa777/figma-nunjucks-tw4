import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, '..');
const INSTALL_SCRIPT = path.join(REPO_ROOT, 'scripts', 'install.mjs');
const VALIDATE_SCRIPT = path.join(REPO_ROOT, 'scripts', 'validate.mjs');
const SOURCE_DIR = path.join(REPO_ROOT, 'skills', 'figma-nunjucks-tw4');
const SKILL_NAME = 'figma-nunjucks-tw4';

function makeEnv(home) {
  return {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
  };
}

function runInstall(args, { home, cwd }) {
  return spawnSync(process.execPath, [INSTALL_SCRIPT, ...args], {
    cwd: cwd || home,
    env: makeEnv(home),
    encoding: 'utf8',
  });
}

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'figma-skill-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function targetFor(base, agent) {
  const agentDir = { claude: '.claude', kilo: '.kilo', agents: '.agents' }[agent];
  return path.join(base, agentDir, 'skills', SKILL_NAME);
}

function assertInstalledCopy(target) {
  assert.ok(fs.existsSync(path.join(target, 'SKILL.md')), 'SKILL.md должен существовать');
  assert.equal(
    fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8'),
    fs.readFileSync(path.join(SOURCE_DIR, 'SKILL.md'), 'utf8'),
  );
}

for (const agent of ['claude', 'kilo', 'agents']) {
  test(`global copy install for ${agent}`, (t) => {
    const home = tempDir(t);
    const res = runInstall(['--agent', agent, '--scope', 'global', '--mode', 'copy'], { home });
    assert.equal(res.status, 0, res.stderr);
    const target = targetFor(home, agent);
    assertInstalledCopy(target);
    assert.equal(fs.lstatSync(target).isSymbolicLink(), false);
    assert.ok(res.stdout.includes("agent=" + agent));
    assert.ok(res.stdout.includes('scope=global'));
    assert.ok(res.stdout.includes('mode=copy'));
    assert.ok(res.stdout.includes(target));
  });
}

test('global copy install for all agents by default', (t) => {
  const home = tempDir(t);
  const res = runInstall([], { home });
  assert.equal(res.status, 0, res.stderr);
  for (const agent of ['claude', 'kilo', 'agents']) {
    assertInstalledCopy(targetFor(home, agent));
  }
});

test('local copy install into current project directory', (t) => {
  const home = tempDir(t);
  const project = tempDir(t);
  const res = runInstall(['--agent', 'kilo', '--scope', 'local', '--mode', 'copy'], {
    home,
    cwd: project,
  });
  assert.equal(res.status, 0, res.stderr);
  assertInstalledCopy(targetFor(project, 'kilo'));
  assert.equal(fs.existsSync(targetFor(home, 'kilo')), false);
});

test('link install creates link to source and is idempotent', (t) => {
  const home = tempDir(t);
  const res = runInstall(['--agent', 'claude', '--mode', 'link'], { home });
  assert.equal(res.status, 0, res.stderr);
  const target = targetFor(home, 'claude');
  assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
  assert.equal(
    fs.realpathSync(target).toLowerCase(),
    fs.realpathSync(SOURCE_DIR).toLowerCase(),
  );
  assert.equal(fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8'), fs.readFileSync(path.join(SOURCE_DIR, 'SKILL.md'), 'utf8'));

  const res2 = runInstall(['--agent', 'claude', '--mode', 'link'], { home });
  assert.equal(res2.status, 0, res2.stderr);
  assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
});

test('uninstall removes link without touching source', (t) => {
  const home = tempDir(t);
  const target = targetFor(home, 'claude');
  assert.equal(runInstall(['--agent', 'claude', '--mode', 'link'], { home }).status, 0);
  const res = runInstall(['--agent', 'claude', '--uninstall'], { home });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(fs.existsSync(target), false);
  assert.ok(fs.existsSync(path.join(SOURCE_DIR, 'SKILL.md')));

  const again = runInstall(['--agent', 'claude', '--uninstall'], { home });
  assert.equal(again.status, 0, again.stderr);
});

test('conflict without --force fails and does not partially install', (t) => {
  const home = tempDir(t);
  const claudeTarget = targetFor(home, 'claude');
  const agentsTarget = targetFor(home, 'agents');
  fs.mkdirSync(agentsTarget, { recursive: true });
  fs.writeFileSync(path.join(agentsTarget, 'SKILL.md'), '---\nname: other-skill\ndescription: x\n---\nbody\n');

  const res = runInstall(['--agent', 'claude,agents', '--mode', 'copy'], { home });
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /--force/);
  assert.equal(fs.existsSync(claudeTarget), false, 'частичная установка недопустима');
  assert.ok(fs.readFileSync(path.join(agentsTarget, 'SKILL.md'), 'utf8').includes('other-skill'));
});

test('conflict with --force overwrites target', (t) => {
  const home = tempDir(t);
  const target = targetFor(home, 'claude');
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'SKILL.md'), '---\nname: other-skill\ndescription: x\n---\nbody\n');
  fs.writeFileSync(path.join(target, 'junk.txt'), 'junk');

  const res = runInstall(['--agent', 'claude', '--mode', 'copy', '--force'], { home });
  assert.equal(res.status, 0, res.stderr);
  assertInstalledCopy(target);
  assert.equal(fs.existsSync(path.join(target, 'junk.txt')), false);
});

test('uninstall removes installed copy and keeps source', (t) => {
  const home = tempDir(t);
  const target = targetFor(home, 'kilo');
  assert.equal(runInstall(['--agent', 'kilo', '--mode', 'copy'], { home }).status, 0);
  const res = runInstall(['--agent', 'kilo', '--uninstall'], { home });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(fs.existsSync(target), false);
  assert.ok(fs.existsSync(path.join(SOURCE_DIR, 'SKILL.md')));
});

test('uninstall does not touch foreign directory without --force', (t) => {
  const home = tempDir(t);
  const target = targetFor(home, 'agents');
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'SKILL.md'), '---\nname: other-skill\ndescription: x\n---\nbody\n');

  const res = runInstall(['--agent', 'agents', '--uninstall'], { home });
  assert.notEqual(res.status, 0);
  assert.ok(fs.existsSync(path.join(target, 'SKILL.md')));

  const forced = runInstall(['--agent', 'agents', '--uninstall', '--force'], { home });
  assert.equal(forced.status, 0, forced.stderr);
  assert.equal(fs.existsSync(target), false);
});

test('copy reinstall updates existing copy without --force', (t) => {
  const home = tempDir(t);
  const target = targetFor(home, 'claude');
  assert.equal(runInstall(['--agent', 'claude'], { home }).status, 0);
  fs.writeFileSync(path.join(target, 'stale.txt'), 'stale');
  const res = runInstall(['--agent', 'claude'], { home });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(fs.existsSync(path.join(target, 'stale.txt')), false);
  assertInstalledCopy(target);
});

test('invalid arguments fail with nonzero exit code', (t) => {
  const home = tempDir(t);
  assert.notEqual(runInstall(['--agent', 'nope'], { home }).status, 0);
  assert.notEqual(runInstall(['--agent', 'claude,nope'], { home }).status, 0);
  assert.notEqual(runInstall(['--scope', 'world'], { home }).status, 0);
  assert.notEqual(runInstall(['--mode', 'hardlink'], { home }).status, 0);
  assert.notEqual(runInstall(['--unknown'], { home }).status, 0);
  assert.notEqual(runInstall(['--agent'], { home }).status, 0);
  assert.equal(fs.existsSync(targetFor(home, 'claude')), false);
});

test('--help prints usage and exits 0', (t) => {
  const home = tempDir(t);
  const res = runInstall(['--help'], { home });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /--agent/);
  assert.match(res.stdout, /--uninstall/);
  assert.equal(fs.existsSync(targetFor(home, 'claude')), false);
});

test('validate script accepts canonical skill', () => {
  const res = spawnSync(process.execPath, [VALIDATE_SCRIPT], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, res.stderr);
});
