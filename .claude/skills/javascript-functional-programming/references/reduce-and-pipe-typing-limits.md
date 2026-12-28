# Reduce and pipe typing limits

REDUCE_ONLY_TO_ONE_VALUE_WITH_INITIAL_VALUE — For lookups and groups, use `Object.fromEntries`, `Object.groupBy`, or `Map.groupBy`.
Wrong: write a `reduce` with branches and object building. It hides the logic and weakens TypeScript types.
Check: every `reduce` passes an initial value and builds no lookup.

PIPE_SHORT_ENOUGH_FOR_EXACT_INFERRED_TYPE — Check the inferred type of `pipe` or `compose` past about 6 functions, and split into named steps.
Wrong: the chain is too long. TypeScript quietly infers `unknown` or `any`, so type errors pass and editor suggestions stop working.
Check: no long call infers `unknown` or `any`.
