# Rule filename and paths glob frontmatter

RULE_AT_CLAUDE_RULES_TOPIC_MD — The runtime loads rules only from that folder.
Wrong: keep a rule anywhere else. It never loads.
Check: the file is `.claude/rules/<topic>.md`, and every path it names exists in the repo that installs it.

FRONTMATTER_ONLY_PATHS_EACH_GLOB_QUOTED_ON_OWN_LINE — Frontmatter is the settings block between the `---` lines; an unscoped rule has none.
Wrong: put a value on the `paths:` line. The globs become one plain string, and the rule stops matching without any error.
Check: `paths:` is alone on its line, and it is the only key.

GLOB_DOUBLE_STAR_BRACES_ESCAPED_BRACKET — Use `**` for any depth, `{a,b}` for alternatives, and `\[` for a literal `[`.
Wrong: leave a `[` unescaped. It starts a set of allowed characters, and the glob matches the wrong files.
Check: a listing of each glob shows at least one file and no unrelated one.

NAME_COMPLETES_APPLY_THE_FOLLOWING_RULE_TO — The phrase names the files it loads on, in at most four words.
Wrong: `static-analysis` names a topic. A reader cannot tell from a listing which files load the rule.
Check: "Apply the following rule to <name>" reads as a plain phrase, as with `python-tests`.

NAME_1_TO_3_SPECIFICS_WIDEST_FIRST — Language or platform, then framework or tool, then style, as in `github-actions-workflows`.
Wrong: order them another way. Two rules for one stack sit apart in every listing.
Check: the name opens with one to three specifics, widest first, followed by the file kind.

NAME_ENDS_WITH_FILE_KIND_NOUN — Use tests, components, migrations, or files; `reqs/**/*.e2e.spec.js` gives `e2e-specs`.
Wrong: end with a topic such as `safety`. Nobody can tell which files load the rule.
Check: the last word is the file kind that the glob sets apart.
Why: a second rule on another rule's files may end in its topic, as `github-actions-security` does.

NAME_SPELLS_OUT_A11Y_I18N_JS_KEEPS_API_SQL_CSS — A junior developer may not know `a11y` or `i18n`.
Wrong: `js-a11y`. A reader cannot tell what the rule covers.
Check: the only short forms are ones every developer uses, such as `api`, `sql`, `css`, and `ui`.

NAME_SPECIFIC_ONLY_IF_RULE_IS_WRONG_FOR_NEARBY_STACK — The general file stays bare.
Wrong: add `javascript-` to a rule that fits any stack. It invites a copy for each language.
Check: for each specific, you can name a stack in the same tree where the rule would mislead.

NAME_CARRIES_PARADIGM_IF_FILES_USE_OTHER_STYLES — `typescript-functional-code` tells a reader the rule bans classes.
Wrong: `typescript-style`. A reader installs it on class-based code, where its advice misleads.
Check: the style follows the language whenever the matched files are also written in another style.

NAME_WORDS_FROM_INSTALLED_UNITS — Use the word that installed rules and skills already use for the same thing.
Wrong: use `specs` beside an installed `tests`. One file kind gets two names, and overlaps are hidden.
Check: every word in the name matches the installed word for that stack or file kind.

PUBLISHED_NAME_FIXED_UNIQUE_CITATIONS_UPDATED_ON_RENAME — Rename only a name that fails `NAME_COMPLETES_APPLY_THE_FOLLOWING_RULE_TO`.
Wrong: rename and leave the citations. Other rules, skills, and docs then lead nowhere.
Check: no other rule or skill has the name, and a search finds no citation of the old one.
