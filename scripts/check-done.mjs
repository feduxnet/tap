#!/usr/bin/env node
// Holds a pull request to the definition of done
// (.claude/skills/definition-of-done/SKILL.md): its text says what was done
// at each stage, in English, a change that is released brings its note, and
// no commit and no text holds personal information.
//
//   PR_TITLE=… PR_BODY=… PR_AUTHOR=… PR_BRANCH=… node scripts/check-done.mjs <base>
//
// On GitHub it reads them from the event: a run's log shows every variable,
// also what somebody is then told to take out.
//
// What a repository asks for stands in done.json at its root:
//   version            the pull request says "Version: major|minor|patch|none"
//   notes              what is released brings a note in changes/
//   architecture       what is released says how it fits the architecture
//   userDocumentation  the repository with the help pages
//   screens            patterns of the files that need a design check
//
// It reads names, lines and the text, and runs nothing of them. It cannot
// tell whether what is said is true: that is the adversarial review's.
//
// Something made up that looks personal goes into .personalignore, as its
// fingerprint, with a word on what it is: printf '%s' 'the value' | sha256sum
//
// This file is the same in every repository of the planner apps: carry a
// change to the others. Its test is where the originals are.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { notEnglish } from './english.mjs';
import { BUILD, LIBRARIES, RULES, isOne } from './kinds.mjs';
import { SESSION, personalIn } from './personal.mjs';

// One line, whatever it holds: a line break in a file's name would start a line
// that GitHub reads as a command. Also for what stops this script.
const complain = (problem) => console.log(`::error::${problem.replace(/%/g, '%25').replace(/\p{Cc}/gu, ' ')}`);
process.on('uncaughtException', (e) => {
  complain(`The check stopped: ${e.stack}`);
  process.exit(1);
});

const base = process.argv[2];
if (!base) throw new Error('the base to compare with is missing, such as origin/main');
const { PR_TITLE, PR_BODY, PR_AUTHOR, PR_BRANCH, GITHUB_EVENT_PATH } = process.env;
const event = PR_BODY === undefined && GITHUB_EVENT_PATH ? eventOf(GITHUB_EVENT_PATH) : {};
function eventOf(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8')).pull_request;
  } catch { // the error itself quotes the text
    throw new Error("GitHub's event cannot be read");
  }
}
const title = PR_TITLE ?? event.title ?? '';
const body = PR_BODY ?? event.body ?? '';
const author = PR_AUTHOR ?? event.user?.login ?? '';
const branch = PR_BRANCH ?? event.head?.ref ?? '';
// These two write their own text; their commits are looked at like all others:
// Dependabot, and the workflow "publish" of feduxnet/tap on its branch. GitHub
// gives such a name to nobody else. What Claude writes in a workflow
// (claude-issues) has the second name too, and is held to the rules.
const itsOwnText = author === 'dependabot[bot]' || (author === 'github-actions[bot]' && branch === 'homebrew');

const git = (...args) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
// -z: without it, Git writes a name with a quotation mark, a backslash or a
// line break inside quotation marks, and it no longer begins with its folder.
const namesOf = (command, ...args) => git(command, '-z', ...args).split('\0').filter(Boolean);
const asked = JSON.parse(readFileSync('done.json', 'utf8'));
const problems = [];

// ---- What the text says ----

