#!/usr/bin/env node
// Checks that every document of this repository is there in every language,
// and says the same in each: the same headings, lists, tables, commands,
// names in code and links. It cannot check the words.
//
// What there is to check stands in languages.json at the repository's root:
//   languages      code → its own name, in the order of the line at the top
//   documents      each document → the language it is written in first
//   notTranslated  file, or folder with a slash at the end → why it is in one language
//
// The document written first has the plain name (guide.md); a translation
// has its language in the name, beside it (guide.de.md). Pictures and
// diagrams with words in them follow the same rule (plan.png, plan.en.png).
//
//   node scripts/check-languages.mjs        check
//   node scripts/check-languages.mjs --fix  write the line that leads to the other languages
//
// This file is the same in every repository of the planner apps: carry a
// change to the others.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedIn, complain, complainWhenStopped, jsonOf, shown } from './personal.mjs';

complainWhenStopped('check-languages.mjs');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { languages, documents, notTranslated = {} } = jsonOf(join(root, 'languages.json'), 'languages.json');
const codes = Object.keys(languages);
const fix = process.argv.includes('--fix');
const problems = [];
const allowed = allowedIn(join(root, '.personalignore'));
const say = (value) => shown(String(value), allowed);
// problem`${file}: …`: a name, a link or a word in code that holds something personal is not said.
const problem = (words, ...values) => problems.push(String.raw({ raw: words }, ...values.map(say)));

const inLanguage = (file, lang, first) => (lang === first ? file : file.replace(/(\.[a-z0-9]+)$/, `.${lang}$1`));
// "guide.de.md" → "guide.md", for any of the languages.
const plain = (file) => file.replace(new RegExp(`\\.(?:${codes.join('|')})(\\.[a-z0-9]+)$`), '$1');
const read = (file) => readFileSync(join(root, file), 'utf8');

// The line under the title that leads to the other languages.
const switcher = (file, lang, first) =>
  codes.map((code) => (code === lang ? languages[code] : `[${languages[code]}](${basename(inLanguage(file, code, first))})`)).join(' · ');

// The address GitHub gives a heading: lower case, signs dropped, spaces as hyphens.
const slug = (heading) =>
  heading.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

