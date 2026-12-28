# Agent instruction file: content and 200-line limit

AGENT_FILE_ONLY_RULES_CODE_AND_DOCS_DO_NOT_SHOW — Leave out the repository overview and the architecture tour.
Wrong: repeat existing docs, as agent-generated files did, or add repository overviews. They do not help.
Check: each line of a changed agent instruction file states something the code, README, and docs do not.
Why: in a 2026 study, CLAUDE.md and AGENTS.md files did not raise task success on average and raised agent cost over 20%.

AGENT_FILE_UNDER_200_LINES_RULES_LOADED_BY_PATH — Claude Code documentation states that longer files are followed less well.
Wrong: lines contradict each other. The agent picks one at random.
Check: Run `wc -l` on each changed CLAUDE.md or AGENTS.md and confirm it is under 200 lines.
