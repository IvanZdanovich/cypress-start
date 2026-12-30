# Moving skill points into check scripts

PATTERN_CHECKABLE_POINT_IN_SCRIPT_NOT_PROSE — A script costs no context until it fails, but it sees text, not meaning.
Wrong: write the point as prose. Every session pays to read it, and the agent can still forget it.
Check: no point in the skill states what a linter or the skill's own script already checks.

POINT_MOVED_TO_SCRIPT_BEFORE_CUT_FROM_SKILL — Keep the point in the skill when neither a script nor a linter can check it.
Wrong: cut a point because it looks obvious. One review cut 204 entries this way, and most had to come back.
Check: every cut point has a script rule, a linter rule, or a trial that shows agents do it unasked.

SCRIPT_RULE_TRIED_ON_HUNDREDS_OF_REAL_FILES — Read what it flags before you ship it.
Wrong: test only on your own examples. A `setState` rule flagged 134 places, so it went back to the skill as a judgment.
Check: you read the findings from a few hundred real files, and false alarms were fixed.

SCRIPT_FAILURE_PRINTS_REASON_RESULT_FIX_COST_EXAMPLE — The output is the only guidance the agent sees at that moment.
Wrong: print only a rule name. The agent guesses a fix or silences the rule.
Check: each failure prints why, what goes wrong, what to do instead, its cost, and one failing and one passing example.

SCRIPT_EXITS_1_EXCEPTION_NEEDS_COMMENT_WITH_REASON — A written reason lets a reviewer judge the exception.
Wrong: print warnings and exit 0. The findings pile up unread.
Check: every finding exits 1, and an exception is a comment that names the rule and gives a reason.

SCRIPT_RULE_AS_DATA_WITH_BAD_AND_GOOD_EXAMPLE — Keep the script and its data under `references/`, and name the script in `# Validation`.
Wrong: ship a rule without examples. A pattern that matches nothing looks like clean code.
Check: the script flags each rule's `bad` example and passes its `good` one.
