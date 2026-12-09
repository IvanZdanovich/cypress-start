---
name: claude-rule-writing
description: Use when creating, updating, renaming, or pruning `.claude/rules/**/*.md` files — deciding what a rule holds, ordering its steps, scoping its paths, naming it, and checking it. Not for skills or subagents; use claude-skill-writing or claude-subagent-writing.
---

# Intent

Produce rules that tell the agent what to do in one kind of file, load only with that file, and are named so a reader knows the file kind from the name alone.
When entries conflict or none applies, choose the narrower scope and the reading that keeps fewer, sharper entries.

# Steps

FLOW: READ → SCREEN → [ORDER] → COMPRESS → MERGE → NAME → VALIDATE ↺ COMPRESS

READ — Read `.claude/rules/guidance-files.md` before you write the first entry.
Done when you know the entry format, the section order, and the checks that rule lists. The rule loads by itself only when the agent opens a matching file, and a new rule file does not exist yet. If you skip this, the first draft uses a format the checks then reject.

SCREEN — Screen each piece of guidance before you write it.
Done when each piece is kept, dropped, or sent to a skill, a linter, a hook, or `docs/`. Would a capable agent get it wrong without help? If not, drop it. Can a file pattern name the files it is for? If not, write a skill. Can a linter or a hook check it? If yes, send it there. Is it background with no edit behind it? If yes, put it in `docs/`. Stop if nothing is kept.

ORDER — Order the kept pieces into `# Steps` wherever one edit must come before another.
Done when every piece that says first, then, before, or after is a step, or nothing has an order and the rule has no Steps. Does an edit fail or cause harm when done before another? If yes, make each a step that opens "Done when". If not, keep it a principle. If you leave an order inside a principle, the agent reads it after it has already edited.

COMPRESS — Compress each kept piece into one entry that names an action in the matched file, as in the example below.
Done when every title passes `NAME_ACTION_IN_FILE` and every body holds only the reason, the wrong move, and the cost. If you keep background and extra figures, the action is buried, and every matching file read pays for them. In the example, the one fact that asked for an edit was hidden in the body.

```text
Before:
CACHE_THROUGH_SETUP_ACTIONS — Cache dependencies through `actions/setup-node` with `cache:`, which keys on the lockfile.
One setting caches npm, Yarn, and pnpm. From v6, `setup-node` also caches npm by itself when `packageManager`
names npm. Caches unused for 7 days are evicted, and each repository gets 10 GB.

After:
TURN_OFF_CACHE_IN_PUBLISH_JOBS — Set `package-manager-cache: false` on `actions/setup-node` in jobs that publish.
From v6, `setup-node` caches npm by itself when `packageManager` names npm. If you leave it on, the release job
restores a cache that a pull request build could have written. The cost is a slower release job.
```

MERGE — Merge entries that overlap or conflict, inside the rule and with other rules, skills, and CLAUDE.md, into one owner.
Done when no two entries say the same thing or contradict each other, and every former copy elsewhere is a one-line pointer. If you keep both sides of a conflict, the agent picks one by chance. If you keep two copies, they drift apart at the first edit.

NAME — Name the file and write its `paths` globs after the entries are settled, then list the files each glob matches.
Done when the listing shows every target and no unrelated file, and the name passes `NAME_COMPLETES_APPLY_TO` and `END_NAME_WITH_FILE_KIND`. The globs and the name are the only parts that decide when the rule loads. If you skip the listing, a glob fires on half the repo or matches nothing, and the rule never loads.

VALIDATE — Validate the rule by running every check in `# Validation`, fixing each failure, and running them again.
Done when one full run passes every check. Return to COMPRESS when a fix changes what an entry means.

# Reasoning Principles

WRITE_RULE_FOR_FILE_KIND — Write a rule only for a short convention that holds every time the agent edits one kind of file that a glob can name.
A workflow belongs in a skill, and a repo overview belongs in `docs/`. If you put a workflow or general advice in a rule, it loads on every matching file read and says nothing about the file in hand. The cost is that guidance spanning several kinds of file must be split or moved to a skill.

WRITE_ONLY_WHAT_AGENTS_MISS — Write an entry only for what a capable agent gets wrong on this kind of file.
The reader already knows the language and its tools. If you write what it would do anyway, every matching read loads a line that changes nothing. The cost is that a weaker model gets less help, so test the cut on the weakest model the team uses.

