# Sentence length, term choice, and runnable examples

SENTENCE_25_WORDS_OR_FEWER_COMMON_WORDS — Always split a sentence over 30 words.
Wrong: join three facts in one sentence. A reader with English as a second language must read it twice.
Check: each LONG_SENTENCE finding in the changed files is split or is a list or table that only looks long.

TERM_EXPLAINED_IN_PLAIN_WORDS_AT_FIRST_USE — Write "running it twice changes nothing"; no linter studied caught an unexplained word.
Wrong: write "The report command is idempotent". A reader who does not know the word stops.
Check: each term a junior developer would not know is explained.

ONE_NAME_PER_THING_ON_ALL_PAGES — Keep a short term list, because no linter studied caught this.
Wrong: call one thing a workspace and then a project. Readers look for two things.
Check: a search for the second name finds nothing.

EXAMPLE_RUNS_AS_WRITTEN_OR_SAYS_FRAGMENT — Include its imports and setup.
Wrong: show one JSON field or a call without its import. The reader copies it, and it fails.
Check: each example was run, or is marked as a fragment.
Why: only 26.3% of about 2.16 million code examples in NPM package docs compiled without errors.

EXAMPLE_HAS_SENTENCE_WHAT_IT_SHOWS_WHAT_TO_CHANGE — Developers rated examples without an explanation as a blocker.
Wrong: give a bare block. Readers cannot adapt it to their case.
Check: every code block has that sentence.

NO_FILLER_NOTE_COMPREHENSIVE_DIVE_IN_SEAMLESS — Drop "it is important to note", "comprehensive guide", "let's dive in", and "seamless".
Wrong: write "It is important to note that the port is 8080". "The port is 8080" says the same.
Check: the doc script reports no FILLER.
Why: On the Kubernetes docs, "it is important to note" appeared 11 times, and each sentence works without it.

NO_SIMPLY_EASILY_OBVIOUSLY_ABOUT_READERS_WORK — Judge each use by hand, because "just a subset" is fine.
Wrong: call the reader's work easy. You blame readers who struggle.
Check: no such word judges a task.

BOLD_BOXES_EMOJI_ONLY_FOR_MUST_NOT_MISS — Bold that marks a defined term is fine.
Wrong: put bold on every line and emoji in headings. They mark nothing, so the real warning blends in.
Check: each marked text is a warning or a term.

NO_TODO_TBD_FIXME_LOREM_EVEN_IN_HIDDEN_COMMENTS — Remove them before publishing.
Wrong: publish a placeholder. It tells the reader the page is not finished.
Check: the doc script reports no PLACEHOLDER.
Why: the Kubernetes docs still held hidden TODOs such as "Uncomment this for 1.6", years after that release.
