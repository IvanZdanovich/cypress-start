# markdownlint, link check, and docs build gates

BUILD_FAILS_ONLY_ON_LINKS_PLACEHOLDERS_FILLER_PARSE_HEADINGS — These doc checks are rarely wrong.
Wrong: gate on a stock prose style. It raises hundreds of alerts and catches no content defect.
Check: the CI documentation gate fails on no readability score, no stock prose style, and no style-only markdownlint rule.
Why: on 1,722 Kubernetes pages, stock Google and Microsoft Vale styles raised 299 and 255 alerts per 1,000 lines. On 32 seeded defects they caught 4 and 7.

MARKDOWNLINT_MD013_MD033_MD060_OFF — They cover line length, inline HTML, and table alignment.
Wrong: keep the defaults. Real findings drown in style alerts.
Check: all three are off in the config.
Why: with defaults, markdownlint-cli2 0.23.3 raised 232,310 alerts on the Kubernetes docs, 72% of them inline HTML. On three clean pages, 14 alerts were table alignment and line length.

LINKS_CHECKED_ON_BUILT_HTML_OF_STATIC_SITE — Check the Markdown source only when no generator builds the docs.
Wrong: check the source of a generated site. Site routes such as `/docs/...` exist only after the build, so good links fail.
Check: the link check runs after the build.
Why: on Kubernetes Markdown source, lychee 0.24.2 reported 8,232 broken links, nearly all of that kind.

READABILITY_SCORE_IS_HINT_NOT_GATE — Formulas such as Flesch-Kincaid were built on school texts, and are not validated for technical docs.
Wrong: gate on them. Whole-file scores can mislead: on the fixture they flagged a four-sentence page as hard.
Check: no build fails on a score.
