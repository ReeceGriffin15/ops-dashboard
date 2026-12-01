---
name: harden
description: Run a ticket through the auditor, fixer and verifier subagents in order, then check the result. Takes a ticket path, for example /harden docs/tickets/TODO-232.md.
argument-hint: <path to a ticket, e.g. docs/tickets/TODO-232.md>
---

# Harden

Runs one ticket through the three project subagents in `.claude/agents/`, one after
the other, and reports a short summary of each. Built for backend hardening tickets
like TODO-232; it works for any ticket that fits the auditor, fixer, verifier split.

The ticket path is the argument: `$ARGUMENTS`

## Preconditions

- `$ARGUMENTS` is a path to a file under `docs/tickets/`. If it is empty or the file
  does not exist, stop and ask for the path. Do not guess a ticket.
- You are at the repository root (`pom.xml` and `package.json` present) and
  `node_modules/` exists. If not, run `npm install` first and say so.
- Read the ticket first. Its **Fences** section wins over anything else (for example
  "pom.xml is frozen", "frontend only"). If the ticket and the chat disagree, say so.
- Do not stash or discard anything in the working tree.

## Steps

Run the agents one at a time, in the foreground, because each one needs the previous
one's output. Never run them in parallel.

1. **auditor** (read-only). Pass the ticket path. Ask for the table of entry points
   and the list of tests that document the current behaviour, nothing else.
2. **fixer**. Pass the ticket path, the ticket's fences, and the auditor's table. It
   changes `src/main` only and finishes with `./mvnw compile`, not the full suites.
   Tests that documented the old behaviour will fail until step 3; tell it so.
3. **verifier**. Pass the ticket, the auditor's table and the fixer's list of changed
   files. It changes `src/test` only: rewrite, do not delete, the tests that
   documented the old behaviour, and add one test per acceptance criterion plus the
   ticket's named edge cases. Give it the baselines explicitly, read from
   `.claude/skills/release-check/SKILL.md` (the agent file may carry an older
   number). A count below baseline is a failure to investigate.
4. **Check it yourself.** Do not just repeat the verifier's report: run `./mvnw test`
   and `npm test` and read the two count lines. Check `git status` and confirm
   `pom.xml` and `package.json` were not touched.
5. If the ticket's definition of done asks for a live check (restart the app and
   `curl` an example), do it: restart on the `demo` profile and show the response.

## Constraints

- Never edit, skip or delete a test to make the suite pass.
- Never touch `pom.xml` or `package.json` unless the ticket explicitly allows it.
- A count below the release-check baseline is a **FAIL**, even if everything passed.
- If an agent fails or contradicts the ticket, stop and report; do not skip ahead.
- Do not commit, push or open a PR from this skill unless the user asks.

## Output format

One short block per agent, each under ten lines, then the check:

```
Auditor:  <entry points found, what was unchecked, tests that pin old behaviour>
Fixer:    <files changed, one line each>
Verifier: <tests rewritten and added>
Check:    Java <n> run, <f> failures, <e> errors (baseline <b>)  PASS|FAIL
          Jest <n> passed, <t> total (baseline <b>)              PASS|FAIL
          Live check: <the curl and its status, or "not requested">
Notes:    <anything surprising, or "none">. Include if a baseline is now stale.
```
