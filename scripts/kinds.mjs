// Which files hold rules, and which the build: what others changed there
// concerns every pull request, whatever it is about. And which say what is
// taken from others. Used by check-done.mjs
// and work-of-others.mjs. The flag s: a name can hold a line break.
//
// This file is the same in every repository of the planner apps: carry a
// change to the others. Its test is where the originals are.
export const RULES = [/(^|\/)(AGENTS|CLAUDE)\.md$/, /^\.claude\//, /^arch\//, /^docs\/(arc42\/|threat-model|ways-of-working|decisions)/, /^design-system\/(GUIDE|docs\/)/, /^done\.json$/, /^\.github\/.*\.md$/s];
export const BUILD = [/^\.github\/.*\.ya?ml$/s, /(^|\/)(Makefile|Containerfile|Dockerfile|Package\.swift|package\.json|go\.mod|knip\.json)$/, /^scripts\//, /^languages\.json$/];
export const LIBRARIES = [/(^|\/)(package(-lock)?\.json|go\.(mod|sum)|Package\.(swift|resolved)|Containerfile|Dockerfile)$/];
export const isOne = (kind, file) => kind.some((pattern) => pattern.test(file));
