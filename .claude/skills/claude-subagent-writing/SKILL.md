---
name: claude-subagent-writing
description: Use when creating, updating, narrowing, or retiring `.claude/agents/*.md` subagent files — first proving a skill or rule cannot do the work, then choosing the one role, the tools, and the model. Not for skills or rules; use claude-skill-writing or claude-rule-writing.
---

# Intent

Produce an agent only as the exception, where a skill or a rule cannot do the work, and then one that holds only the tools it needs.
When entries conflict or none applies, choose a skill over an agent, then the narrower role and the shorter tool list.

# Steps

FLOW: READ → SCREEN → SCOPE → GRANT → WRITE → TEST → VALIDATE ↺ WRITE

READ — Read `.claude/rules/guidance-files.md` before you write the first entry.
Done when you know the entry format, the section order, and the checks that rule lists. The rule loads by itself only when the agent opens a matching file, and a new agent file does not exist yet. If you skip this, the first draft uses a format the checks then reject.

SCREEN — Screen the work for a skill, a rule, or a hook before you write any agent.
Done when the work is sent to a skill, a rule, a hook, or a built-in agent, or a skill run showed the need `WRITE_AGENT_FOR_SEPARATE_CONTEXT` names. Has the work run as a skill yet? If not, write the skill and stop. Did that run hit one of the three limits? If not, keep the skill. Does a built-in agent cover the role? If yes, use it.

SCOPE — Scope the agent to one role, the input it needs from the caller, and the result it returns.
Done when each of the three is one written sentence. If you choose tools before the role is fixed, you choose them for a job that then changes.

GRANT — Grant tools by listing every action the role performs and naming the one tool each action needs.
Done when every tool in `tools` maps to a listed action and no action lacks a tool. If you copy the tool list of a similar agent, this agent gets rights its role never uses.

WRITE — Write the body for a reader that knows the repo's CLAUDE.md and nothing about the calling conversation.
Done when the body states the goal, the judgments the role must make, and the return shape. If you write the body before the grant, it describes actions the agent has no tool for.

TEST — Test the agent on one real task, sending only what a caller reading the description would send.
Done when it finishes without asking for missing context and returns the stated shape. If you skip the test, the agent works only when its own author writes the task message.

VALIDATE — Validate the agent by running every check in `# Validation`, fixing each failure, and running them again.
Done when one full run passes every check. Return to WRITE when a fix changes what an entry means.

# Reasoning Principles

TREAT_AGENT_AS_EXCEPTION — Treat an agent as a workaround for a limit of the main session, and write a skill or a rule wherever no such limit applies.
A skill loads into the session that already holds the user's words and the files read, and the user sees its work. If you use an agent because the work feels like a separate job, the caller must restate everything, and the agent returns only a summary. The cost is that some long reads fill the main session.

WRITE_SKILL_FIRST — Write the work as a skill first, and move it to an agent only after a real run of that skill hits a limit.
A run shows whether the limit is real. If you start with an agent, you pay a handover on every call for a gain nobody measured. The cost is one run done the slower way.

WRITE_AGENT_FOR_SEPARATE_CONTEXT — Write an agent only for work that gains from a context of its own.
Three gains count: reading far more than the caller needs to keep, running beside other work, and working with fewer tools. If none of them applies, the agent only adds a handover in which detail is lost. The cost of an agent is a fresh start on every call, paid in time and tokens.

RETIRE_AGENT_INTO_SKILL — Retire an agent into a skill when you update it and its work no longer needs a separate context.
Models and sessions change, and a limit that once forced an agent may be gone. If you keep the agent out of habit, every call still pays the handover. The cost is that tool limits the agent held must move to permissions or hooks.

PREFER_BUILT_IN_AGENT — Prefer a built-in agent when one already covers the role.
The runtime ships agents for code search, for planning, and for general tasks. If you write a custom copy, it must be kept current by hand, and it competes with the original for the same work. The cost is no control over the built-in agent's tools or its return shape.

GIVE_AGENT_ONE_ROLE — Give an agent one role that fits in a sentence without "and".
If an agent both reviews and fixes, it cannot be held to read-only tools. Its description also matches too much work, so the caller sends it tasks it does badly. The cost is more agents to maintain, and a caller that must chain two of them.

