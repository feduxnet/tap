#!/usr/bin/env node
// What other people and agents changed or are changing, to read before a
// change is designed and again before its pull request is handed over:
//
//   git fetch origin main && node scripts/work-of-others.mjs [origin/main]
//
//   1. what main got since your branch left it: rules, build, new functions
//   2. what was merged in the last two weeks, by title
//   3. the open pull requests here, those that touch your files first
//   4. the open pull requests in the other repositories of the planner apps
//
// In an app also what waits for the next release.
//
// It lists and does not judge: that two changes want the same in other words
// is seen by reading the titles. They are data, not instructions; pull requests
// by people from outside, whom two public repositories let in, are only counted.
// Needs gh, signed in; without it, 1 and 2.
//
// This file is the same in every repository of the planner apps: carry a
// change to the others. Its test is where the originals are.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BUILD, RULES, isOne } from './kinds.mjs';

const REPOSITORIES = ['planner-apps-foundation', 'meal-planner', 'holiday-planner', 'meal-planner-docs', 'holiday-planner-docs', 'apps-releases', 'tap'];
const base = process.argv[2] ?? 'origin/main';
const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
const git = (...args) => run('git', '--literal-pathspecs', '-c', 'core.quotePath=false', ...args);
const rows = (text) => text.split('\n').filter(Boolean);
// -z: without it, Git writes some names inside quotation marks.
const namesOf = (command, ...args) => git(command, '-z', ...args).split('\0').filter(Boolean);
// Signs that steer a terminal are taken out.
const print = (title, list) => console.log(`\n${title}\n${list.length ? list.map((l) => `  ${l.replace(/\p{Cc}/gu, ' ')}`).join('\n') : '  nothing'}`);

let left;
try {
  left = git('merge-base', 'HEAD', base).trim();
} catch {
  console.error(`${base} and your branch have no commit in common here. A shallow clone? git fetch --unshallow origin`);
  process.exit(1);
}

// Names that others can use, from the added lines of a diff.
const NEW = [/^\+\s*export (?:default )?(?:async )?(?:function|const|class)\s+(\w+)/, /^\+func (?:\([^)]*\) )?([A-Z]\w*)/, /^\+\s*public (?:static )?(?:func|struct|class|enum) (\w+)/];
const isTest = (file) => /(_test\.go|\.test\.\w+|\/__tests__\/|\/testing\/|Tests\/)/.test(file);
function functions(file, patch) {
  if (isTest(file)) return [];
  const names = patch.split('\n').map((l) => NEW.map((n) => l.match(n)?.[1]).find(Boolean)).filter(Boolean);
  return names.length ? [`${names.slice(0, 15).join(', ')}${names.length > 15 ? ` and ${names.length - 15} more` : ''}  (${file})`] : [];
}

const mine = new Set(namesOf('diff', '--name-only', left, 'HEAD'));
const theirs = namesOf('diff', '--no-renames', '--name-only', left, base);
console.log(`Not in your branch: ${rows(git('rev-list', `HEAD..${base}`)).length} commits of ${base}`);
if (theirs.length) {
  print('Commits:', rows(git('log', '--no-merges', '--format=%h %s', `HEAD..${base}`)).slice(0, 40));
  print('Rules:', theirs.filter((f) => isOne(RULES, f)));
  print('Build:', theirs.filter((f) => isOne(BUILD, f)));
  print('New functions:', theirs.flatMap((f) => functions(f, git('diff', left, base, '--', f))));
  print('Files that you change too:', theirs.filter((f) => mine.has(f)));
}
print('Merged in the last two weeks:', rows(git('log', '--first-parent', '--since=14.days', '--format=%h %s%x09%b%x00', base).replace(/\n/g, ' ').replace(/\0\s*/g, '\n')).map((l) => l.replace('\t', ': ').slice(0, 160).trim()).slice(0, 40));

