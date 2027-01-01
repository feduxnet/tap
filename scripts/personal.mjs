// What counts as personal information, and how the checks say something without
// printing it: for check-done.mjs, check-issue.mjs, check-languages.mjs and
// claude.mjs. It knows forms, not people: a family's names have to be seen by
// the review.
//
// This file is the same in every repository of the planner apps: carry a
// change to the others.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

// Addresses that belong to nobody: machines, and the names kept for examples.
// (A name and a password in front of the host of a web address are no email either.)
const NOBODY = /(^|[.+_-])no-?reply@|@users\.noreply\.github\.com$|^git@|\.gserviceaccount\.com$|^support@github\.com$|@([a-z0-9-]+\.)*example\.[a-z]+$|\.(example|test|invalid|local|localhost)$/i;
const EMAIL = /(?<![a-z0-9._%+-]|:\/\/|:\/\/[^\s/@]{1,60}:)[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}/gi;
// "icon@2x.png" looks like an address and is a file. So is an address with an
// ending behind it: then the address is what stands before the ending. The size
// of a picture and a version are none: icon@2x.dark.png, home@390px.de.png, name@1.2.3-rc.beta.md.
const ENDINGS = /(\.(min|png|jpe?g|svg|webp|gif|css|m?js|ts|json|ya?ml|md|service|timer|container|socket)){1,9}(?<!\.min)$/i;
const SIZE_OR_VERSION = /@(\d+(\.\d+)?x\d*|\d+(px|w)|v\d+|\d+\.(\d+|x))[.-]/i;
function address(found) {
  const before = found.replace(ENDINGS, '');
  const value = before === found ? found : !SIZE_OR_VERSION.test(before) && before.match(EMAIL)?.[0];
  return value && !NOBODY.test(value) && value;
}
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

// The form, and what of it counts: the value itself, or true for all that was found.
const KINDS = [
  // Also as Markdown or an address writes it, and the ID alone: 24 signs, both cases.
  [SESSION, /(?:(?:cse|session)(?:\\?_|%5F)|claude\.ai\/code\/)0[0-9A-Z]{20,}|(?<![0-9A-Z+])01[0-9A-Z]{22}(?![0-9A-Z+])/gi, (v) => /[a-z]/.test(v) && /[A-Z]/.test(v)],
  ['an email address', EMAIL, address],
  ['a phone number', /(?<![\w+/=.])\+[1-9][\d ()/-]{7,20}\d(?![\w+/=])/g, (v) => /^\d{9,15}$/.test(v.replace(/\D/g, ''))],
  // As it is written in Germany, with a zero first: 0nnn nnnnnnn, 0nn/nnnnnnn.
  ['a phone number', /(?<![\w+/=.,:-])0[1-9]\d{1,3} ?[ /-] ?[1-9]\d{2,4}[ -]?\d{2,6}(?![\w+/=.:-])/g, (v) => /^\d{9,12}$/.test(v.replace(/\D/g, ''))],
  ['a bank account', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/gi, isIban],
  ['a home folder with a name', /(?:\/Users\/|\/home\/|[A-Z]:\\Users\\)([A-Za-z0-9][\w.-]*)/g, (_, name) => !HOMES.test(name)],
];

// As a link is read: "%40" is an "@", "%20" a space, also if the "%" is written
// as "%25" itself. Each byte by itself: decodeURIComponent stops at what is no UTF-8.
// A space goes before a number right after a "=", where it would count as a part of
// a longer word; in code such as "x=+1…" it does not.
const readable = (text) => text
  .replace(/=(?=%(?:25)*2B\d)/gi, '= ')
  .replace(/%(?:25)*([0-9a-f]{2})/gi, (_, byte) => String.fromCharCode(parseInt(byte, 16)))
  .replace(/(?:[?&]|&amp;)[\w.-]+=(?=[+\d])/g, '$& ');
// Behind a "?", a "+" can be a space or itself: both are looked at.
const query = (text) => text.replace(/\?[^\s#"'<>)]*/g, (part) => part.replace(/(?<!=)\+/g, ' '));
const readings = (text) => new Set([text, readable(text), readable(query(text))]);

/** The kinds of personal information in a text; never the information itself. `allowed` holds SHA-256 fingerprints. */
export function personalIn(text, allowed = new Set()) {
  const found = new Set();
  for (const reading of readings(text)) {
    for (const [kind, pattern, counts] of KINDS) {
      for (const match of reading.matchAll(pattern)) {
        const value = counts(match[0], match[1]);
        if (value && !allowed.has(createHash('sha256').update(value === true ? match[0] : value).digest('hex'))) found.add(kind);
      }
    }
  }
  return [...found];
}

/** The name of a file as personalIn has to see it: a number beside a slash, a dot or a comma is none in a text, but here each part counts by itself too. */
export const inParts = (name) => [name, ...[...readings(name)].map((one) => one.replace(/[/.,]/g, '\n'))].join('\n');

/** The fingerprints of what is made up and may stand here, from .personalignore. */
export const allowedIn = (file) => new Set(existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((l) => /^[0-9a-f]{64}$/.test(l)) : []);

// ---- Messages in the log of a run ----

// One line, whatever it holds: a line break in a file's name would start a line
// that GitHub reads as a command. Also for what stops a script.
const oneLine = (text) => text.replace(/\p{Cc}/gu, ' ');
export const complain = (problem) => console.log(`::error::${oneLine(problem.replace(/%/g, '%25'))}`);
// What was found as personal is never printed, a name neither: everybody can
// read the log of a public repository. Also as it looks in one line.
const mayBeShown = (text, allowed) => [text, oneLine(text)].every((one) => !personalIn(inParts(one), allowed).length);
export const HIDDEN = '(a name that is not shown)';
export const shown = (name, allowed) => (mayBeShown(name, allowed) ? name : HIDDEN);
/** An error that nobody caught is said like any other problem, with the line of `script` it comes from. */
export const complainWhenStopped = (script) => process.on('uncaughtException', (e) => {
  // Only the message: the lines below it hold the folder of this script.
  const where = e.stack.match(new RegExp(`${script}:\\d{1,4}\\b`))?.[0] ?? 'no line known';
  complain(`The check stopped: ${mayBeShown(e.message) ? e.stack : `why is not shown, it holds something personal (${where})`}`);
  process.exitCode = 1;
});
/** The errors of JSON.parse quote the text. */
export function jsonOf(path, what) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error(`${what} cannot be read`);
  }
}
