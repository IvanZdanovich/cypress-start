# Skill claims: checking, wording strength, and trials

TECHNICAL_CLAIM_CHECKED_IN_DOCS_SOURCE_OR_RUN — Run every example that can run, and mark a claim you could not check as an assumption.
Wrong: write from memory. A published tenant policy in one skill failed with a cast error on every reused database connection.
Check: each claim about a language, runtime, or tool has a source or a run behind it.

POINT_FROM_FAILURE_THAT_HAPPENED — A failure gives the reader something to test, and something to weigh in a conflict.
Wrong: write a preference with no failure behind it. The reader cannot tell when it matters.
Check: you can name where each failure was seen: a trial, a review, or an incident.

WRONG_LINE_STRONGEST_NUMBER_PLUS_VERSION — The version tells a reader when the advice stops applying.
Wrong: "blocking is slow". "One sleep call turned 50 requests into a 5-second queue" convinces.
Check: each number that depends on a version names it.

OPINION_WORDED_AS_DEFAULT_MEASURED_CLAIM_AS_RULE — Practitioner opinion is often right but sometimes only fashion.
Wrong: state an opinion as a hard rule. It blocks a better local choice.
Check: no point backed only by opinion is worded as a hard rule.

SAFETY_CLAIM_NAMES_ITS_ENFORCER — The enforcer is the language, a tool, a run-time check, a test, or nothing.
Wrong: write that a TypeScript type, a Python type hint, or an OpenAPI document protects the program. None checks data at run time.
Check: no point credits a type, a schema, or a document with checking data at run time.

ADVICE_STATES_VERSION_SIZE_OR_PROJECT_CONDITION — Leave the condition out only where breaking the rule makes the program wrong or unsafe.
Wrong: write the advice as always true. The agent applies it where it only adds work.
Check: every point without a condition guards correctness or safety, or holds for every case the description names.

NATIVE_FEATURE_BEFORE_NEW_DEPENDENCY — A native feature adds nothing to install, learn, or upgrade.
Wrong: recommend a library first. Every project that installs the skill pays for it.
Check: each recommended dependency names the need that the native option does not meet.

AMOUNT_AS_TESTABLE_NUMBER_WITH_SOURCE_OR_STARTING_POINT — Name the measurement or document behind the number.
Wrong: write "concise", or invent a number. The first cannot fail, and the second reads as a measured limit.
Check: each amount passes or fails, and has a source or the words "starting point".

AB_TRIAL_FRESH_SESSIONS_WITH_VS_WITHOUT_SKILL — Use tasks that name none of the skill's risks, and score both sides on the same facts.
Wrong: ship without a trial. In one batch, two of four units changed no scored result.
Check: each point that changed no result was cut, rewritten, or kept for a stated reason.
Why: if the side without the skill gets nearly everything right, the tasks are too easy to show a difference.

TRIAL_ON_WEAKEST_MODEL_TEAM_USES — A stronger model hides points that a weaker one still needs.
Wrong: cut a point after a trial on the strongest model only. The weaker one starts to fail, and nobody connects the two.
Check: the trial names the model it ran on.

DOUBTFUL_POINT_SCORED_4_KEEP_3_REWRITE_2_DROP — Count one each: against a likely default, names its defect, says something new, used by a step or check.
Wrong: keep a weak point because its author likes it. It hides the points around it.
Check: each doubtful point scores three or four.