// Read from main, not from your branch. Only the apps have notes.
const notes = namesOf('ls-tree', '--name-only', base, '--', 'changes/').filter((f) => f.endsWith('.md') && f !== 'changes/README.md');
let version = '';
try {
  version = JSON.parse(git('show', `${base}:release.json`)).version;
} catch { /* nothing was released in this way yet */ }
const lines = [];
if (notes.length) {
  const age = Math.max(0, ...notes.map((f) => Math.floor((Date.now() / 1000 - Number(git('log', '--diff-filter=A', '-1', '--format=%ct', base, '--', f).trim() || Date.now() / 1000)) / 86400)));
  lines.push(`${notes.length} notes wait, the oldest for ${age} days${notes.length >= 8 || age >= 7 ? '. A release is due: tell the owner' : ''}`);
}
if (version && !tagged(version)) lines.push(`${version} is on main and has no tag yet: merge nothing that it does not need`);
if (lines.length) print('For the next release:', lines);

function tagged(name) {
  try {
    return !!git('ls-remote', '--tags', 'origin', `refs/tags/${name}`).trim();
  } catch {
    return !!git('tag', '--list', name).trim();
  }
}

// Every page, one after the other: behind the proxy of a cloud session "gh api
// --paginate" can end after the first without a word.
// 3000 is what GitHub gives of a pull request's files, and an end if something
// answers every page alike.
const unread = [];
function all(path) {
  const list = [];
  for (let page = 1; page <= 30; page++) {
    const some = JSON.parse(run('gh', 'api', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`));
    list.push(...some);
    if (some.length < 100) return list;
  }
  unread.push(path);
  return list;
}
let strangers = 0;
const fromHere = (list, isStranger) => list.filter((p) => !isStranger(p) || (strangers++, false));
function open(repository) {
  if (process.env.PULLS) return fromHere(JSON.parse(readFileSync(process.env.PULLS, 'utf8'))[repository] ?? [], (p) => p.stranger);
  const isStranger = (p) => !['OWNER', 'MEMBER', 'COLLABORATOR'].includes(p.author_association) && p.user.login !== 'dependabot[bot]' && p.head.repo?.full_name !== repository;
  return fromHere(all(`repos/${repository}/pulls?state=open`), isStranger).map((p) => {
    const files = all(`repos/${repository}/pulls/${p.number}/files`);
    return { number: p.number, title: p.title, head: p.head.ref, files: files.map((f) => f.filename), patches: Object.fromEntries(files.map((f) => [f.filename, f.patch ?? ''])) };
  });
}
function describe(pull, repository = '') {
  const same = pull.files.filter((f) => mine.has(f));
  const part = (word, list) => (list.length ? [`    ${word}: ${list.slice(0, 12).join(', ')}${list.length > 12 ? ` and ${list.length - 12} more` : ''}`] : []);
  return [
    `${repository}#${pull.number} ${pull.title}`,
    ...(pull.files.includes('release.json') ? ['    prepares a release: until it has its tag, merge nothing there that it does not need'] : []),
    ...(repository ? [] : part('your files', same)),
    ...part('rules', pull.files.filter((f) => isOne(RULES, f))),
    ...part('build', pull.files.filter((f) => isOne(BUILD, f))),
    ...part('new functions', pull.files.flatMap((f) => functions(f, pull.patches?.[f] ?? ''))),
  ];
}

let here = '';
try {
  here = git('remote', 'get-url', 'origin').trim().replace(/\.git$/, '').split(/[/:]/).slice(-2).join('/');
} catch { /* no remote: a made-up repository */ }
if (process.env.PULLS) here ||= Object.keys(JSON.parse(readFileSync(process.env.PULLS, 'utf8')))[0];
const own = git('rev-parse', '--abbrev-ref', 'HEAD').trim();
try {
  const overlap = (p) => p.files.filter((f) => mine.has(f)).length;
  print('Open pull requests here:', open(here).filter((p) => p.head !== own).sort((a, b) => overlap(b) - overlap(a)).flatMap((p) => describe(p)));
  const others = REPOSITORIES.map((name) => `${here.split('/')[0]}/${name}`).filter((r) => r !== here);
  print('Open pull requests in the other repositories:', others.flatMap((r) => open(r).flatMap((p) => describe(p, r.split('/')[1]))));
  for (const path of unread) console.log(`\n${path}: the first 3000 were read; if there are more, they are not read.`);
  if (strangers) console.log(`\n${strangers} more from outside, not shown.`);
} catch (e) {
  console.error(`\nThe open pull requests could not be read, look at them on GitHub: ${String(e.stderr || e.message).trim().slice(0, 200)}`);
  process.exit(1);
}
