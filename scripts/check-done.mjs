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
import { readFileSync } from 'node:fs';
import { notEnglish } from './english.mjs';
import { BUILD, LIBRARIES, RULES, isOne } from './kinds.mjs';
import { HIDDEN, SESSION, allowedIn, complain, complainWhenStopped, inParts, jsonOf, personalIn, shown as shownIf } from './personal.mjs';

complainWhenStopped('check-done.mjs');
const base = process.argv[2];
if (!base) throw new Error('the base to compare with is missing, such as origin/main');
const { PR_TITLE, PR_BODY, PR_AUTHOR, PR_BRANCH, GITHUB_EVENT_PATH } = process.env;
const event = PR_BODY === undefined && GITHUB_EVENT_PATH ? jsonOf(GITHUB_EVENT_PATH, "GitHub's event").pull_request : {};
const title = PR_TITLE ?? event.title ?? '';
const body = PR_BODY ?? event.body ?? '';
const author = PR_AUTHOR ?? event.user?.login ?? '';
const branch = PR_BRANCH ?? event.head?.ref ?? '';
// These two write their own text; their commits are looked at like all others:
// Dependabot, and the workflow "publish" of feduxnet/tap on its branch. GitHub
// gives such a name to nobody else. What Claude writes in a workflow
// (claude-issues) has the second name too, and is held to the rules.
const itsOwnText = author === 'dependabot[bot]' || (author === 'github-actions[bot]' && branch === 'homebrew');

const gitAs = (encoding, ...args) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding, maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
const git = (...args) => gitAs('utf8', ...args);
// -z: without it, Git writes a name with a quotation mark, a backslash or a
// line break inside quotation marks, and it no longer begins with its folder.
const namesOf = (command, ...args) => git(command, '-z', ...args).split('\0').filter(Boolean);
const asked = jsonOf('done.json', 'done.json');
const problems = [];
const allowed = allowedIn('.personalignore');
const shown = (name) => shownIf(name, allowed);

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
  line('User documentation', `${shown(asked.userDocumentation)}#12`, (v) => new RegExp(`${escaped}(#|/pull/)\\d+`).test(v));
}

for (const [what, text] of [['title', title], ['text', body]]) {
  if (notEnglish(text)) problems.push(`The pull request's ${what} is not in English. Quote German labels and texts of the app: "…" or \`…\`.`);
}

// Every name that is changed. A screen that is moved away is gone from where it
// was, like one that is deleted: Git would name only the new place. And
// .gitmodules can tell it to pass over a submodule.
const EVERY = ['--no-renames', '--ignore-submodules=none'];
const changed = namesOf('diff', '--name-only', ...EVERY, `${base}...HEAD`);
if ((asked.screens ?? []).some((pattern) => changed.some((file) => new RegExp(pattern, 's').test(file)))) {
  line('Design check', 'Mono and Colour, light and dark, 390 and 1280 wide; what could not be checked', words, false);
  line('Accessibility', 'what the check for barriers found, and what was looked at by hand: keyboard, names, large text; what could not be checked', words, false);
}

