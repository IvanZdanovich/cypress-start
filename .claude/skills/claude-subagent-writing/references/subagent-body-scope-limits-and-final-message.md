# Subagent body, scope limits, and final message

KNOW_HOW_IN_PRELOADED_SKILL_BODY_ONLY_ROLE_EDGES_RETURN — Preload it with the `skills` key; an agent does not receive the caller's loaded skills.
Wrong: write the know-how into the body. The main session cannot use it, and retiring the agent loses it.
Check: the body holds nothing beyond the role, its edges, and the return.
Cost: the skill's full text is in the agent's context on every run.

CLAUDE_MD_CONVENTIONS_NOT_COPIED_INTO_BODY — An agent loads CLAUDE.md at start, like the main session.
Wrong: copy a convention. The copy drifts, and the agent follows whichever it read last.
Check: no body point restates CLAUDE.md or a rule under `.claude/rules/`.

BODY_ONLY_WHAT_MODEL_GETS_WRONG_IN_ROLE — The model already knows how to review, test, and search.
Wrong: open with "you are an expert". The line changes no decision and buries the ones that do.
Check: the body was tested on the model the agent names, and each point changed a result.

OUT_OF_SCOPE_FINDING_REPORTED_NOT_FIXED — State in the body what lies outside the role.
Wrong: say nothing. An agent sent to fix one module also fixes the next one, and nobody asked for that change.
Check: the body names what is outside the role and what to do on meeting it.

MISSING_INPUT_OR_BLOCKER_RETURNED_AS_RESULT — An agent cannot ask the user a question.
Wrong: leave this out. The agent guesses the input and returns a confident answer built on the guess.
Check: the body tells the agent to return a missing input or a blocker.

FILE_EDITING_AGENT_RUNS_TESTS_AND_LINT_BEFORE_RETURN — The caller cannot see the work, so give such an agent `Bash`.
Wrong: return without checks. The caller reads a clean return as working code.
Check: an agent holding `Edit` or `Write` also holds `Bash` and is told to run the repo's checks.

RETURN_FIRST_LINE_DECISION_FORM_IN_OUTPUT_SHAPE — The final message is all that survives the run.
Wrong: state no form. The agent returns its working notes, and the caller must dig the answer out.
Check: the agent's own `# Output Shape` puts the decision or result on the first line.

RETURN_NAMES_COMMANDS_RUN_FILES_READ_AND_GAPS — The caller sees only the final message.
Wrong: accept "done". The caller gets a claim it cannot test.
Check: the return names what the agent ran, what it read, and what it could not check.

RETURN_CAPPED_AT_STATED_NUMBER_OF_LINES_OR_FINDINGS — "At most 10 findings, worst first" can be checked.
Wrong: give no number. The largest tasks flood the caller.
Check: `# Output Shape` states a number, and has the agent say how many findings it left out.

LOGS_AND_BUILD_OUTPUT_TO_FILE_RETURN_PATH_AND_SUMMARY — The final message lands whole in the caller's context.
Wrong: return a full log. It removes the saving the separate context was created for.
Check: long output is in a file, and the return holds its path and a short summary.
