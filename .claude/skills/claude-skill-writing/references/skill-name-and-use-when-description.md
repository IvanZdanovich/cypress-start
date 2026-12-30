# Skill name and "Use when" description

TRIGGER_ONE_TASK_FAMILY_BY_OUTPUT_PATH_OR_OUTCOME — A narrow trigger misses some nearby work, and that is acceptable.
Wrong: trigger on something always present, such as every edit. The skill starts on work it cannot help.
Check: the trigger names what the task produces, the paths it touches, or its outcome.

DESCRIPTION_USE_WHEN_SITUATIONS_ONE_LINE_MAX_50_WORDS — The runtime chooses skills by this line alone and loads it in every session.
Wrong: put rules in it. They cost context everywhere and change nothing until the skill loads.
Check: it starts "Use when", names the most common situations, and holds at most 50 words.

DESCRIPTION_NAMES_WHEN_NOT_THE_STEPS_IN_ORDER — An agent can follow a short list of steps in the description and never open the skill.
Wrong: write "reviews the code between tasks". The Superpowers authors saw agents do one review, while the skill itself asked for two.
Check: the description gives situations and results, and no sequence of steps.

DESCRIPTION_ENDS_NOT_FOR_WITH_OWNING_SKILL — "Not for rules; use claude-rule-writing" is one example.
Wrong: leave it out. Two neighbours start on one task, and the agent loads advice that does not fit.
Check: it ends with "Not for" and names the skill that owns that work.

NAME_COMPLETES_USE_THE_FOLLOWING_SKILL_FOR — The phrase must say the work in at most six words.
Wrong: `conversational-engine`. A reader cannot tell from a listing what it does.
Check: "Use the following skill for <name>" reads as a plain phrase, as with `javascript-functional-programming`.

NAME_1_TO_3_SPECIFICS_WIDEST_FIRST — Language or platform, then framework or tool, then style, as in `python-django-development`.
Wrong: order them another way. Two skills for one stack sit apart in every listing.
Check: the name opens with one to three specifics, widest first, followed by the work.

NAME_ENDS_WITH_WORK_NOUN_NOT_ROLE_WORD — Use debugging, testing, design, review, setup, or writing.
Wrong: end with helper, manager, or engine. The name only says that the skill exists.
Check: the last word is work a user would ask for.

NAME_SPELLS_OUT_A11Y_I18N_JS_KEEPS_API_SQL_CSS — A junior developer may not know `a11y`, `i18n`, or `lcp`.
Wrong: `js-a11y`. A reader cannot tell what the skill is for.
Check: the only short forms are ones every developer uses: `api`, `http`, `sql`, `css`, `ui`, `cli`.

NAME_SPECIFIC_ONLY_IF_ADVICE_IS_WRONG_FOR_NEARBY_STACK — `chrome-devtools-cli-scripting` fits, because every command is Chrome-only.
Wrong: add a specific that changes nothing. It invites a copy of the skill for each stack.
Check: for each specific, you can name a stack where the advice would mislead.

NAME_CARRIES_PARADIGM_IF_STACK_USED_IN_OTHER_STYLES — Place it after the framework: `fastify-functional-api-development`.
Wrong: leave it out. The skill loads for class-based work, where its advice misleads.
Check: the name and the description carry the style whenever the stack is also used in another one.

NAME_WORDS_FROM_INSTALLED_SKILLS_REPEATED_IN_DESCRIPTION — The runtime matches on the description.
Wrong: use `troubleshooting` beside an installed `debugging`. One kind of work gets two names.
Check: each word of the name matches the installed word for the same thing, and each specific is in the description.

PUBLISHED_NAME_FIXED_UNIQUE_CITATIONS_UPDATED_ON_RENAME — Rename only a name that fails `NAME_COMPLETES_USE_THE_FOLLOWING_SKILL_FOR`.
Wrong: rename and leave the citations. Other skills, rules, and docs then lead nowhere.
Check: the folder name equals the frontmatter `name`, and no other skill or rule has it.