// Actions, in the workflows and in actions of our own, wherever they lie:
// "uses: name@what". Also as YAML may write it: with comments and lines in
// between, in brackets, and with a letter of "uses" as an escape. Behind a
// comment only what has a slash is one: a text can hold "uses: #" too.
const isFlow = (file) => /^\.github\/(workflows|actions)\/.*\.ya?ml$|(^|\/)action\.ya?ml$/s.test(file);
const USES = /(?:^|[\s{[,"'])uses["']?(?:\s|(?<=\s)#[^\n]*\n)*:(?:\s*|(?:\s|(?<=\s)#[^\n]*\n)*(?=["']?[^\s"'#,}]+\/))["']?([^\s"'#,}]+)/gm;
const ESCAPED = /\\(?:x|u00|U000000)(65|73|75)/g;
const actions = (text) => [...text.replace(ESCAPED, (_, code) => String.fromCharCode(parseInt(code, 16))).matchAll(USES)].map((m) => m[1]).filter((uses) => !uses.startsWith('./'));
const flows = namesOf('ls-files').filter(isFlow);
const used = new Map(flows.map((file) => [file, actions(readFileSync(file, 'utf8').replace(/^\s*#.*$/gm, ''))]));
// What only an action elsewhere used is new in a workflow: nothing ran it yet.
const onGitHub = (file) => /^\.github\/(workflows|actions)\//.test(file);
const before = namesOf('ls-tree', '-r', '--name-only', base).filter(isFlow).map((file) => [file, actions(git('show', `${base}:${file}`))]);
const isNewIn = (file, uses) => !before.some(([other, all]) => (onGitHub(other) || !onGitHub(file)) && all.includes(uses));

if (changed.some((file) => isOne(LIBRARIES, file)) || [...used].some(([file, all]) => all.some((uses) => isNewIn(file, uses)))) {
  line('Libraries', 'each new or raised one, what it is for, its licence, who keeps it, and whether it runs anything when it is installed', words);
}
// A tag can be moved to something else, a commit cannot.
for (const [file, all] of used) {
  for (const uses of all.filter((u) => !/@(sha256:)?[0-9a-f]{40,64}$/.test(u))) problems.push(`${shown(file)}: name "${shown(uses)}" by its commit, with the version behind it: uses: owner/name@<40 signs> # v1.2.3`);
}

// ---- What main got in the meantime ----

// New rules and a new build are for this change too. What only raises a
// library or an action is not one of them: those come too often.
const newer = new Set();
for (const row of git('log', '--no-merges', '--format=%H %ae', `HEAD..${base}`).split('\n').filter(Boolean)) {
  if (row.includes('dependabot[bot]')) continue;
  for (const f of namesOf('show', '--format=', ...EVERY, '--name-only', row.split(' ')[0])) if (isOne(RULES, f) || isOne(BUILD, f)) newer.add(shown(f));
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
// The lines that a diff adds. It comes as bytes (latin1), a sign for each: two
// names that are no UTF-8 would be the same name otherwise. No flag m: for it a
// line also ends at \r and U+2028, for Git only at \n. `quoted`: Git wrote the
// name with escapes, so it is not the name itself.
function addedIn(diff) {
  const found = [];
  for (const part of diff.split(/(?<=\n)(?=diff --git )/)) {
    const [head, ...hunks] = part.split(/(?<=\n)(?=@@ )/);
    const [, quote, name] = head.match(/\n\+\+\+ ("?)b\/([^\n]*?)"?\t?\n/) ?? [];
    if (!name) continue;
    const file = { name, quoted: quote !== '' };
    // It was no text and is one now: it was passed over before, so all of it
    // is looked at, also the lines that stayed.
    if (/\n-[^\n]*\0/.test(part)) {
      const whole = gitAs('latin1', 'cat-file', 'blob', head.match(/\nindex \w+\.\.(\w+)/)[1]);
      if (!whole.includes('\0')) {
        whole.split('\n').forEach((text, i) => found.push({ file, number: i + 1, text }));
        continue;
      }
    }
    for (const hunk of hunks) {
      let number = Number(hunk.match(/\+(\d+)/)[1]);
      for (const l of hunk.split('\n').slice(1).filter((x) => x.startsWith('+'))) found.push({ file, number: number++, text: l.slice(1) });
    }
  }
  return found;
}
const utf8 = (bytes) => Buffer.from(bytes, 'latin1').toString();
// What is in every one of the lists.
function inAll([first, ...others], key = (one) => one) {
  const sets = others.map((list) => new Set(list.map(key)));
  return first.filter((one) => sets.every((set) => set.has(key(one))));
}
for (const commit of git('log', '--format=%H', `${base}..HEAD`).split('\n').filter(Boolean)) {
  const short = commit.slice(0, 8);
  look(`The author of commit ${short}`, git('show', '-s', '--format=%an%n%ae%n%cn%n%ce', commit));
  look(`The message of commit ${short}`, git('show', '-s', '--format=%B', commit), older(commit) ? SESSION : undefined);
  // Of a merge, only what the merge itself changed. Git does not work that out
  // for three parents or more: there it is what is new against each of them.
  const parents = git('show', '-s', '--format=%P', commit).trim().split(' ');
  // A merge keeps the signed tag it took in, with who made it. Its signature is
  // left out: among so many random signs, something looks like a number.
  for (const [tag] of parents.length > 1 ? git('cat-file', 'commit', commit).matchAll(/^mergetag [^\n]*\n(?: (?!-----BEGIN )[^\n]*\n)*/gm) : []) look(`A signed tag in commit ${short}`, tag);
  const views = parents.length > 2 ? parents.map((parent) => ['diff', parent, commit]) : [['show', '--format=', '--diff-merges=remerge', commit]];
  const names = inAll(views.map((view) => namesOf(...view, ...EVERY, '--name-only')));
  for (const name of names) look(`A file's name in commit ${short}`, inParts(name));
  const hides = names.some((name) => shown(name) === HIDDEN);
  // --text and --no-textconv: no .gitattributes hides a file, or what it holds.
  const added = inAll(views.map((view) => addedIn(gitAs('latin1', ...view, ...EVERY, '--text', '--no-textconv', '--full-index', '--unified=0', '--inter-hunk-context=0', '--no-color', '--no-ext-diff', '--dst-prefix=b/'))), ({ file, number }) => `${number}:${file.name}`);
  // A picture is known by the zeros in what is added.
  const pictures = new Set(added.filter(({ text }) => text.includes('\0')).map(({ file }) => file.name));
  for (const { file, number, text } of added) {
    if (pictures.has(file.name) || /(^|\/)(package-lock\.json|go\.sum)$/.test(file.name)) continue;
    file.shown ??= hides && file.quoted ? HIDDEN : shown(utf8(file.name));
    look(`${file.shown}:${number} in commit ${short}`, utf8(text));
  }
}

for (const problem of new Set(problems)) complain(problem);
if (problems.length) {
  // Not process.exit: it drops what the reader has not taken yet.
  process.exitCode = 1;
  console.log('\nWhat each line is for: .claude/skills/definition-of-done/SKILL.md. After a change of the text this check runs again by itself.');
} else console.log('the definition of done is met, as far as a script can tell');
