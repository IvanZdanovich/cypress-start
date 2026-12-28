# Function names by action, subject, and side effect

PUBLIC_FUNCTION_NAMED_ACTION_AND_SUBJECT_UNIQUE_IN_PROJECT — Write `getCustomer` or `takeStock`; keep private helpers and names that a library fixes.
Wrong: write `get`, `load`, or `validate`. The same name lands in every module, and a search finds all of them.
Check: each new public function and method has a name that holds an action and a subject and is defined once in the project.
Why: the subject is repeated in `customers.getCustomer()`, which is fine.

FUNCTION_NAME_SAYS_NETWORK_CALL_OR_MESSAGE — Write `fetchCreditScore` or `markOrderPaidAndEmailReceipt`; a long name often shows that the function should be two.
Wrong: write `creditScore`. It reads like a stored value, and someone calls it in a loop. If you write `markPaid`, a script that repairs old orders mails every customer.
Check: the public function around each HTTP, mail, and queue call names it.

GET_THROWS_ON_MISS_FIND_RETURNS_UNDEFINED — The caller then knows from the name whether to handle a missing record.
Wrong: write `findById` for one that throws. Next to `findByEmail` that returns nothing, the caller checks for a value that never comes and misses the error.
Check: no `get` lookup returns `undefined` for a missing record, and no `find` lookup throws for one.