GRANT_FEWEST_TOOLS — Grant only the tools the role's actions need, listed by name in `tools`.
If an agent has no `tools` line, it gets every tool the caller has, including every connected server. A review agent written that way can edit the files it was asked to judge. The cost is an agent that stops when a task needs one more tool.

TREAT_BASH_AS_WRITE_ACCESS — Treat `Bash` as write access when deciding whether an agent is read-only.
A shell can write, delete, and push. If an agent holds `Bash` and its body says it changes nothing, it is read-only in name only. The cost is that a read-only agent without `Bash` cannot run tests or read git history.

WITHHOLD_AGENT_TOOL — Withhold the `Agent` tool unless the role is to hand work to other agents.
An agent holding it can start agents of its own, up to three levels deep. If you grant it without need, each level multiplies the cost, and no level sees what the others were told. The cost is that the agent must return a large task whole instead of splitting it.

SPLIT_OUTSIDE_READS_FROM_WRITES — Split an agent that reads web pages, tickets, or other outside text from every tool that writes or sends.
Outside text can carry instructions written by a stranger. If one agent holds both kinds of tool, a web page can tell it to change the repo or post its contents. The cost is two agents and a handover where one agent would be simpler.

LEAVE_PERMISSION_MODE_UNSET — Leave `permissionMode` unset unless the role cannot work under the caller's mode.
The agent then asks for approval exactly as the caller would. If a shared agent sets `bypassPermissions`, every repo that installs it loses its approval prompts. The cost is approval prompts that interrupt a long run.

ENFORCE_LIMITS_IN_FRONTMATTER — Enforce a limit through `tools`, `disallowedTools`, or a hook rather than a sentence in the body.
The runtime applies the frontmatter on every call. If the limit is only a sentence such as "you must not edit", it holds while the model notices it, and that is not every time. The cost is coarse control, since a finer limit needs a hook script.

VERIFY_NAMES_AGAINST_RUNTIME — Verify every frontmatter key, tool name, and model name against the runtime docs or a working agent in the repo.
The runtime ignores an unknown key without an error, and a tool name that does not exist grants nothing. If you copy a name like `Read_File` from an article, the agent runs without the tool it was built around. The cost is one docs lookup per unfamiliar name.

SET_MODEL_BY_ALIAS — Set `model` only when the role is clearly lighter or heavier than the caller's work, using an alias.
The aliases are `haiku`, `sonnet`, `opus`, and `inherit`. If you write a dated model ID, it stops working when that model is retired, and the agent fails in every repo that installed it. The cost is that an alias moves to a newer model without notice.

CAP_TURNS_FOR_BOUNDED_WORK — Cap the run with `maxTurns` when the role has a known size.
A turn is one model reply with its tool calls. If an agent is stuck on a failing command, it repeats it until the budget is gone, and the cap returns the partial result instead. The cost is that a cap set too low cuts off honest work.

SCOPE_HOOKS_WITH_MATCHER — Scope every hook in the frontmatter with a `matcher` naming its tools and a `timeout` in seconds.
A hook is a command the runtime runs around a tool call. If it has no matcher, it runs on every call, and if it has no timeout, one hanging script freezes the agent. The cost is that a narrow matcher misses a tool added to the agent later.

WRITE_HOOK_PATHS_FROM_ROOT — Write each hook command path starting from `$CLAUDE_PROJECT_DIR`.
A relative path is read from the folder the agent is in at that moment. If you write a relative path, the hook breaks after one `cd` and in every worktree.

ISOLATE_PARALLEL_WRITERS — Isolate an agent that edits files and may run beside another one with `isolation: worktree`.
A worktree is a separate checkout of the same repo. If two writers share one checkout, they overwrite each other's edits, and neither one reports it. The cost is disk space, setup time, and a merge the caller must do afterwards.

KEEP_KNOWLEDGE_IN_SKILLS — Keep the role's know-how in a skill and preload it with the `skills` key, leaving the body only the role, its edges, and the return.
An agent does not receive the skills the caller already loaded. If you write the know-how into the body, the main session cannot use it, and retiring the agent loses it. The cost is the skill's full text in the agent's context on every run.

LEAVE_PROJECT_RULES_OUT — Leave conventions that CLAUDE.md already states out of the body.
An agent loads CLAUDE.md at start, like the main session. If you copy a convention into the body, the copy drifts, and the agent follows whichever it read last. The cost is that the agent is only as good as the CLAUDE.md of the repo that installs it.

