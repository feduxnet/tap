#!/usr/bin/env node
// The reference of an agent session, for the line "Agent session:" of a pull
// request: from it the owner finds the session again, and nobody else gets
// anything they could open. A link would show a session that was shared by
// mistake to everybody who can read the pull request.
//
//   node scripts/session.mjs                    prints the line for this session
//   … | node scripts/session.mjs 0a1b2c3d4e5f   prints the link of that session,
//       if it is in the list that is put in: any text with the IDs of the
//       owner's sessions. Never publish what this prints.
//
// It is the beginning of a SHA-256 over the session's ID, so nothing has to be
// kept: a session that was stopped, archived or goes on later has the same one.
//
// This file is the same in every repository of the planner apps: carry a
// change to the others. Its test is where the originals are.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// The same session is cse_… inside the machine and session_… in its address.
const bare = (id) => id.replace(/^(cse|session)_/, '');
const reference = (id) => createHash('sha256').update(`planner-apps session ${bare(id)}`).digest('hex').slice(0, 12);
const stop = (why) => {
  console.error(why);
  process.exit(1);
};

const wanted = process.argv[2];
if (wanted === undefined) {
  const id = process.env.CLAUDE_CODE_REMOTE_SESSION_ID;
  if (!id) stop('There is no cloud session here. Write "Agent session: not needed, because …" with the reason.');
  console.log(`Agent session: ${reference(id)}`);
} else {
  if (!/^[0-9a-f]{12}$/.test(wanted)) stop('A reference has 12 signs, 0-9 and a-f.');
  const ids = readFileSync(0, 'utf8').match(/(?:cse|session)_[0-9A-Za-z]+/g) ?? [];
  const id = ids.find((i) => reference(i) === wanted);
  if (!id) stop(`None of the ${new Set(ids.map(bare)).size} sessions in the list has this reference.`);
  console.log(`https://claude.ai/code/session_${bare(id)}`);
}