PREFER_PATH_SCOPED_RULES — Prefer a path-scoped rule to an unscoped one, and keep unscoped files for conventions that apply to the whole repo.
An unscoped rule loads in every session. If you fill one with detail for one kind of file, every session pays context for rules it will not use. The cost is that a scoped rule is absent until a matching file is read.

GIVE_MAIN_TASK_DETAILED_RULES — Give the repo's main task detailed rules rather than one broad skill.
In a test automation repo, test files deserve their own rules. If you cover them with one general skill, the work the repo exists for gets the least exact guidance. The cost is several rule files to keep in agreement.

SEND_LINTABLE_TO_LINTER — Send any pattern a linter can check to the repo's lint rules.
A lint rule fails the build. A rule written in prose holds only while the model notices it, which is most of the time but never all of it. The cost is a lint rule to write, and the agent learns of the pattern only when the build fails.

EXPECT_LOAD_ON_FILE_READ — Expect a path-scoped rule to load when the agent reads a matching file, and at no other moment.
Creating a file, running a command, and making a commit match nothing. If guidance is needed at those moments and lives only in a rule, it never loads. Put it in a skill or a hook instead.

KEEP_ONE_TOPIC_PER_FILE — Keep one topic per file, and move unrelated conventions to a rule of their own.
If unrelated conventions share a file, they load together and cannot later get different scopes without splitting the file. The cost is more files, each with its own frontmatter.

TURN_STAGES_INTO_RULES — Turn each stage of a workflow skill into one rule, scoped to the paths that stage writes and holding only that stage's detail.
The stage rule arrives exactly when the agent opens a file of that stage. If you restate the whole workflow in each stage rule, every matching file reloads all of it. The cost is that no single rule shows the whole workflow, so the skill keeps the order.

MAKE_STEP_ONLY_IF_ORDERED — Make an edit a step only when doing it out of order causes a defect.
Building an index before the transactions it waits on have ended is such an order. If you turn order-free conventions into steps, the list looks like a procedure, and it hides the steps whose order matters. The cost is that order-free work gets no suggested order.

DELETE_PRINCIPLE_STEP_CARRIES — Delete each principle once a step carries it, rather than keep both.
A step and a principle that say the same thing load twice on every match. If you keep both, the two copies drift apart at the first edit, and the agent follows whichever it read last. The cost is that the reason behind an ordered edit must fit in the step body.

NAME_ACTION_IN_FILE — Name in each title an action the agent takes in the matched file: a value to set, a line to write, or a construct to replace.
"Set `timeout-minutes` on every job" can be done and checked in the open file. If a title states a fact about a tool or a goal such as "keep builds fast", the agent reads it and edits nothing. The cost is that a true fact with no edit behind it leaves the rule.

NAME_EXACT_CONSTRUCT — Name the exact key, flag, call, or command in backticks, rather than a kind of setting.
`persist-credentials: false` tells the agent which line to write, and a check can search for it. If you write "safe checkout settings", the agent guesses which line is meant. The cost is a rule tied to a tool version, to update when the tool renames the setting.

BACK_WRONG_MOVE_WITH_PROOF — Back the wrong move with one result a person saw happen, and leave other figures in the study report.
One number that shows the failure is enough to make the entry believable. If you list every measurement, the reason buries the action, and the rule costs more on every read. The cost is that the full evidence lives only in the report.

COMPARE_WITH_INSTALLED_UNITS — Compare the draft with `~/.claude/rules/`, CLAUDE.md, and every installed rule and skill that covers the same files.
None of them wins a conflict. If they disagree, the agent follows a different one from one session to the next. Settle each conflict in one owner. The cost is that a project cannot quietly override a user rule and must change one of the two.

SCORE_DOUBTFUL_ENTRIES — Score a doubtful entry on four counts, then keep it at four, rewrite it at three, and drop it at two or fewer.
The counts are: it goes against a likely default, it names the failure its removal causes, it says something new, and a step or check uses it. If you skip the score, weak entries stay because their author likes them. The cost is a few minutes per entry, so score only doubtful ones.

WRITE_STANDALONE_ENTRIES — Write each entry so it can be read, checked, or dropped without the others.
If a file only makes sense read from top to bottom, nobody dares remove a single convention. The cost is some repeated words, since an entry cannot say "as above".

WRITE_FROM_REAL_FAILURE — Write each entry from a failure seen in a trial, a review, or an incident.
A failure gives the wrong move to name and a result to check. If you write a preference with no failure behind it, the reader cannot tell when it matters. The cost is that a failure nobody has met yet stays unguarded until it happens once.