WRITE_ONLY_WHAT_ROLE_MISSES — Write in the body only what a capable model would get wrong in this role.
The reader already knows how to review, test, and search. If you open with "you are an expert" and general good practice, those lines change no decision and bury the entries that do. The cost is less help for a weaker model, so test the body on the model the agent names.

STATE_EDGE_OF_ROLE — State in the body what lies outside the role and what to do on meeting it.
An agent sent to fix one module finds a bug in the next one. If the body says nothing, it fixes that too, and the caller receives changes nobody asked for. The cost is a real problem left unfixed until the caller acts on the report.

TELL_AGENT_TO_RETURN_BLOCKERS — Tell the agent to return a missing input or a blocker as its result.
An agent cannot ask the user a question. If it is not told to return the blocker, it guesses the missing input and returns a confident answer built on the guess. The cost is a wasted run whenever the caller forgot one input.

REQUIRE_CHECKS_BEFORE_RETURN — Require an agent that edits files to run the repo's tests and lint on its change before returning.
The caller cannot see the work. If the agent returns without checks, the caller reads a clean return as working code. Give such an agent `Bash`, since without it the checks cannot run. The cost is run time on every call.

SEND_HEAVY_OUTPUT_TO_FILE — Send long output such as logs or build output to a file, returning its path and a short summary.
The final message lands whole in the caller's context. If the return carries a full log, it removes the saving the separate context was created for. The cost is a file somebody must clean up, and a tool that can write it.

REQUIRE_EVIDENCE_IN_RETURN — Require the agent to name what it ran, what it read, and what it could not check.
The caller sees only the final message. If the agent may answer "done", the caller gets a claim it cannot test. The cost is a longer final message in the caller's context.

# Output Shape

WRITE_TO_AGENTS_PATH — Write the agent to `.claude/agents/<name>.md` as one file, with the opening `---` on line 1.
Frontmatter is the settings block between the `---` lines at the top of the file. If it does not parse or does not start on line 1, the runtime skips the file and reports nothing.

GIVE_NAME_DESCRIPTION_AND_TOOLS — Give the frontmatter `name`, `description`, and `tools`, and add another key only when it changes how the agent runs.
The runtime requires only the first two, and `GRANT_FEWEST_TOOLS` makes the third required here. If you add a key for decoration, it looks like working configuration.

WRITE_USE_WHEN_DESCRIPTION — Write the `description` as one line starting "Use when", naming the situation that should start the agent and what it returns.
The caller decides to hand work over from this line alone, and writes the task message from it. If the description names only a topic, the agent receives work its role does not cover. The cost is a longer line that every session loads.

NAME_INPUT_IN_DESCRIPTION — Name in the `description` any input the agent cannot find by itself, such as a branch, a path, or a ticket number.
The caller never reads the body. If an input is named only there, the caller does not send it, and the agent guesses or stops. The cost is more words in a line that every session loads.

STATE_RETURN_IN_OUTPUT_SHAPE — State the form of the final message in the agent's own `# Output Shape`, with the decision or result on the first line.
The final message is all that survives the run. If no form is stated, the agent returns its working notes, and the caller must dig the answer out. The cost is a fixed form that fits an unusual result badly.

NAME_EXCLUDED_WORK — Name in the `description` the nearby work that belongs to the caller or to another agent, starting "Not for".
"Not for fixing the findings" keeps a review agent from receiving repair work. If two agents have overlapping descriptions, they receive each other's tasks in an order nobody chose. The cost is a description to revisit whenever a nearby agent is added.

CAP_RETURN_LENGTH — Cap the final message at a stated number of lines or findings.
"At most 10 findings, worst first" can be checked. If there is no number, the return grows with the work, and the largest tasks flood the caller. The cost is findings left out, so have the agent say how many it dropped.

FIX_ROUTING_IN_DESCRIPTION — Fix an agent that receives the wrong work by changing its `description` before its body.
The body is read only after the work has arrived. If you change only the body, the agent still receives the same wrong tasks and now refuses them.

NAME_AGENT_SUBJECT_THEN_ROLE — Name the file `<subject>-<role>` in kebab-case, one to three words, ending in the work performed.
`unit-review` and `spec-triage` say what goes in and what happens to it. If the name ends in `agent`, or is a bare role such as `reviewer`, it clashes once a second agent reviews something else.

