---
name: claude-skill-writing
description: Use when creating, updating, renaming, or improving `.claude/skills/*/SKILL.md` files — deciding what a skill holds, naming it, writing its description, and checking it. Not for rules or subagents; use claude-rule-writing or claude-subagent-writing.
---

# Intent

Produce skills that change agent behavior on repeated work at the lowest context cost, named so a reader knows the work from the name alone.
When entries conflict or none applies, choose the reading that keeps fewer, sharper entries.

# Steps

FLOW: READ → SCREEN → [SPLIT] → COMPRESS → MERGE → NAME → VALIDATE ↺ COMPRESS

READ — Read `.claude/rules/guidance-files.md` before you write the first entry.
Done when you know the entry format, the section order, and the checks that rule lists. The rule loads by itself only when the agent opens a matching file, and a new skill file does not exist yet. If you skip this, the first draft uses a format the checks then reject.

SCREEN — Screen each piece of guidance before you write it.
Done when each piece is kept, or sent to `docs/`, a hook, a linter, or a rule. Will the work happen again? If not, it goes to `docs/`. Would a capable agent get it wrong without help? If not, drop it. Can a file pattern name the files it is for? If yes, write a rule. Can a linter or a hook check it? If yes, send it there. Stop if nothing is kept.

SPLIT — Split a staged workflow into one rule per stage, each holding only that stage's detail.
Done when the skill holds only what no file pattern can name: the approach, the order, and the goal. If you split after the prose is written, the workflow usually ships as one heavy skill.

COMPRESS — Compress the source article, draft, or prompt into entries that each change a decision.
Done when every entry is in plain English and follows the body order the rule sets, as in the example below. If you keep filler, background, and expert terms, they hide the rules and slow every reader who works in a second language.

```text
Before:
PREFER_RULE_WHEN_GLOB_FITS — Prefer a path-scoped rule to a skill whenever a glob can name the target files.
A skill loads for a whole task family. Keep file-kind detail in a skill and every unrelated session pays context for it.

After:
PREFER_RULE_WHEN_GLOB_FITS — Prefer a path-scoped rule to a skill when a file pattern can name the target files.
A rule loads only when the agent opens a matching file. If you put file-specific advice in a skill, sessions that
never touch those files still load it. The cost is that advice needed before any file is opened stays in the skill.
```

MERGE — Merge entries that overlap or conflict into one entry that serves future use.
Done when no two entries say the same thing or contradict each other. If you keep both sides of a conflict, the agent picks one by chance. If you keep two copies, they drift apart at the first edit.

NAME — Name the skill and write its description after the entries are settled.
Done when the name passes `NAME_COMPLETES_USE_FOR` and the description passes `WRITE_USE_WHEN_DESCRIPTION`. The name and the description are the only parts read before the skill loads. If you name the skill first, the name often describes a plan that the entries later left behind.

VALIDATE — Validate the skill by running every check in `# Validation`, fixing each failure, and running them again.
Done when one full run passes every check. Return to COMPRESS when a fix changes what an entry means.

# Reasoning Principles

WRITE_SKILL_FOR_REPEATED_WORK — Write a skill only for work that will happen again.
A skill shapes a repeated judgment, workflow, or check. If you write a skill for a one-time note, a repo overview, or a table of fixed facts, it loads on tasks it cannot help. Those belong in `docs/`, where they cost nothing until someone asks. The cost is that the work is done once or twice without help first.

WRITE_ONLY_WHAT_AGENTS_MISS — Write a skill only for what a capable agent would get wrong on its own.
The reader already knows its craft and can read the repo. If you write down what it would do anyway, routine work loads rules it does not need. The cost is that a weaker model gets less help, so test the cut on the weakest model the team uses.

PREFER_RULE_WHEN_GLOB_FITS — Prefer a path-scoped rule to a skill when a file pattern, such as `src/**/*.test.ts`, can name the target files.
A rule loads only when the agent opens a matching file, and a skill loads for every task of its kind. If you put file-specific advice in a skill, sessions that never touch those files still load it. The cost is that advice needed before any file is opened stays in the skill.

GIVE_MAIN_TASK_DETAILED_RULES — Give the repo's main task detailed path-scoped rules rather than one broad skill.
In a test automation repo, writing test files is the main task. If you cover it with one general skill, the work the repo exists for gets the least exact guidance. The cost is several rule files to keep in agreement.

SEND_HABITS_TO_HOOKS — Send branch habits, commit habits, file etiquette, and script usage to docs, hooks, linters, or the README.
These apply to every small change. If you write them as a skill, it starts on unrelated work. A hook or a linter fails the build, so nobody depends on the model noticing. The cost is a script to maintain, and a hook cannot judge an unusual case.

TRIGGER_ON_ONE_TASK_FAMILY — Trigger one skill on one kind of task, named by what the task produces, the paths it touches, or its outcome.
If the trigger names a concern that is always present, such as every commit or every edit, the skill starts on work it cannot help. The cost is that a narrow trigger misses some nearby work the skill could have helped.