// Comments are the template's words, not the author's.
const lines = body.replace(/<!--[\s\S]*?(-->|$)/g, '').split(/\r?\n/);
const plain = (line) => line.replace(/^[\s>*_#-]*(\[[ xX]\]\s*)?[\s*_]*/, '').replace(/\*\*|__/g, '').replace(/^`([^`]*)`$/, '$1');
const said = (label) => {
  const line = lines.map(plain).find((l) => l.toLowerCase().startsWith(`${label.toLowerCase()}:`));
  return line === undefined ? '' : line.slice(label.length + 1).trim();
};
const reason = (value) => /^not needed,? because .*\p{L}{2,}.*\p{L}{2,}/iu.test(value);
function line(label, example, fits, mayBeLeftOut = true) {
  const value = said(label);
  if ((mayBeLeftOut && reason(value)) || (value && !/^not needed/i.test(value) && fits(value))) return;
  problems.push(`The text needs a line "${label}: ${example}"${mayBeLeftOut ? `, or "${label}: not needed, because …" with the reason` : ''}.`);
}
const words = (value) => value.replace(/[^\p{L}\p{N}]/gu, '').length >= 10;
// A skill's name has two parts at least; these are the ones that have not.
const skill = (value) => /`\/?([a-z0-9]+[:-][a-z0-9:-]+|simplify|verify)`/.test(value);

const version = asked.version ? (said('Version').match(/^`?(major|minor|patch|none)\b/i)?.[1].toLowerCase() ?? '') : '';
if (asked.version && !version) problems.push('The text needs a line "Version: major", "minor", "patch" or "none".');
const released = version !== '' && version !== 'none';
const isNew = version === 'major' || version === 'minor';

line('Issue', 'Closes #12', (v) => /^((closes|fixes|part of) )?([\w.-]+\/[\w.-]+)?#[1-9]\d*\b|^((closes|fixes|part of) )?https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9]/i.test(v), !isNew);
line('Skills in design', '`superpowers:brainstorming`', skill);
line('Skills in planning', '`superpowers:writing-plans`', skill, !isNew);
line('Skills in building', '`superpowers:test-driven-development`', skill, !isNew);
line('Skills in checking', '`superpowers:verification-before-completion`', skill);
line('Skills in review', '`code-review`', skill);
line('Adversarial review', 'who tried to break it, what was found, what became of it', words, !released);
line('Decisions', 'the number of each decision and where it is written down', words);
line('Work of others', 'which of their changes and open pull requests touch this one, and what follows', words);
line('Developer documentation', 'the documents that say what other developers have to do or know', words);
line('Agent session', 'what "node scripts/session.mjs" prints, never a link', (v) => v.split(',').every((one) => /^\s*`?[0-9a-f]{12}`?\s*$/.test(one)));
if (asked.architecture && released) line('Architecture', 'the chapter it fits or changes', words);
if (asked.userDocumentation && released) {
  const escaped = asked.userDocumentation.replace(/[.]/g, '\\.');
  line('User documentation', `${asked.userDocumentation}#12`, (v) => new RegExp(`${escaped}(#|/pull/)\\d+`).test(v));
}

for (const [what, text] of [['title', title], ['text', body]]) {
  if (notEnglish(text)) problems.push(`The pull request's ${what} is not in English. Quote German labels and texts of the app: "…" or \`…\`.`);
}

const changed = namesOf('diff', '--name-only', `${base}...HEAD`);
if ((asked.screens ?? []).some((pattern) => changed.some((file) => new RegExp(pattern, 's').test(file)))) {
  line('Design check', 'Mono and Colour, light and dark, 390 and 1280 wide; what could not be checked', words, false);
  line('Accessibility', 'what the check for barriers found, and what was looked at by hand: keyboard, names, large text; what could not be checked', words, false);
}

// Actions, in the workflows and in actions of our own: "uses: name@what".
const isFlow = (file) => /^\.github\/(workflows|actions)\/.*\.ya?ml$/s.test(file);
const actions = (text) => [...text.matchAll(/(?:^|[\s{,"'])uses["']?\s*:\s*["']?([^\s"'#,}]+)/gm)].map((m) => m[1]).filter((uses) => !uses.startsWith('./'));
const flows = namesOf('ls-files', '.github').filter(isFlow);
const used = new Map(flows.map((file) => [file, actions(readFileSync(file, 'utf8').replace(/^\s*#.*$/gm, ''))]));
const before = new Set(namesOf('ls-tree', '-r', '--name-only', base, '.github').filter(isFlow).flatMap((file) => actions(git('show', `${base}:${file}`))));

if (changed.some((file) => isOne(LIBRARIES, file)) || [...used.values()].flat().some((uses) => !before.has(uses))) {
  line('Libraries', 'each new or raised one, what it is for, its licence, who keeps it, and whether it runs anything when it is installed', words);
}
// A tag can be moved to something else, a commit cannot.
for (const [file, all] of used) {
  for (const uses of all.filter((u) => !/@(sha256:)?[0-9a-f]{40,64}$/.test(u))) problems.push(`${file}: name "${uses}" by its commit, with the version behind it: uses: owner/name@<40 signs> # v1.2.3`);
}

// ---- What main got in the meantime ----

// New rules and a new build are for this change too. What only raises a
// library or an action is not one of them: those come too often.
const newer = new Set();
for (const row of git('log', '--no-merges', '--format=%H %ae', `HEAD..${base}`).split('\n').filter(Boolean)) {
  if (row.includes('dependabot[bot]')) continue;
  for (const f of namesOf('show', '--format=', '--no-renames', '--name-only', row.split(' ')[0])) if (isOne(RULES, f) || isOne(BUILD, f)) newer.add(f);
}
if (newer.size) problems.push(`main has new rules or a new build that this branch lacks: ${[...newer].slice(0, 10).join(', ')}${newer.size > 10 ? ` and ${newer.size - 10} more` : ''}. Merge main, read them, and follow them (node scripts/work-of-others.mjs).`);

// ---- The note on what changed ----

if (asked.notes && version) {
  const LEVELS = ['patch', 'minor', 'major'];
  const notes = namesOf('diff', '--name-only', '--diff-filter=AMR', `${base}...HEAD`, '--', 'changes/').filter((f) => f.endsWith('.md') && f !== 'changes/README.md');
  const highest = Math.max(-1, ...notes.map((f) => LEVELS.indexOf(readFileSync(f, 'utf8').match(/^version:\s*(\w+)/m)?.[1])));
  if (released && !notes.length) problems.push('What is released needs a note on what changed: a file in changes/ (see changes/README.md).');
  else if (notes.length && LEVELS[highest] !== version) problems.push(`The text says "Version: ${version}", the notes in changes/ say ${LEVELS[highest] ?? 'no known version'}.`);
}

if (itsOwnText) problems.length = 0;

// ---- Personal information ----

const allowed = new Set(existsSync('.personalignore') ? readFileSync('.personalignore', 'utf8').split('\n').filter((l) => /^[0-9a-f]{64}$/.test(l)) : []);
const look = (where, text, but) => {
  for (const kind of personalIn(text, allowed)) {
    if (kind !== but) problems.push(`${where} holds ${kind}. Every commit counts, also one that a later commit corrects.${kind === SESSION ? ' What to write instead: node scripts/session.mjs. GitHub keeps the old version of a text: "edited" above it → the version → Delete revision.' : ''}`);
  }
};
// Links to sessions were asked for once: the message of a commit that never had
// the script behind it is older than the rule and stays as it is. Merge main
// into such a branch; after a rebase its messages count as new.
const older = (commit) => !git('log', '-1', '--format=%H', commit, '--', 'scripts/session.mjs');
if (!itsOwnText) {
  look("The pull request's title", title);
  look("The pull request's text", body);
}
for (const commit of git('log', '--format=%H', `${base}..HEAD`).split('\n').filter(Boolean)) {
  const short = commit.slice(0, 8);
  look(`The author of commit ${short}`, git('show', '-s', '--format=%ae %ce', commit));
  look(`The message of commit ${short}`, git('show', '-s', '--format=%B', commit), older(commit) ? SESSION : undefined);
  const show = (...args) => git('show', '--format=', '--no-renames', '--diff-merges=remerge', ...args, commit);
  for (const name of show('--name-only', '-z').split('\0').filter(Boolean)) look(`A file's name in commit ${short}`, name);
  // --text: no .gitattributes hides a file. A picture is known by its zeros.
  // Of a merge, only what the merge itself changed. No flag m: for it a line
  // also ends at \r and U+2028, for Git only at \n.
  for (const part of show('--text', '--unified=0', '--no-color', '--no-ext-diff', '--dst-prefix=b/').split(/(?<=\n)(?=diff --git )/)) {
    const [head, ...hunks] = part.split(/(?<=\n)(?=@@ )/);
    const file = head.match(/\n\+\+\+ "?b\/([^\n]*?)"?\t?\n/)?.[1];
    if (!file || part.includes('\0') || /(^|\/)(package-lock\.json|go\.sum)$/.test(file)) continue;
    for (const hunk of hunks) {
      let number = Number(hunk.match(/\+(\d+)/)[1]);
      for (const l of hunk.split('\n').slice(1).filter((x) => x.startsWith('+'))) look(`${file}:${number++} in commit ${short}`, l.slice(1));
    }
  }
}

for (const problem of new Set(problems)) complain(problem);
if (problems.length) {
  console.log('\nWhat each line is for: .claude/skills/definition-of-done/SKILL.md. After a change of the text this check runs again by itself.');
  process.exit(1);
}
console.log('the definition of done is met, as far as a script can tell');
