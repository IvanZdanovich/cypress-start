# Session, CORS, CSRF, and response field checks

SESSION_ROTATION_LOGOUT_FLAGS_STORAGE_AFTER_REAL_SIGNIN — Script the sign-in, and test that logout also works on the server.
Wrong: inspect only anonymous cookies. Session flaws stay hidden.
Check: all four were checked after it.
Why: the matrix found all four session defects, while ZAP baseline saw only the flags of the cookie set before sign-in.

SIGNIN_AND_RESET_BODY_SAME_FOR_KNOWN_AND_UNKNOWN — You need one known account name.
Wrong: check only the status. A different body still tells an attacker which accounts exist.
Check: both bodies were compared, not only the status.
Why: the matrix found both seeded account-enumeration defects, and no scanner reported either.

CORS_WITH_FOREIGN_AND_NULL_ORIGIN_CSRF_ON_COOKIE_WRITE — Send a foreign origin and `null` on signed-in data, and a foreign Origin on a write.
Wrong: skip `null`. Sandboxed pages that send it stay allowed.
Check: each cookie route got these requests.
Why: only Nuclei found the reflected CORS defect, and no scanner found the CSRF one. A study found 27.5% of CORS-configured subdomains insecure.

DEBUG_METRICS_GIT_LISTING_JUDGED_BY_BODY — Keep a short path list per stack.
Wrong: trust the status. A 200 error page reads as exposure and a real one can pass.
Check: each hit quotes the body.
Why: the matrix found the seeded debug endpoint, `.git` folder, and listing, plus `/metrics` and `/ftp` on Juice Shop; scanners reported none.

API_FIELDS_COMPARED_WITH_UI_CREDENTIAL_LIKE_FLAGGED — One page and one response per route are enough.
Wrong: check only status codes. Internal fields reach every caller unseen.
Check: each route's extra fields are listed.

JWT_EXPIRY_AND_AUDIENCE_NEED_WHITE_BOX_OR_STALE_TOKEN — An outsider cannot sign an expired token.
Wrong: claim it verified. The report holds a false all-clear.
Check: the report marks both checks that way.
