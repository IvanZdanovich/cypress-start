---
paths:
  - '.claude/skills/**/SKILL.md'
  - '.claude/skills/**/references/*.md'
  - '.claude/rules/**/*.md'
  - '.claude/agents/**/*.md'
---

# Intent

Produce guidance files whose points an agent can act on from the key alone, and a junior developer can review one at a time.
When entries conflict or none applies, choose the shorter and more exact form.

# Reasoning Principles

KEY_STATES_WHOLE_RULE_IN_EXACT_DOMAIN_TERMS — Name the API, metric, or file, then the required state, then the condition or wrong option.
Wrong: `KEEP_LCP_IMAGE_EAGER` hides which attribute to set. `LCP_IMG_FETCHPRIORITY_HIGH_NOT_LAZY` says it.
Check: with the lines below hidden, a reader who knows the domain can act on the key.

DESCRIPTION_ONE_SENTENCE_MAX_20_WORDS_ADDS_TO_KEY — It holds the reason, the scope, or an exception; 20 words is a starting point.
Wrong: repeat the key in plain words. The reader pays for the sentence twice and learns nothing.
Check: the description states a fact the key does not hold.

WRONG_LINE_TEMPTING_MOVE_PLUS_VISIBLE_RESULT — The contrary example lets a reader spot the rule being broken.
Wrong: write "bad performance". Write what a person sees instead: "INP was 352 ms, against 32 ms with `memo`".
Check: each `Wrong:` line names a move somebody would make, and a result somebody would see.

CHECK_LINE_PASSES_OR_FAILS_ON_THE_OUTPUT — A search, a command, or one look at the output answers it.
Wrong: "Check: the code is clean". Nobody can say it failed, so nobody runs it.
Check: each `Check:` line ends in a condition that is true or false.

WHY_AND_COST_LINES_ONLY_IF_THEY_CHANGE_A_DECISION — `Why:` and `Cost:` are optional lines after `Check:`.
Wrong: add "Cost: a few more words" to every point. The one cost that matters is lost among them.
Check: removing the line would change what a reader does in some case.

ONE_RULE_PER_POINT — Two merged rules cannot be cited, checked, or removed one at a time.
Wrong: `PIN_VERSION_AND_RUN_AUDIT`. A project that drops the audit also loses the pin.
Check: the point still reads as one rule when a project drops its neighbours.

SIMPLE_ENGLISH_BELOW_KEYS_SENTENCES_MAX_25_WORDS — Agents read keys, but people review the rest, often in a second language.
Wrong: open a sentence with a bare participle such as "Skipped,", or use an idiom. The reader cannot tell who does what.
Check: no sentence outside a key is over 25 words or holds an idiom, slang, or wordplay.

SPECIALIST_TERM_EXPLAINED_AT_FIRST_USE_EXCEPT_IN_KEYS — Words a junior developer uses daily, like commit or branch, need nothing.
Wrong: write "idempotent" with no explanation. A junior reviewer stops there.
Check: each other term is explained where it first appears, like "frontmatter (the settings between the `---` lines)".

OLD_FORMAT_UNIT_CONVERTED_WHOLE_NEVER_MIXED — A unit with verb-first tags and "The cost is" bodies stays valid until you convert it.
Wrong: add one new-format point to an old unit. Half of its rules then have no `Check:` line, and readers must know two formats.
Check: either every point of the unit has a `Wrong:` line, or none has.

# Output Shape

POINT_IS_KEY_DESCRIPTION_WRONG_CHECK — Write each point in this form, with a blank line after it and at most 80 words below.
Wrong: write a paragraph under the key. The reader must search it for the one line needed.
Check: every line below the key opens with `Wrong:`, `Check:`, `Why:`, or `Cost:`.

```text
USEDEFERREDVALUE_CONSUMER_REQUIRES_MEMO — Without `memo`, the child still re-renders during the urgent update.
Wrong: pass the deferred value to a plain component. INP was 352 ms, against 32 ms with `memo`.
Check: each component that receives a deferred value is memoized.
```

KEY_UPPER_SNAKE_MAX_60_CHARS_UNIQUE_IN_UNIT — Steps, checks, and other files cite the key; 60 characters is a starting point.
Wrong: rename a key and leave its citations. A reader who follows one finds nothing.
Check: each key is unique in the unit, and each cited key exists in it.

