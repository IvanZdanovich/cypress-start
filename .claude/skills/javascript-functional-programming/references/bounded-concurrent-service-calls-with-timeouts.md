# Bounded concurrent service calls with timeouts

AT_MOST_8_CALLS_AT_ONCE_OVER_DATA_SIZED_LIST — Eight async workers that read one shared `list.entries()` iterator need no package.
Wrong: call `Promise.all` over the whole list. Every request starts at once: two small-model agents of three did this. Large lists then use up connections, and remote services answer with rate-limit errors.
Check: every `Promise.all` over a list built from data runs through a limit.

CALL_TIMEOUT_BY_SETTIMEOUT_ABORT_AND_PROMISE_RACE — One `setTimeout` aborts an `AbortController` and ends the race; clear it afterwards.
Wrong: leave it out. Under a limit, eight calls that never answer stop the whole list.
Check: Run one call that never answers, and confirm the other items finish and this one is reported.
Why: `AbortSignal.timeout` is enough only for a direct `fetch`. Its timer does not keep Node.js 26 running, so with a call that held no connection, the program ended with exit code 13.
