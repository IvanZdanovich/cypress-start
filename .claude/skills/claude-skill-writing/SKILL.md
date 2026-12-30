---
name: claude-skill-writing
description: Use when creating, updating, renaming, or improving `.claude/skills/*/SKILL.md` files — deciding what a skill holds, naming it, writing its description, and checking it. Not for rules or subagents; use claude-rule-writing or claude-subagent-writing. Not for git or other tool habits; use a script, hook, or lint check.
---

# Intent

Produce skills that change agent behavior on repeated work at the lowest context cost: a short workflow in `SKILL.md`, with detail in files read only when needed.
When entries conflict or none applies, choose the reading that keeps fewer, sharper points.

# Steps

FLOW: READ → SCREEN → [SPLIT] → COMPRESS → PLACE → NAME → VALIDATE ↺ COMPRESS

READ — Read `.claude/rules/guidance-files.md` before you write the first point.
Done when you know the point format, the section order, and the checks. The rule loads by itself only when the agent opens a matching file, and a new skill file does not exist yet.

SCREEN — Screen each piece of guidance before you write it, and check its claims with `references/skill-claim-checking-wording-strength-and-trials.md`.
Done when each piece is kept, or sent elsewhere. Will the work happen again? If not, send it to `docs/`. Can a linter, a hook, or a script check it? If yes, read `references/moving-skill-points-into-check-scripts.md` and put it there. Would a capable agent get it wrong without help? If not, drop it. Can a file pattern name its files? If yes, write a rule. Stop if nothing is kept.

SPLIT — Split a staged workflow into one rule per stage, each holding only that stage's detail.
Done when the skill holds only what no file pattern can name: the approach, the order, and the goal.

COMPRESS — Compress each kept piece into one point, merging those that overlap or conflict.
Done when every point follows the format, and no two say the same thing or contradict each other.

PLACE — Place each point in `SKILL.md` or in a file under `references/`, and name each file in the step that needs it.
Done when `SKILL.md` alone is enough to start any task, and each reference file serves one step or one case. Is the point needed on nearly every task, or is it a safety rule? If yes, keep it in `SKILL.md`. If not, move it to the file for its step or case. Name that file for the tools and decisions inside it.

NAME — Name the skill and write its description with `references/skill-name-and-use-when-description.md`, after the points are settled.
Done when the name and the description pass every check in that file. If you name the skill first, the name often describes a plan that the points later left behind.

VALIDATE — Validate the skill by running every check in `# Validation`, fixing each failure, and running them again.
Done when one full run passes every check. Return to COMPRESS when a fix changes what a point means.

# References

| Situation                                                            | File                                                             |
| -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Checking a claim, choosing how firmly to word it, or running a trial | `references/skill-claim-checking-wording-strength-and-trials.md` |
| Moving a point into a script, or writing the script's output         | `references/moving-skill-points-into-check-scripts.md`           |
| Choosing or changing a name or a description                         | `references/skill-name-and-use-when-description.md`              |

# Reasoning Principles

SKILL_ONLY_FOR_REPEATED_JUDGMENT_WORKFLOW_OR_CHECK — One-time notes, repo overviews, and fact tables belong in `docs/`.
Wrong: write a skill for a one-time note. It loads on tasks it cannot help.
Check: you can name two future tasks that would load the skill.

POINT_ONLY_WHERE_CAPABLE_AGENT_FAILS_BY_DEFAULT — Judge by what the agent does, not by what it can explain.
Wrong: cut a point because the agent knows it. An agent can explain why `shrinkWrap` is slow and still write it.
Check: each point is a surprising result, a version trap, a silent failure, or a project choice.

FILE_SPECIFIC_GUIDANCE_IN_PATH_RULE_NOT_SKILL — A rule loads only when the agent opens a file its pattern matches, such as `src/**/*.test.ts`.
Wrong: put advice for one kind of file in a skill. Sessions that never touch those files still load it.
Check: each point in the skill is needed before a file is opened, or for files no pattern can name.

COMMIT_BRANCH_AND_FILE_HABITS_IN_HOOKS_NOT_SKILL — They apply to every small change, and a hook does not depend on the model noticing.
Wrong: write them as a skill. It starts on unrelated work.
Check: no point is about commits, branches, file etiquette, or how to call a script.

SKILL_MD_MAX_1200_WORDS_DETAIL_IN_REFERENCES — The main file loads on every use; the number is a starting point.
Wrong: keep all 36 points in one file. One skill loaded 3,104 words per task, against 1,272 after the split, with the same facts right.
Check: `SKILL.md` is at most 1,200 words, or every point over that is needed on nearly every task.

REFERENCE_FILE_PER_STEP_OR_CASE_NOT_PER_TOPIC_SIZE — The agent then opens one file for one job.
Wrong: split by length into `part-1.md` and `part-2.md`. The agent must open both to find one point.
Check: one situation in the `# References` table leads to each file.

CRITICAL_SAFETY_POINT_STAYS_IN_SKILL_MD — An agent can skip a reference file.
Wrong: move "back up before you migrate" to a reference. The one run that skips the file loses data.
Check: no point that guards data, money, or access is only in a reference file.

UNORDERED_WORK_GETS_REFERENCES_TABLE_NOT_STEPS — A step exists only where doing it out of order causes a defect.
Wrong: turn a list of design rules into steps. It looks like a procedure and hides the steps whose order matters.
Check: each step names, or plainly has, a defect that its order prevents.

SKILL_WORKS_WITH_NO_OTHER_SKILL_INSTALLED — It is often installed alone; only `.claude/rules/guidance-files.md` is shared.
Wrong: point to another skill for a needed detail. Where that skill is missing, the agent works without the detail.
Check: the trigger, the steps, the output shape, and the checks are all inside the skill folder.

POINT_CONFLICT_WITH_INSTALLED_UNIT_SETTLED_IN_ONE_OWNER — Compare with every installed skill and rule that shares a tool, file kind, or trigger word.
Wrong: skip the comparison. Two drafts in one batch gave different TypeScript version advice, and only review found it.
Check: no point contradicts an installed unit.

EXISTING_SKILL_SMALLEST_EDIT_FOR_NAMED_PROBLEM — Name the wrong claim, the conflict, or the missing condition before each edit.
Wrong: rewrite the whole skill for style. You lose points that came from real failures, and no reviewer can see what changed.
Check: each edit fixes a problem you can name. Converting a unit to a new format is one such problem.

# Output Shape

SKILL_AT_CLAUDE_SKILLS_NAME_SKILL_MD — Long material sits beside it under `references/`, so it is copied with the skill.
Wrong: keep reference material elsewhere in the repo. It is lost when the skill is installed in another one.
Check: the file is `.claude/skills/<skill-name>/SKILL.md`, and every path it names exists.

FRONTMATTER_NAME_DESCRIPTION_PLUS_ONLY_KEYS_THAT_ACT — Frontmatter is the settings block between the `---` lines at the top.
Wrong: add a key for decoration. It looks like working configuration, and a rule hidden there never reaches the reader.
Check: every key beyond `name` and `description` changes how the skill runs.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the skill passes the `Check:` line of every point here and in the reference files you used.
STANDALONE_CHECK — Confirm the skill can be used correctly without reading the material it came from.
ROUTING_CHECK — Run three tasks in fresh sessions, and confirm each one opens the reference file it needs.
STYLE_CHECK — Run every check in `.claude/rules/guidance-files.md` on the skill and its reference files, and confirm each one passes.
BUILD_CHECK — Run `npm run validate` in a repo that defines it, and confirm it reports no problem.