MAKE_STEP_ONLY_IF_ORDERED — Make a piece of work a step only when doing it out of order causes a defect.
Work whose order does not matter belongs in `# Validation` as a check. If you write it as a step, the list looks like a procedure, and it hides the steps whose order does matter. The cost is that a newcomer gets no suggested order for the order-free work.

KEEP_DECISION_CHANGING_ENTRIES — Keep an entry only when it changes a future decision and names one trait of the output that can be tested.
A boundary, a preference, a check, or a tie-break earns its place. If you keep a statement that is true but changes nothing, it reads as noise and weakens the entries around it. The cost is lost background, which a reader must then find in `docs/`.

COMPARE_WITH_INSTALLED_UNITS — Compare the draft with every installed skill and rule that shares a tool, a file kind, or a trigger word.
In one batch, two drafts gave different TypeScript version advice, and review found it only after the pull requests opened. If you skip the comparison, two units give the agent opposite advice. Settle each conflict in one owner. The cost is reading the other units' descriptions and tags.

SCORE_DOUBTFUL_ENTRIES — Score a doubtful entry on four counts, then keep it at four, rewrite it at three, and drop it at two or fewer.
The counts are: it goes against a likely default, it names the defect its removal causes, it says something new, and a step or check uses it. If you skip the score, weak entries stay because their author likes them. The cost is a few minutes per entry, so score only doubtful ones.

WRITE_STANDALONE_ENTRIES — Write each entry so it can be read, checked, or dropped without the others.
If the entries only make sense read from top to bottom, nobody dares remove a single one. The cost is some repeated words, since an entry cannot say "as above".

WRITE_FROM_REAL_FAILURE — Write an entry from a failure that actually happened.
A failure gives the reader something to test, and something to weigh when two entries conflict. If you write a preference with no failure behind it, the reader cannot tell when it matters. The cost is that a failure nobody has met yet stays unguarded until it happens once.

KEEP_EVERYTHING_INSIDE_SKILL — Keep the trigger, the steps, the output shape, and the checks inside the skill.
The skill is read alone, long after its source material is gone. If part of it lives elsewhere, correct use becomes a memory test. The cost is a longer file, so long tables still go to `references/` inside the skill folder.

WRITE_AMOUNTS_AS_TESTS — Write every amount as a test the output plainly passes or fails.
"At most 25 words a sentence" can be checked. If you write "concise", each reader applies their own taste. The cost is that a fixed number is sometimes wrong for an unusual case, which `# Intent` then settles.

KEEP_SKILL_INDEPENDENT — Keep a skill usable with no other skill installed, repeating shared guidance rather than pointing to it.
A skill is often installed alone into another repo. If it points to a skill that is not installed there, the agent works without the detail. The one exception is the shared style rule `.claude/rules/guidance-files.md`, which every guidance file follows. The cost is the same guidance kept in several skills.

# Output Shape

WRITE_TO_SKILLS_PATH — Write the skill to `.claude/skills/<skill-name>/SKILL.md`, with long reference material beside it under `references/`.
The runtime finds a skill only at that path. If you keep reference material anywhere else, it is lost when the skill is copied to another repo.

GIVE_NAME_AND_DESCRIPTION — Give the frontmatter `name` and `description`, and add another key only when it changes how the skill runs.
Frontmatter is the settings block between the `---` lines at the top of the file. If you add a key for decoration, it looks like working configuration, and a rule hidden there never reaches the reader.

WRITE_USE_WHEN_DESCRIPTION — Write the `description` as one line of at most 50 words, starting "Use when" and naming the situations that should start the skill.
The runtime chooses skills by this line alone and loads it in every session. If you put rules in it, they cost context everywhere. The cost is that 50 words cannot list every trigger, so name the most common ones.

END_DESCRIPTION_WITH_NOT_FOR — End the `description` with "Not for", naming the nearby work the skill does not cover and the skill that does.
"Not for rules; use claude-rule-writing." keeps two neighbors from both starting on one task. If you leave it out, the agent loads a skill whose advice does not fit the work. The cost is a description to revisit when a nearby skill is added.

NAME_COMPLETES_USE_FOR — Name the skill so that "Use the following skill for <name>" reads as a plain phrase that says the work.
`javascript-functional-programming` gives "Use the following skill for javascript functional programming". If the phrase is unclear, as with `conversational-engine`, a reader cannot tell from a listing what the skill does. The cost is a longer name, up to six words.

PUT_SPECIFICS_FIRST — Put one to three specifics first, widest first: language or platform, then framework or tool, then style.
`python-django-development`, `react-design-system-development`, and `javascript-functional-programming` follow this order. If you order them another way, two skills for one stack sit apart in every listing. The cost is a name that sometimes reads less naturally.

