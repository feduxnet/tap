#!/usr/bin/env node
// Finds German in what agents and workflows write on GitHub: pull requests,
// issues and comments are in English there. It counts common words, line by
// line; other languages it does not know. Quoted German is fine: a label or a
// text of the app in "…", „…“ or `…`, a block of code, a line that begins
// with ">".
//
//   node scripts/english.mjs    what to answer to the comment in GitHub's
//                               event; nothing if it is in English
//
// Used by check-done.mjs, check-issue.mjs, claude.mjs and the workflow issues.
//
// This file is the same in every repository of the planner apps: carry a
// change to the others. Its test is where the originals are.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Words of both languages count for neither: die, was, war, hat, in, an, am, so, also, bin, man, will.
const GERMAN = new Set('aber alle allem allen alles als auch auf aus behoben bei beim bis bitte da damit dann das dass dem den denn der des deshalb diese diesem diesen dieser dieses doch dort durch ein eine einem einen einer eines er es fehler für gegen gibt habe haben ich ihr ihre im immer ist jede jeder jetzt kann kein keine keinen können mehr mit muss müssen nach nicht nichts noch nur ob oder ohne schon sehr sich sie sind über um und uns unter vom von vor weil wenn werden wie wir wird wurde zu zum zur zwei'.split(' '));
const ENGLISH = new Set('a about after all and are as at be because been before but by can does for from has have if into is it its no not of on one only or same than that the their them then there they this to two were what when where which who will with without'.split(' '));

const QUOTED = [/```[\s\S]*?(```|$)/g, /~~~[\s\S]*?(~~~|$)/g, /<!--[\s\S]*?(-->|$)/g, /^\s*>.*$/gm, /`[^`\n]*`/g, /\]\([^)\n]*\)/g, /https?:\/\/\S+/g, /„[^“”"\n]*[“”"]/g, /“[^”\n]*”/g, /"[^"\n]*"/g];

export function notEnglish(text) {
  const own = QUOTED.reduce((rest, quoted) => rest.replace(quoted, ' '), text ?? '');
  return own.split('\n').some((line) => {
    // Not what is all in capitals: MIT is a licence, DER a format.
    const words = line.replace(/\p{Lu}{2,}/gu, ' ').toLowerCase().match(/\p{L}+/gu) ?? [];
    const german = words.filter((w) => GERMAN.has(w)).length;
    return german >= 2 && german > words.filter((w) => ENGLISH.has(w)).length;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { comment } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  if (notEnglish(comment.body)) console.log('This comment by an agent is not in English. What agents write on GitHub is in English, in whatever language they were asked: please edit it. German labels and texts of the app may be quoted.');
}
