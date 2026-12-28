# Code comments, docstrings, and decision records

COMMENT_STATES_INTENT_OR_CONSTRAINT_NOT_NEXT_LINE — Write only what the code cannot show.
Wrong: write a comment that repeats the next line. It is a second copy that turns false when the code changes.
Check: no new code comment restates the line below it.

DOCSTRING_HOLDS_INPUTS_OUTPUTS_ERRORS_SIDE_EFFECTS — Link a guide or decision record for the rest.
Wrong: put them inside a docstring. They bury the contract, and readers looking for a guide do not find them.
Check: no public docstring holds a tutorial or history.

DECISION_RECORD_CONTEXT_DECISION_ALL_CONSEQUENCES — Write one per significant decision, and mark a replaced one superseded.
Wrong: keep a decision only in chat or a pull request. The next team argues it again.
Check: each record holds all three parts.
