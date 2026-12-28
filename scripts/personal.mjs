// What counts as personal information, for check-done.mjs and check-issue.mjs.
// It knows forms, not people: a family's names have to be seen by the review.
//
// This file is the same in every repository of the planner apps: carry a
// change to the others.
import { createHash } from 'node:crypto';

// Addresses that belong to nobody: machines, and the names kept for examples.
// (A name and a password in front of the host of a web address are no email either.)
const NOBODY = /(^|[.+_-])no-?reply@|@users\.noreply\.github\.com$|^git@|\.gserviceaccount\.com$|^support@github\.com$|@([a-z0-9-]+\.)*example\.[a-z]+$|\.(example|test|invalid|local|localhost)$|\.(png|jpe?g|svg|webp|gif|css|m?js|ts|json|ya?ml|md|service|timer|container|socket)$/i;
const HOMES = /^([a-z]+-planner|deploy|git|user|runner|root|vscode|codespace|node|linuxbrew|shared|you|name|me|username)$/i;

function isIban(text) {
  const s = text.replace(/\s/g, '');
  if (s.length < 15 || s.length > 34) return false;
  let rest = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) {
    for (const digit of String(parseInt(c, 36))) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

/** Whoever has it can open the session if that was ever shared: scripts/session.mjs gives a reference instead. */
export const SESSION = 'a link to an agent session, or its ID';

const KINDS = [
  // Also as Markdown or an address writes it, and the ID alone: 24 signs, both cases.
  [SESSION, /(?:(?:cse|session)(?:\\?_|%5F)|claude\.ai\/code\/)0[0-9A-Z]{20,}|(?<![0-9A-Z+])01[0-9A-Z]{22}(?![0-9A-Z+])/gi, (v) => /[a-z]/.test(v) && /[A-Z]/.test(v)],
  ['an email address', /(?<![a-z0-9._%+-]|:\/\/|:\/\/[^\s/@]{1,60}:)[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}/gi, (v) => !NOBODY.test(v)],
  ['a phone number', /(?<![\w+/=.])\+[1-9][\d ()/-]{7,20}\d(?![\w+/=])/g, (v) => /^\d{9,15}$/.test(v.replace(/\D/g, ''))],
  // As it is written in Germany, with a zero first: 0nnn nnnnnnn, 0nn/nnnnnnn.
  ['a phone number', /(?<![\w+/=.,:-])0[1-9]\d{1,3} ?[ /-] ?[1-9]\d{2,4}[ -]?\d{2,6}(?![\w+/=.:-])/g, (v) => /^\d{9,12}$/.test(v.replace(/\D/g, ''))],
  ['a bank account', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/gi, isIban],
  ['a home folder with a name', /(?:\/Users\/|\/home\/|[A-Z]:\\Users\\)([A-Za-z0-9][\w.-]*)/g, (_, name) => !HOMES.test(name)],
];

/** The kinds of personal information in a text; never the information itself. `allowed` holds SHA-256 fingerprints. */
export function personalIn(text, allowed = new Set()) {
  const found = new Set();
  for (const [kind, pattern, counts] of KINDS) {
    for (const match of text.matchAll(pattern)) {
      if (counts(match[0], match[1]) && !allowed.has(createHash('sha256').update(match[0]).digest('hex'))) found.add(kind);
    }
  }
  return [...found];
}