KEEP_ONE_OWNER_PER_CONVENTION — Keep each convention in one place across rules, CLAUDE.md, and docs, with a one-line pointer wherever else it is needed.
If you keep copies, they drift apart, and the agent follows whichever it read last. A skill may repeat a convention, since it must work where the rule is not installed. The cost is one more file to open when a reader follows the pointer.

NAME_SKILL_IN_ONE_LINE — Name a skill in one line where a rule touches a workflow that a skill owns.
"Load the write-commands skill before adding a command" is the whole entry. If you spell the workflow out, the rule now owns a second copy of it. The cost is that the rule says nothing useful where that skill is not installed.

WRITE_AMOUNTS_AS_TESTS — Write every amount as a number the file plainly passes or fails.
"At most 15 minutes" can be checked. If you write "a few times the normal run", each reader picks a different value. The cost is that a fixed number is sometimes wrong for an unusual file.

GIVE_EVERY_RULE_INTENT — Give every rule a `# Intent` of one or two sentences, at most 40 words: the result in the matched file, then the way to lean in a conflict.
Rules meet other rules on the same files, as migration and schema rules do on one SQL file. If no lean is stated, the agent settles that conflict by chance. The cost is up to 40 words on every matching read.

# Output Shape

WRITE_TO_RULES_PATH — Write the rule to `.claude/rules/<topic>.md`.
The runtime loads rules only from that folder. If you keep a rule anywhere else, it never loads.

GIVE_FRONTMATTER_ONLY_PATHS — Give the frontmatter nothing but `paths`, with `paths:` alone on its line and each glob quoted on a line of its own.
Frontmatter is the settings block between the `---` lines at the top of the file. If you put a value on the `paths:` line, the globs are read as one plain string and the rule stops matching without any error. An unscoped rule carries no frontmatter at all.

WRITE_GLOBS_WITH_ESCAPES — Write globs with `**` for any depth and `{a,b}` for alternatives, escaping a literal `[` as `\[`.
An unescaped `[` starts a set of allowed characters. If a filename contains one and you leave it unescaped, the glob matches the wrong files.

WRITE_CHECK_AS_SEARCH — Write each check in the rule as a search or a command a reader can run on the matched file.
"Confirm every job sets `timeout-minutes`" can be answered by reading the file once. If a check asks whether the file is "secure" or "clean", nobody can say it failed. The cost is that a judgment with no searchable sign stays out of `# Validation`.

NAME_COMPLETES_APPLY_TO — Name the rule so that "Apply the following rule to <name>" reads as a plain phrase naming the files it loads on.
`python-tests` gives "Apply the following rule to python tests". If the phrase names a topic, as `static-analysis` did, a reader cannot tell from a listing which files load the rule. The cost is a longer name, up to four words.

PUT_SPECIFICS_FIRST — Put one to three specifics first, widest first: language or platform, then framework or tool, then style.
`python-tests`, `react-components`, and `github-actions-workflows` follow this order. If you order them another way, two rules for one stack sit apart in every listing. The cost is a name that sometimes reads less naturally.

END_NAME_WITH_FILE_KIND — End the name with a noun for the file kind the `paths` glob sets apart, such as tests, components, migrations, or files.
`reqs/**/*.e2e.spec.js` gives `e2e-specs`, and the general rule for that tree stays `specs`, so the family sorts together. If you end with a topic such as `safety`, nobody can tell which files load the rule. A second rule on another rule's files may end in its topic, as `github-actions-security` does.

SPELL_OUT_SHORT_FORMS — Spell out short forms in the name, writing `javascript` for `js` and `accessibility` for `a11y`.
A junior developer may not know `a11y` or `i18n`, and then cannot tell what the rule covers. Short forms every developer uses, such as `api`, `sql`, `css`, and `ui`, may stay. The cost is a longer name.

ADD_QUALIFIER_ONLY_IF_NEEDED — Add a specific only when the rule would be wrong for a nearby stack under the same folder tree.
The general file stays bare. If you add `javascript-` to a file that fits any stack, it only adds noise and invites a copy for each language. The cost is a new rule later, when a second stack arrives under the same tree.

NAME_PARADIGM_IF_MIXED — Name the programming style the rule enforces, such as `functional`, after the language, when its files are also written in another style.
`typescript-functional-code` tells a reader the rule bans classes. If you leave the style out, as `typescript-style` would, a reader installs the rule on class-based code, where its advice misleads. The cost is one more word in the name.