SECTIONS_IN_FIXED_ORDER_INTENT_FIRST_VALIDATION_LAST — `# Steps` and `# References` are optional; use no `##` headings.
Wrong: put steps among the principles. The order of the work is lost.
Check: the sections appear in this order: Intent, Steps, References, Reasoning Principles, Output Shape, Validation.
Why: a short skill is exempt from this file: at most 150 words, no headings, and no keys.

INTENT_RESULT_THEN_TIE_BREAK_MAX_60_WORDS — Write one to three plain sentences with no key.
Wrong: leave out the tie-break. When two points conflict, the agent settles it by chance.
Check: `# Intent` names the result, then the way to lean in a conflict.

STEPS_FLOW_LINE_3_TO_7_VERBS_EACH_DONE_WHEN — `→` is next, `[X]` optional, `A | B` a choice, and `↺ X` a return.
Wrong: describe a step with no exit. The agent cannot tell when to move on.
Check: `# Steps` opens with `FLOW:`, and each step is one verb, one sentence, and a body that opens "Done when".

STEP_NAMES_REFERENCE_FILE_IT_NEEDS — A reference file is read only when the text sends the agent to it.
Wrong: "FIX — Use the matching entry below." The agent must search every point, and all of them are loaded.
Check: each file under `references/` is named by a step, a point, or the `# References` table.

STEP_QUESTION_ONLY_WHERE_ANSWERS_LEAD_TO_DIFFERENT_ACTIONS — "Can a file pattern name the files? If yes, write a rule" is one example.
Wrong: ask a question with one outcome. It only slows the reader down.
Check: each question in a step has at least two answers that lead to different actions.

REFERENCES_TABLE_SITUATION_TO_FILE_ONLY_TABLE_ALLOWED — Use no other table, bold, italics, or bullets in the main file.
Wrong: decorate every point. The markup marks nothing and hides the keys.
Check: the main file holds no such markup outside `# References` and fenced examples.

REFERENCE_FILENAME_SAYS_TOOLS_AND_DECISIONS_IN_3_TO_9_WORDS — The agent picks a file by its name, as in `database-pool-size-and-pgbouncer-transaction-mode.md`.
Wrong: `tests.md`, `measuring.md`, or `security.md`. The name fits any skill, so the agent opens the wrong file or none.
Check: from the name alone a reader can say what is inside, and it has 3 to 9 words and at most 60 characters.

REFERENCE_FILE_SAME_POINT_FORMAT_ONE_TITLE — Points move between the main file and `references/` without being rewritten.
Wrong: number them `4.3`. The number says nothing, and it changes when a point is added above.
Check: the file opens with one `#` title, and its keys repeat none in the main file.

VALIDATION_ONLY_CHECKS_OF_WHOLE_RESULT — Each is one line named `<NAME>_CHECK` that opens with Confirm, Verify, or Run.
Wrong: repeat each point's `Check:` line there. The two copies drift apart at the first edit.
Check: no line in `# Validation` tests what one point's `Check:` line already tests.

FENCED_EXAMPLE_ONLY_IF_TEXT_IS_AMBIGUOUS — The shape of a new kind of file or entry is such a case.
Wrong: show in code what the `Wrong:` line already said. It costs words and settles nothing.
Check: removing the example would leave two readings.

EXAMPLE_IDENTIFIER_VERB_PLUS_SUBJECT_IN_LANGUAGE_CASE — Agents copy the names in examples, as in `email_receipt` or `fetchShippingPrice`.
Wrong: write `order_place` in one example. Two of two agents then put the noun first in every name; without the skill, none of four did.
Check: each function name in an example holds an action and a subject, and shows any mail or network call.

PROJECT_CODE_BY_SEARCH_COMMAND_NOT_FILE_LIST — For example, `git ls-files "*_service.py"`; name one path only when the work needs that file.
Wrong: list the files. After the next rename, the agent opens a path that is gone.
Check: each search command in the file runs and finds its targets.

# Validation

KEYS_ALONE_CHECK — Confirm that the list of keys, read without the lines below, gives every rule of the file.
POINT_CHECKS_PASS_CHECK — Confirm the file passes the `Check:` line of every point above.
BUILD_CHECK — Run `npm run validate` in a repo that defines it, and confirm it reports no problem for this file.
