# Security finding fields and CVSS rating

OUTSIDE_SCORE_LABELLED_CVSS_B_WITH_ACCESS_LEVEL — CVSS 4.0 names a base-only score CVSS-B.
Wrong: show a bare number. The reader takes a guess about the environment as measured.
Check: no score stands without its label.

SECURITY_FINDING_FIELDS — Each field lets the owner rerun the finding or judge it without the tester, as below.
Wrong: leave out the access level. The owner cannot tell a guess from a proof.
Check: every finding fills every field.

```text
check id and defence
access level: black-box | gray-box | white-box; scope reference
requests and responses that show it, with the identity used
verified assertion: status, header, DOM marker, other tenant's ids, or canary read back
reproduction steps
confidence: confirmed | suspected (lead), with what would confirm it
severity: CVSS-B vector and score
regression check that now guards it, or why none can
```