KEEP_NAME_EQUAL_TO_FILENAME — Keep the frontmatter `name` and the filename one identical string.
The runtime routes by `name` and ignores the filename. If the two differ, the file a reader opens is not the agent that runs.

KEEP_PUBLISHED_NAME_FIXED — Keep a published name fixed and unused by any other agent, skill, or rule.
Callers, hooks, and docs cite the name. If you rename an agent, every pointer to it leads nowhere until each one is updated. The cost is living with a name that fits less well.

# Validation

SCREEN_CHECK — Confirm a run of the work as a skill hit one of the three limits `WRITE_AGENT_FOR_SEPARATE_CONTEXT` names.
KEEP_KNOWLEDGE_IN_SKILLS_CHECK — Confirm the body holds no know-how beyond the role, its edges, and the return, with the rest in a preloaded skill.
GIVE_AGENT_ONE_ROLE_CHECK — Confirm the role is one sentence with no "and" joining two jobs.
GRANT_FEWEST_TOOLS_CHECK — Verify the frontmatter carries a `tools` line and every tool on it maps to an action the body asks for.
TREAT_BASH_AS_WRITE_ACCESS_CHECK — Confirm an agent described as read-only either lacks `Bash` or has a hook that blocks writing commands.
ENFORCE_LIMITS_IN_FRONTMATTER_CHECK — Confirm every "must not" in the body is also enforced by `tools`, `disallowedTools`, or a hook.
VERIFY_NAMES_AGAINST_RUNTIME_CHECK — Verify every frontmatter key, tool name, and model name appears in the runtime docs or in a working agent.
SET_MODEL_BY_ALIAS_CHECK — Confirm `model` is absent or holds an alias, with no dated model ID.
PREFER_BUILT_IN_AGENT_CHECK — Confirm no built-in agent already covers the role.
WITHHOLD_AGENT_TOOL_CHECK — Confirm `tools` lists `Agent` only where the role is to hand work to other agents.
SPLIT_OUTSIDE_READS_CHECK — Confirm no agent holds both a tool that reads outside text and a tool that writes or sends.
LEAVE_PERMISSION_MODE_UNSET_CHECK — Confirm `permissionMode` is absent, or the body names the reason the caller's mode does not work.
SCOPE_HOOKS_WITH_MATCHER_CHECK — Verify every hook carries a `matcher`, a `timeout`, and a command path starting at `$CLAUDE_PROJECT_DIR`.
ISOLATE_PARALLEL_WRITERS_CHECK — Confirm an agent holding `Edit` or `Write` that may run in parallel sets `isolation: worktree`.
LEAVE_PROJECT_RULES_OUT_CHECK — Confirm no body entry restates a convention found in CLAUDE.md or in a rule under `.claude/rules/`.
FRONTMATTER_CHECK — Verify the frontmatter opens on line 1, parses as YAML, and holds `name`, `description`, and `tools`.
DESCRIPTION_CHECK — Confirm the `description` starts "Use when" and names the starting situation, the return, and every input the caller must send.
RETURN_CHECK — Confirm the agent's `# Output Shape` fixes the first line of the final message and requires the evidence `REQUIRE_EVIDENCE_IN_RETURN` names.
STATE_EDGE_OF_ROLE_CHECK — Confirm the body names what lies outside the role and tells the agent to return blockers and missing input.
REQUIRE_CHECKS_BEFORE_RETURN_CHECK — Confirm an agent holding `Edit` or `Write` also holds `Bash` and is told to run the repo's checks.
CAP_RETURN_LENGTH_CHECK — Verify the agent's `# Output Shape` states a number that limits the final message.
NAME_EXCLUDED_WORK_CHECK — Confirm the `description` holds a "Not for" part and overlaps no other agent's description under `.claude/agents/`.
NAME_CHECK — Verify the filename and the frontmatter `name` are one identical string passing `NAME_AGENT_SUBJECT_THEN_ROLE`.
NAME_UNIQUE_CHECK — Confirm the name matches no other agent, skill, or rule under `.claude/`.
TEST_CHECK — Run the agent on one real task with a task message written only from the description, and confirm it returns the stated shape.
PATH_CHECK — Verify every path and skill name the agent mentions exists in the repo that installs it.
STYLE_CHECK — Run every check in `.claude/rules/guidance-files.md` on the agent, and confirm each one passes.
BUILD_CHECK — Run `npm run validate` in a repo that defines it, and confirm it reports no problem.
