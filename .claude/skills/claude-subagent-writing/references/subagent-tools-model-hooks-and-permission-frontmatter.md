# Subagent tools, model, hooks, and permission frontmatter

FRONTMATTER_NAME_DESCRIPTION_TOOLS_PLUS_KEYS_THAT_ACT — The runtime requires only the first two; `tools` is required here.
Wrong: add a key for decoration. It looks like working configuration.
Check: `name`, `description`, and `tools` are present, and each other key changes how the agent runs.

TOOLS_LISTS_ONLY_WHAT_ROLE_ACTIONS_NEED — The agent stops when a task needs one more tool, and that is acceptable.
Wrong: leave out `tools`. The agent gets every tool the caller has, so a review agent can edit the files it judges.
Check: every tool in `tools` maps to an action the body asks for.

AGENT_TOOL_WITHHELD_UNLESS_ROLE_IS_DELEGATION — An agent holding `Agent` can start others, up to three levels deep.
Wrong: grant it without need. Each level multiplies the cost, and no level sees what the others were told.
Check: `tools` lists `Agent` only where the role is to hand work to other agents.

PERMISSIONMODE_UNSET_UNLESS_CALLER_MODE_CANNOT_WORK — The agent then asks for approval exactly as the caller would.
Wrong: set `bypassPermissions` in a shared agent. Every repo that installs it loses its approval prompts.
Check: `permissionMode` is absent, or the body says why the caller's mode does not work.

KEY_TOOL_MODEL_NAMES_VERIFIED_AGAINST_RUNTIME_DOCS — A working agent in the repo is also a valid source.
Wrong: copy `Read_File` from an article. The unknown name grants nothing, and no error is shown.
Check: every frontmatter key, tool name, and model name appears in the runtime docs or in a working agent.

MODEL_BY_ALIAS_HAIKU_SONNET_OPUS_INHERIT_NEVER_DATED_ID — Set `model` only when the role is clearly lighter or heavier than the caller's work.
Wrong: write a dated model ID. When that model is retired, the agent fails in every repo that installed it.
Check: `model` is absent or holds an alias.

MAXTURNS_FOR_ROLE_OF_KNOWN_SIZE — A turn is one model reply with its tool calls; the cap returns the partial result.
Wrong: leave it out. An agent stuck on a failing command repeats it until the budget is gone.
Check: an agent with bounded work sets `maxTurns` above what a normal run needs.

HOOK_WITH_MATCHER_TIMEOUT_AND_CLAUDE_PROJECT_DIR_PATH — A hook is a command the runtime runs around a tool call.
Wrong: use a relative path or no `timeout`. The hook breaks after one `cd`, or one hanging script freezes the agent.
Check: every hook has a `matcher`, a `timeout` in seconds, and a path that starts at `$CLAUDE_PROJECT_DIR`.

PARALLEL_WRITER_ISOLATION_WORKTREE — A worktree is a separate checkout of the same repo; the caller must merge it afterwards.
Wrong: let two writers share one checkout. They overwrite each other's edits, and neither one reports it.
Check: an agent holding `Edit` or `Write` that may run in parallel sets `isolation: worktree`.

DESCRIPTION_USE_WHEN_SITUATION_RETURN_AND_REQUIRED_INPUT — The caller decides, and writes the task message, from this line alone.
Wrong: name a needed branch, path, or ticket only in the body. The caller never sends it, and the agent guesses.
Check: it is one line that starts "Use when" and names the situation, the return, and each input the agent cannot find.

DESCRIPTION_NOT_FOR_NEARBY_WORK — "Not for fixing the findings" keeps a review agent from receiving repair work.
Wrong: let two descriptions overlap. The agents receive each other's tasks in an order nobody chose.
Check: it holds a "Not for" part and overlaps no other agent under `.claude/agents/`.

MISROUTED_AGENT_FIXED_IN_DESCRIPTION_NOT_BODY — The body is read only after the work has arrived.
Wrong: change only the body. The agent still receives the same wrong tasks and now refuses them.
Check: a fix for wrong routing changes the `description`.

NAME_SUBJECT_ROLE_KEBAB_1_TO_3_WORDS_EQUALS_FILENAME — `unit-review` says what goes in and what happens to it.
Wrong: use a bare role such as `reviewer`, or end in `agent`. It clashes once a second agent reviews something else.
Check: the filename and the frontmatter `name` are one string that ends in the work performed.

PUBLISHED_NAME_FIXED_UNIQUE_CITATIONS_UPDATED_ON_RENAME — Callers, hooks, and docs cite the name.
Wrong: rename and leave the citations. Every pointer to the agent leads nowhere.
Check: no other agent, skill, or rule has the name, and a search finds no citation of the old one.
