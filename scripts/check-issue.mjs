#!/usr/bin/env node
// Looks whether an issue says enough to be worked on, and prints what to
// answer; nothing if all is there. A fault needs "What happens", "Where" and
// "How to see it again"; a task "What", "Why", "Other repositories" and "Done
// when": as headings or in bold, as the templates have them. One that an agent
// wrote, through an app, is in English.
//
//   ISSUE_TITLE=… ISSUE_BODY=… node scripts/check-issue.mjs
//
// On GitHub it reads them from the event: a run's log shows every variable,
// also what somebody is then told to take out.
//
// This file is the same in every repository of the planner apps: carry a
// change to the others. Its test is where the originals are.
import { readFileSync } from 'node:fs';
import { notEnglish } from './english.mjs';
import { personalIn } from './personal.mjs';

const { ISSUE_TITLE, ISSUE_BODY, GITHUB_EVENT_PATH } = process.env;
const event = ISSUE_BODY === undefined && GITHUB_EVENT_PATH ? JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8')).issue : {};
const title = ISSUE_TITLE ?? event.title ?? '';
const body = ISSUE_BODY ?? event.body ?? '';
const FAULT = { 'What happens': /^what happen(s|ed)$/, Where: /^where$/, 'How to see it again': /^how to see it again$/ };
const TASK = { What: /^what$/, Why: /^why$/, 'Other repositories': /^other repositories$/, 'Done when': /^done when$/ };

// Label → what stands under it.
const parts = new Map();
const known = (name) => [...Object.values(FAULT), ...Object.values(TASK)].some((k) => k.test(name));
let label = null;
let level = 0;
let fenced = false;
for (const line of body.replace(/<!--[\s\S]*?(-->|$)/g, '').split(/\r?\n/)) {
  // Inside a block of code a "#" is a comment, not a heading.
  const fence = /^\s*(```|~~~)/.test(line);
  if (fence) fenced = !fenced;
  const start = fence || fenced ? null : line.match(/^#{1,6}\s+(.+?)\s*:?\s*$/) ?? line.match(/^\s*\*\*(.+?):?\*\*:?(.*)$/);
  const name = start?.[1].replace(/:$/, '').trim().toLowerCase();
  const depth = line.match(/^#+/)?.[0].length ?? 7;
  // A smaller heading, or other words in bold, belong to the part above.
  if (start && (known(name) || depth <= level)) {
    label = name;
    level = depth === 7 ? 0 : depth;
    parts.set(label, start[2] ?? '');
  } else if (label !== null) parts.set(label, `${parts.get(label)}\n${line}`);
}
const missing = (kind) => Object.entries(kind).filter(([, name]) => ![...parts].some(([l, text]) => name.test(l) && /[\p{L}\p{N}]{2}/u.test(text))).map(([name]) => name);

const fault = missing(FAULT);
const task = missing(TASK);
const nothing = (kind, gone) => gone.length === Object.keys(kind).length;
// What it has more parts of is what it is meant to be.
const isTask = Object.keys(TASK).length - task.length > Object.keys(FAULT).length - fault.length;
const list = (names) => names.map((n) => `**${n}**`).join(', ');
const answer = [];
if (fault.length && task.length) {
  if (nothing(FAULT, fault) && nothing(TASK, task)) answer.push(`This issue cannot be worked on yet. A fault says ${list(Object.keys(FAULT))}; a task says ${list(Object.keys(TASK))}. Each is a heading with a few words under it.`);
  else answer.push(`This issue is not complete yet. Missing: ${list(isTask ? task : fault)}. Each is a heading with a few words under it.`);
}
if (event.performed_via_github_app && notEnglish(`${title}\n${body}`)) answer.push('An agent wrote this issue, and it is not in English. Please put the title and the text into English; German labels and texts of the app may be quoted.');
const personal = personalIn(`${title}\n${body}`);
if (personal.length) answer.push(`It seems to hold personal information (${personal.join(', ')}). Please take it out, and delete the old version too: "edited" above the text → the version → Delete revision.`);
if (answer.length) console.log(answer.join('\n\n'));
