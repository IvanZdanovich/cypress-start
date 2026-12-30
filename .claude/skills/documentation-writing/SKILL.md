---
name: documentation-writing
description: Use when writing, restructuring, or reviewing documentation - READMEs, tutorials, how-to guides, reference pages, explanations, decision records, runbooks, docstrings, comments, or CLAUDE.md and AGENTS.md - or choosing the checks that run on docs in CI. Not for skills or rules; use claude-skill-writing.
---

# Intent

Produce documents that let one named reader, as new as a junior developer, finish one task, with every fact true for the current release and nothing the reader does not need.
When entries conflict or none applies, choose the reading that keeps the content correct and the reader's task first, over shorter text or a clean lint run.

# Steps

FLOW: FRAME → SCOPE → DRAFT → CUT → VERIFY → CHECK

FRAME — Frame the document by naming its reader, the reader's task, the prerequisites, and one document type.
Done when those four are written down. Drafting first produces a page that mixes types and serves no one, and that is costly to split later.

SCOPE — Scope the document by searching the existing docs and code comments for each fact it will state.
Done when every fact is marked as new or as already written, with a link planned for each one already written. Scoping after drafting leaves copies that drift.

DRAFT — Draft the content in the shape that `# Output Shape` describes.
Done when the reader can finish the task from the page alone, with links only for background.

CUT — Cut each sentence, example, and section the named reader does not need for the named task.
Done when every remaining sentence passes that test. In a measured test, text with half the words was 58% more usable. Verifying before cutting spends review time on text that is then deleted.

VERIFY — Verify every command, flag, path, name, and example against the current release by running it or finding it in the code.
Done when each one ran as written or was found, and each failure was fixed. About one fifth of comments written by language models held a false statement, and no linter studied found a wrong command.

CHECK — Check the changed files with `python3 references/check_docs.py <paths>` and the repo's own doc linters.
Done when every finding is fixed or judged a false alarm. Use `--exclude` for generated folders and `--skip BROKEN_LOCAL_LINK` for static-site sources.

# References

| Situation                                           | File                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------- |
| Choosing linters, link checks, or gates for docs    | `references/markdownlint-link-check-and-docs-build-gates.md`      |
| Writing or cutting an agent instruction file        | `references/agent-instruction-file-content-and-200-line-limit.md` |
| Drafting or cutting text, or adding a code example  | `references/sentence-length-term-choice-and-runnable-examples.md` |
| Writing inside code, or recording a design decision | `references/code-comments-docstrings-and-decision-records.md`     |

# Reasoning Principles

CONTENT_FIXED_BEFORE_WORDING_AND_FORMAT — Correct wrong, missing, and stale content first.
Wrong: polish the wording first. The page reads well and still gives a wrong command.
Check: no wrong fact is left on a page that got style edits.
Why: in a survey of 254 developers, all six problems rated as blockers were content problems. Practitioners rated clarity important 88% of the time and spelling 23%.

ONE_PAGE_ONE_TYPE_TUTORIAL_HOWTO_REFERENCE_EXPLANATION — They answer teach me, how do I, what is, and why, as the Diataxis framework says.
Wrong: put a command table and design history between tutorial steps. The page serves neither the learner nor the person looking up a flag.
Check: each page answers only one of: teach me, how do I, what is, or why.

ALL_STEPS_OF_ONE_TASK_ON_ONE_PAGE — Split pages by task rather than by length.
Wrong: move a step to another page "for brevity". You break the task for every reader.
Check: no step sends the reader to another page and back.

FACT_HAS_ONE_SOURCE_OTHER_PAGES_LINK — A short fact that blocks the task may be repeated when a check keeps both copies equal.
Wrong: copy otherwise. Copies drift.
Check: each DUPLICATE finding naming a changed file is replaced by a link or is a short fact that a check keeps equal.
Why: a check found 1,969 copied sentences and code blocks across 1,290 hand-written Kubernetes pages, and no common prose or Markdown linter reports copies.

DOCS_CHANGED_IN_SAME_CHANGE_AS_BEHAVIOUR — This includes code comments.
Wrong: promise docs for later. They rarely come.
Check: every behaviour change in the diff has its documentation change in the same diff.
Why: 93% of people in GitHub's 2017 open-source survey had met outdated docs. A code change that leaves its comment wrong is 1.5 times more likely to be followed by a bug within a week.

SEARCH_COMMAND_NOT_FILE_LIST_OR_TREE — Write a command such as `git ls-files "*_service.py"`; it reads the real files each time.
Wrong: paste a file tree. It is wrong after the next rename, and no build fails to say so.
Check: no changed page lists project files that one command could find.

OLD_DOCS_FIXED_PAGE_BY_PAGE_MOST_READ_FIRST — Rank pages by traffic or by support questions, and ship each fixed page.
Wrong: start a full restructure with empty folders for every type. It stalls before readers see any benefit.
Check: no empty folder waits for content.

# Output Shape

FIRST_THREE_LINES_READER_TASK_PREREQUISITES — Do it in each tutorial, guide, and runbook.
Wrong: open with the history of the tool. A reader from search cannot tell whether the page is for them.
Check: the first three lines of each tutorial, guide, and runbook name the reader's task and its prerequisites.
Why: example: "Use this guide to back up a workspace before you upgrade. You need a workspace created with `tally init`."

ANSWER_OR_FIRST_STEP_OPENS_PAGE_AND_SECTION — Readers read the top and the first words of each block, and skip the rest.
Wrong: put context first. It is read instead of the answer.
Check: each section's first sentence is its answer.

WARNING_BEFORE_THE_STEP_IT_GUARDS — Readers act as they read.
Wrong: put a data-loss note after the last step. It is read after the data is gone.
Check: no warning, caution, or data-loss note appears after the step it guards.

SEQUENTIAL_ACTIONS_NUMBERED_ONE_PER_STEP — Number them by default.
Wrong: write "First open a terminal, run the check, and finally report" in one sentence. It hides steps, and the reader loses the place.
Check: no step holds two actions.

CONDITION_BEFORE_INSTRUCTION — Write "If you changed the list, restart the server", with the condition first.
Wrong: write "Restart the server if you changed the list". The reader acts before reading the "if".
Check: no step ends with an if, when, or unless clause that decides whether to do the step.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
VERIFY_CHECK — Confirm every command, flag, path, name, and example in the change was run or found in the code at the current release.
CHECK_SCRIPT_CHECK — Run `python3 references/check_docs.py` on the changed files and confirm no FILLER, PLACEHOLDER, or EXAMPLE_INVALID finding remains.
BUILD_CHECK — Run the repo's validate and lint commands and confirm they report no problem for the changed docs.
RUN_BASICS_SCRIPT_CHECK — Run `python3 -I references/check_basics.py <changed paths>`, and fix each rule it reports or write the reason beside `basics-ok`.