function parse(text) {
  const fences = [];
  const lines = [];
  let open = null;
  for (const line of text.split('\n')) {
    const mark = line.match(/^\s*(`{3,}|~{3,})\s*(\S*)/);
    if (open) {
      if (mark && mark[1].startsWith(open.mark) && !mark[2]) open = null;
      else open.lines.push(line);
    } else if (mark) {
      open = { mark: mark[1], kind: mark[2], lines: [] };
      fences.push(open);
    } else lines.push(line);
  }
  const prose = lines.join('\n');
  const bare = prose.replace(/(`+)(?:(?!\1)[\s\S])+?\1/g, '');
  const headings = lines.filter((l) => /^#{1,6}\s/.test(l));
  const anchors = new Set();
  const seen = new Map();
  for (const h of headings) {
    const name = slug(h.replace(/^#+\s+/, ''));
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    anchors.add(n ? `${name}-${n}` : name);
  }
  for (const [, id] of prose.matchAll(/<a (?:id|name)="([^"]+)"/g)) anchors.add(id);
  return {
    anchors,
    headings: headings.map((h) => h.match(/^(#+)\s+((?:\d+[.\d]*)?)/).slice(1).join(' ').trim()),
    rows: lines.filter((l) => /^\s*\|/.test(l)).length,
    items: lines.filter((l) => /^\s*(?:[-*+]|\d+[.)])\s/.test(l)).length,
    fences: fences.map((f) => f.kind),
    // Commands and settings are the same in every language; their comments are not, and neither are drawings.
    commands: fences.filter((f) => f.kind && !/^(text|output|mermaid|md|markdown)$/.test(f.kind)).map((f) => f.lines.map((l) => l.replace(/(^|\s)(?:#|\/\/).*$/, '').trimEnd()).filter(Boolean).join('\n')),
    code: new Set([...prose.matchAll(/(`+)((?:(?!\1)[\s\S])+?)\1/g)].map((m) => m[2].replace(/\s+/g, ' ').trim())),
    links: [...bare.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]),
    pictures: [...bare.matchAll(/!\[[^\]]*\]\(\s*([^)\s]+)/g)].map((m) => m[1]),
  };
}

const parsed = new Map();
const parseFile = (file) => parsed.get(file) ?? (parsed.set(file, parse(read(file))), parsed.get(file));
const outside = (target) => /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//');
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// 1. Every document is known, so that a new one is not forgotten.
// -z: without it, Git writes some names in quotation marks, and those are no files.
const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '*.md'], { cwd: root, encoding: 'utf8' }).split('\0').filter((f) => f && existsSync(join(root, f)));
const excused = (file) => Object.keys(notTranslated).some((p) => (p.endsWith('/') ? file.startsWith(p) : file === p));
for (const file of tracked) {
  if (excused(file) || file in documents) continue;
  if (plain(file) !== file && plain(file) in documents) continue;
  problem`${file}: languages.json does not name it: put it under "documents", or under "notTranslated" with the reason`;
}

for (const [file, first] of Object.entries(documents)) {
  if (!(first in languages)) { problem`languages.json: ${file} is in "${first}", which is not one of the languages`; continue; }
  if (!existsSync(join(root, file))) { problem`${file}: languages.json names it, and it is not there`; continue; }
  const original = parseFile(file);
  for (const lang of codes) {
    const own = inLanguage(file, lang, first);
    if (!existsSync(join(root, own))) { problem`${own}: missing (${languages[lang]} of ${file})`; continue; }

    // 2. The line that leads to the other languages, under the title.
    const lines = read(own).split('\n');
    const title = lines.findIndex((l) => /^# /.test(l));
    const wanted = switcher(file, lang, first);
    if (lines[title + 2] !== wanted) {
      if (fix && title >= 0) {
        // An older line, with other languages, gives way.
        const old = Object.values(languages).some((name) => (lines[title + 2] ?? '').split(' · ').some((part) => part === name));
        lines.splice(title + 1, old ? 2 : 0, '', wanted);
        writeFileSync(join(root, own), lines.join('\n'));
        parsed.delete(own);
      } else problem`${own}: the third line must be: ${wanted}`;
    }

    // 3. Every link leads somewhere, and stays in its language.
    const page = parseFile(own);
    for (const target of page.links) {
      if (outside(target)) continue;
      const [path, anchor] = target.split('#').map(decodeURIComponent);
      const to = path ? posix.normalize(posix.join(posix.dirname(own), path)) : own;
      if (!existsSync(join(root, to))) { problem`${own}: ${target} leads to no file`; continue; }
      const base = plain(to);
      if (base !== plain(own) && base in documents && to !== inLanguage(base, lang, documents[base])) problem`${own}: ${target} leads to another language`;
      if (anchor && to.endsWith('.md') && !parseFile(to).anchors.has(anchor)) problem`${own}: ${target} leads to no heading`;
    }

    // 4. The same document: compared with the one written first.
    if (lang === first) continue;
    if (!same(original.headings, page.headings)) {
      const at = original.headings.findIndex((h, i) => h !== page.headings[i]);
      problem`${own}: other headings than ${file} (${page.headings.length}, not ${original.headings.length}; the first that differs is number ${(at < 0 ? original.headings.length : at) + 1})`;
    }
    if (original.rows !== page.rows) problem`${own}: ${page.rows} table rows, ${file} has ${original.rows}`;
    if (original.items !== page.items) problem`${own}: ${page.items} list items, ${file} has ${original.items}`;
    if (!same(original.fences, page.fences)) problem`${own}: other code blocks than ${file}`;
    else original.commands.forEach((c, i) => { if (c !== page.commands[i]) problem`${own}: code block ${i + 1} with commands differs from ${file}`; });
    const missing = [...original.code].filter((c) => !page.code.has(c) && ![...page.code].some((p) => plain(p) === plain(c)));
    if (missing.length) problem`${own}: not in it as code, but in ${file}: ${missing.slice(0, 8).map((c) => say(`\`${c}\``)).join(', ')}${missing.length > 8 ? ` and ${missing.length - 8} more` : ''}`;
    // A page of a site that has a folder for each language, such as the help, is the same page in all of them.
    const samePage = (l) => plain(outside(l) ? l.split('/').filter((part) => !codes.includes(part)).join('/') : l);
    // Looked at as it is written: without its language, an address may no longer look like one.
    const sayable = new Map();
    const short = (l) => {
      const page = samePage(l.split('#')[0]);
      sayable.set(page, say(l) === l ? page : say(l));
      return page;
    };
    const targets = (p) => p.links.map(short).filter((l) => !codes.some((c) => l === basename(inLanguage(file, c, first)))).sort();
    if (!same(targets(original), targets(page))) {
      const [a, b] = [targets(original), targets(page)];
      problem`${own}: other links than ${file}: ${[...a.filter((l) => !b.includes(l)).map((l) => `without ${sayable.get(l)}`), ...b.filter((l) => !a.includes(l)).map((l) => `with ${sayable.get(l)}`)].join(', ') || 'one of them more often'}`;
    }
    for (const picture of page.pictures) if (!outside(picture) && plain(picture) === picture) problem`${own}: ${picture} is the picture of ${file}; take one in ${languages[lang]}`;
  }
}

if (problems.length) {
  problems.forEach(complain);
  console.log(`\n${problems.length} problem${problems.length === 1 ? '' : 's'}.`);
  // Not process.exit: it drops what the reader has not taken yet.
  process.exitCode = 1;
} else console.log(`languages: ${Object.keys(documents).length} documents, each in ${Object.values(languages).join(' and ')}.`);