DRAW_WORDS_FROM_INSTALLED_UNITS — Draw every specific and file-kind word from the rules and skills already installed.
If one rule says `tests` and another `specs` for the same kind of file, one file kind gets two names, and a reader cannot tell whether the rules overlap. The cost is keeping an older word because the installed units already use it.

KEEP_PUBLISHED_NAME_FIXED — Keep a published filename fixed and unused by any other rule or skill, unless it fails `NAME_COMPLETES_APPLY_TO`.
Other rules, skills, and docs cite the name. If you rename a rule, update every file that cites it in the same change, or those pointers lead nowhere. The cost is living with a name that fits less well.

# Validation

SCREEN_CHECK — Confirm no entry is a workflow, a repo overview, background with no edit, or a pattern a linter or a hook could check.
WRITE_RULE_FOR_FILE_KIND_CHECK — Confirm each convention names its targets by path or extension and is specific to that kind of file.
EXPECT_LOAD_ON_FILE_READ_CHECK — Confirm every convention is needed only after the agent reads a matching file.
MAKE_STEP_ONLY_IF_ORDERED_CHECK — Confirm each step names the defect its order prevents, and no principle says first, then, before, or after about another edit.
DELETE_PRINCIPLE_STEP_CARRIES_CHECK — Confirm no principle restates a step.
GIVE_EVERY_RULE_INTENT_CHECK — Confirm the rule opens with `# Intent` of one or two untagged sentences, at most 40 words, naming the result and the way to lean.
FRONTMATTER_CHECK — Confirm the frontmatter holds only `paths` or is absent, with `paths:` alone on its line and every glob quoted.
SCOPE_CHECK — Verify each `paths` glob matches at least one existing file and no unrelated file, and each unscoped file holds only repo-wide conventions.
NAME_CHECK — Verify the filename passes `NAME_COMPLETES_APPLY_TO` and ends in the file kind its `paths` glob names.
PUT_SPECIFICS_FIRST_CHECK — Confirm the name holds one to three specifics, widest first, followed by the file kind.
SPELL_OUT_SHORT_FORMS_CHECK — Confirm the name holds no short form beyond those `SPELL_OUT_SHORT_FORMS` allows.
NAME_PARADIGM_IF_MIXED_CHECK — Confirm the filename carries the programming style after the language whenever the matched files are also written in another style.
DRAW_WORDS_FROM_INSTALLED_UNITS_CHECK — Confirm every word in the name matches the word installed units use for the same stack or file kind.
NAME_UNIQUE_CHECK — Confirm the name matches no other rule or skill under `.claude/`.
NAME_ACTION_IN_FILE_CHECK — Confirm every title names a value, a line, or a construct the agent sets, writes, or replaces in the matched file.
NAME_EXACT_CONSTRUCT_CHECK — Confirm every title that names a setting, call, or command gives it in backticks.
BACK_WRONG_MOVE_WITH_PROOF_CHECK — Confirm each body holds at most one measured result, and that result shows the wrong move failing.
CUT_OBVIOUS_CHECK — Confirm no entry states what a capable agent does on these files without being told.
COMPARE_WITH_INSTALLED_UNITS_CHECK — Confirm no entry conflicts with `~/.claude/rules/`, CLAUDE.md, or an installed rule or skill that covers the same files.
KEEP_ONE_OWNER_PER_CONVENTION_CHECK — Confirm no entry restates another rule or CLAUDE.md, and each overlap is a one-line pointer.
SCORE_DOUBTFUL_ENTRIES_CHECK — Confirm every doubtful entry scores three or four, and no step or check cites a dropped entry.
PRINCIPLE_ADMISSION_CHECK — Confirm each Reasoning Principle settles a case the steps leave open rather than restating a step.
WRITE_AMOUNTS_AS_TESTS_CHECK — Verify every amount in the rule is a number the file passes or fails.
WRITE_CHECK_AS_SEARCH_CHECK — Confirm every check names a key, a construct, or a command a reader can search for or run.
PATH_CHECK — Verify every path and skill name the rule mentions exists in the repo that installs it.
STYLE_CHECK — Run every check in `.claude/rules/guidance-files.md` on the rule, and confirm each one passes.
BUILD_CHECK — Run `npm run validate` in a repo that defines it, and confirm it reports no problem.
