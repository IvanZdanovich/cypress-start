---
paths:
  - '.claude/skills/**/SKILL.md'
  - '.claude/rules/**/*.md'
  - '.claude/agents/**/*.md'
---

# Intent

Produce guidance files whose entries a junior developer can read, cite, and check one at a time.
When entries conflict or none applies, choose the shorter and plainer form.

# Reasoning Principles

FOLLOW_TITLE_WITH_REASON — Follow each title with a body in a fixed order: why the action works, the tempting wrong move with what it breaks, then the cost.
Write the wrong move as "If you…, then…", and name a result a person would see happen. If you leave the wrong move out, a junior reader knows the rule but cannot spot it being broken. The cost tells the reader where the entry stops paying. Leave the cost out only where following the entry costs nothing.

OPEN_TITLE_WITH_ACTION — Open the title with the action to take, and put any "over", "rather than", or "never" clause after it.
"Prefer a rule to a skill" reads as an instruction. If you open with "Never put detail in a skill", the first move the reader sees is the wrong one. That is the move that gets copied. The cost is that a plain ban must be rewritten as the action that replaces it.

KEEP_ONE_INSTRUCTION — Keep one instruction per entry.
If a title needs "and" to stay true, it is two entries. Two merged instructions cannot be cited, checked, or removed one at a time. The cost is more entries counted against the budget.

WRITE_SIMPLE_ENGLISH — Write in simple English that a junior developer, who may read English as a second language, understands on the first read.
Use common words, sentences of at most 25 words, and no idioms, slang, or wordplay. Start no sentence with a bare participle such as "Skipped," or "Written first,". Write "If you skip this," instead, because the short form hides who does what. The cost is longer text.

REPLACE_SPECIALIST_TERMS — Replace a specialist term with plain words, and keep it only where tools or docs use that word.
Words a junior developer uses daily, like test, commit, branch, or function, need nothing. If you leave a word like "idempotent" or "frontmatter" unexplained, the reader stops there. Explain it in plain words where it first appears: "frontmatter (the settings block between `---` lines at the top of the file)". The cost is a few words, paid once.

# Output Shape

KEEP_SECTION_ORDER — Keep the sections in this order: `# Intent`, an optional `# Steps`, `# Reasoning Principles`, `# Output Shape`, `# Validation`.
Intent states the goal, and Steps say what to do first, so the reader can act before reading every reason. Principles settle the cases the steps leave open, Output Shape describes the result, and Validation tests it. If you mix steps in with principles, the order of the work is lost. The cost is a fixed layout, even for a short unit.

STATE_RESULT_IN_INTENT — State in `# Intent` the result the unit produces, then the way to lean when entries conflict or none applies.
Write one to three plain sentences, at most 60 words, with no tag. If there is no stated goal, a gap is filled by the nearest entry read word for word, and a conflict is settled by chance. The cost is those words on every load.

OPEN_ENTRY_WITH_TAG — Open each entry with a tag built from the title's first verb, an em dash, and one imperative sentence that stands on its own.
Write the tag in UPPER_SNAKE (capital words joined by underscores), at most 32 characters, with no articles, like `KEEP_ONE_INSTRUCTION`. Checks, steps, and other files cite the tag, so give it one meaning everywhere. If the tag drifts from its title, a reader who follows a citation lands on the wrong entry. The cost is that renaming a tag breaks every file that cites it.

LEAVE_PROSE_UNMARKED — Leave the prose unmarked: no bold, no italics, no bullets, no tables.
The tag at the head of the line is the one signal the reader needs. If you add markup to every entry, it marks nothing and makes the tag line harder to read. The cost is that a real table of values must move to a fenced example or a reference file.

WRITE_SHORT_BODY_BELOW — Write the body on the lines under the title, at most 80 words, and leave a blank line before the next entry.
Blank lines are the only separator once the markup is gone. If you run two entries together, the second title reads as part of the first entry's reasoning. The cost is that long reasoning does not fit and must move to a reference file beside the unit.