END_NAME_WITH_THE_WORK — End the name with the work as a noun a user would say, such as debugging, testing, design, review, setup, or writing.
The last word tells the reader what happens. If you end with a role word such as helper, manager, or engine, the name only says that the skill exists. A bare topic clashes once one skill finds problems and another fixes them. The cost is a longer name.

SPELL_OUT_SHORT_FORMS — Spell out short forms in the name, writing `javascript` for `js` and `accessibility` for `a11y`.
A junior developer may not know `a11y`, `i18n`, or `lcp`, and then cannot tell what the skill is for. Short forms every developer uses, such as `api`, `http`, `sql`, `css`, `ui`, and `cli`, may stay. The cost is a longer name.

ADD_QUALIFIER_ONLY_IF_NEEDED — Add a specific only when the guidance would be wrong for a nearby stack, and keep it as narrow as the guidance.
`chrome-devtools-cli-scripting` fits when every command is Chrome-only. If you add a specific that changes nothing, it adds noise and invites a copy for each stack. The cost is a new skill later, when a second stack arrives.

NAME_PARADIGM_IF_MIXED — Name the programming style the skill prescribes, such as `functional`, when its stack is also used in other styles.
Place it after the framework: `fastify-functional-api-development`. If you leave it out, the skill also loads for class-based work, where its advice misleads. The cost is one more word in the name.

DRAW_WORDS_FROM_INSTALLED_SKILLS — Draw every specific and work word from the skills already installed, and repeat each specific inside the `description`.
If one skill says `debugging` and another `troubleshooting`, one kind of work gets two names. The runtime matches on the description, so a `react-` skill whose description omits React can start on Angular work. The cost is keeping an older word because the installed skills already use it.

KEEP_PUBLISHED_NAME_FIXED — Keep a published name fixed and unused by any other skill or rule, unless it fails `NAME_COMPLETES_USE_FOR`.
Other skills, rules, and docs cite the name. If you rename a skill, update every file that cites it in the same change, or those pointers lead nowhere. The cost is living with a name that fits less well.

# Validation

SCOPE_CHECK — Confirm the guidance passes `WRITE_SKILL_FOR_REPEATED_WORK`, `WRITE_ONLY_WHAT_AGENTS_MISS`, and `SEND_HABITS_TO_HOOKS`.
ROUTING_CHECK — Confirm no skill entry could be scoped by a file pattern, and each stage moved to a rule holds only its own detail.
MAKE_STEP_ONLY_IF_ORDERED_CHECK — Confirm each step names the defect its order prevents, with order-free work moved to `# Validation`.
FRONTMATTER_CHECK — Verify the frontmatter holds `name` and `description`, and that any other key changes how the skill runs.
NAME_CHECK — Verify the folder name and the frontmatter `name` are one identical string that passes `NAME_COMPLETES_USE_FOR`.
PUT_SPECIFICS_FIRST_CHECK — Confirm the name holds one to three specifics, widest first, followed by the work.
SPELL_OUT_SHORT_FORMS_CHECK — Confirm the name holds no short form beyond those `SPELL_OUT_SHORT_FORMS` allows.
END_DESCRIPTION_WITH_NOT_FOR_CHECK — Confirm the description ends with "Not for" and names the skill that owns that work.
NAME_PARADIGM_IF_MIXED_CHECK — Confirm the name and description carry the programming style whenever the stack is also used in another style.
NAME_UNIQUE_CHECK — Confirm the name matches no other skill or rule under `.claude/`.
KEEP_DECISION_CHANGING_ENTRIES_CHECK — Confirm every entry changes a decision, names the defect its removal causes, and says something no other entry says.
CUT_OBVIOUS_CHECK — Confirm no entry restates the tool's quick-start guide or what an agent with no guidance already did in a trial.
COMPARE_WITH_INSTALLED_UNITS_CHECK — Confirm no entry contradicts an installed unit that shares a tool, file kind, or trigger word.
SCORE_DOUBTFUL_ENTRIES_CHECK — Confirm every doubtful entry scores three or four, and no step or check cites a dropped entry.
PRINCIPLE_ADMISSION_CHECK — Confirm each Reasoning Principle settles a case the steps leave open rather than restating a step.
WRITE_AMOUNTS_AS_TESTS_CHECK — Verify every amount in the skill is a number the output passes or fails.
KEEP_SKILL_INDEPENDENT_CHECK — Confirm the skill names no other skill that it needs in order to work.
KEEP_EVERYTHING_INSIDE_SKILL_CHECK — Confirm the skill can be used correctly without reading the material it came from.
PATH_CHECK — Verify every path the skill names exists in the repo that installs it.
STYLE_CHECK — Run every check in `.claude/rules/guidance-files.md` on the skill, and confirm each one passes.
BUILD_CHECK — Run `npm run validate` in a repo that defines it, and confirm it reports no problem.