OPEN_STEPS_WITH_FLOW — Open `# Steps` with a `FLOW:` line naming three to seven single-verb steps, then give one entry per step, tagged with the step's verb.
Write `→` for the next step, `[X]` for an optional one, `A | B` for alternatives, and `↺ X` for a return. Open each step body with "Done when" and its result. If a step has no exit, the agent cannot tell when to move on. The cost is a fixed form, so work with no real order gets no Steps section.

ASK_ONLY_WHERE_PATH_SPLITS — Ask a question in a step only where the next action depends on a specific fact about the work.
Name the fact in the question, and lead each answer to a different action: "Can a file pattern name the files? If yes, write a rule." Use as many questions as there are real branches. If every answer leads to the same action, write a plain instruction, because a question with one outcome only slows the reader down. The cost is a longer step where the branches are real.

WRITE_CHECKS_AS_ONE_LINE — Write each check as one line tagged `<NAME>_CHECK`, opening with Confirm, Verify, or Run and ending in a condition that passes or fails.
Use the tested entry's tag as the name when a check tests one entry, so a rename carries the check with it. If a check is written as a trait, nobody runs it. The cost is that a judgment with no pass or fail condition stays a principle.

HOLD_ENTRY_BUDGET — Hold a rule to 15 entries and a skill or an agent to 60, counting everything outside `# Validation`.
Both kinds of file load in full on every match. If a file grows past that count, it takes the room the task needs. The cost is that true guidance past the count must be dropped, split into another unit, or moved to a reference file.

ADD_EXAMPLE_ONLY_IF_AMBIGUOUS — Add a fenced example only where the sentences leave a real ambiguity, such as the shape of a new kind of entry.
If an example repeats what the body already says, it spends the reader's attention on agreement. The cost is fewer examples for a reader who learns best from them.

# Validation

TITLE_CHECK — Confirm every title is one imperative sentence readable without its body.
OPEN_TITLE_WITH_ACTION_CHECK — Confirm no title opens with Never, Avoid, Do not, Don't, or No.
FOLLOW_TITLE_WITH_REASON_CHECK — Confirm each body outside `# Steps` gives the reason, the wrong move as "If you…", and the cost, in that order, unless following costs nothing.
AVOIDED_MOVE_CHECK — Confirm no body sentence states a wrong move as an order, such as "Keep X in a skill and every session pays".
CONCRETE_FAILURE_CHECK — Confirm each named failure is something a person would see happen, such as "the rule never loads".
BODY_CHECK — Confirm each body runs one to four sentences and stays at or under 80 words.
OPEN_ENTRY_WITH_TAG_CHECK — Verify every tag is UPPER_SNAKE, unique in the file, at most 32 characters, and opens with its title's first verb.
REFERENCE_CHECK — Verify every tag cited in a body sits in backticks and names an entry in this file, not one moved to another unit.
OPEN_STEPS_WITH_FLOW_CHECK — Verify every step in `FLOW:` has one entry, every step entry appears in `FLOW:`, and every step body opens with "Done when".
ASK_ONLY_WHERE_PATH_SPLITS_CHECK — Confirm every question in a step names the fact it depends on and has at least two answers leading to different actions.
KEEP_SECTION_ORDER_CHECK — Confirm the sections appear in `KEEP_SECTION_ORDER` order, with `# Intent` in every unit, and carry no `##` subheadings.
STATE_RESULT_IN_INTENT_CHECK — Confirm `# Intent` holds one to three untagged sentences, at most 60 words, naming the result and the way to lean in a conflict.
LEAVE_PROSE_UNMARKED_CHECK — Confirm the file carries no bold, italic, bullet, or table markup outside a fenced example.
SPACING_CHECK — Confirm a blank line follows every entry that carries a body.
HOLD_ENTRY_BUDGET_CHECK — Confirm the file holds at most 15 entries as a rule, or 60 as a skill or an agent, outside `# Validation`.
WRITE_SIMPLE_ENGLISH_CHECK — Confirm every sentence holds at most 25 words, opens with no bare participle, and carries no idiom, slang, or wordplay.
REPLACE_SPECIALIST_TERMS_CHECK — Confirm every term beyond what a junior developer knows is replaced, or explained in plain words where it first appears.
BUILD_CHECK — Run `npm run validate` in a repo that defines it, and confirm it reports no problem for this file.
