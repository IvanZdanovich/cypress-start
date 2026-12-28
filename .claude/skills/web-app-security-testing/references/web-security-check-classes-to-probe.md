# Web security check classes to probe

What an outside check can confirm for each class, measured on a seeded Express 5 shop with 37 removed defences and on
OWASP Juice Shop 20.5.0. Black-box means the running app, its traffic, and the accounts the environment hands out.
Gray-box adds shipped code and source maps, an OpenAPI document, and accounts per role.

| class                                                                   | black-box confirms                                       | gray-box adds                                     | stays invisible from outside                                    |
| ----------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------- |
| object-level authorization: read, write, delete, list                   | with two accounts in two tenants                         | id formats and routes from the API document       | rows of tenants you hold no account in                          |
| function-level authorization                                            | routes found by crawling                                 | routes in the API document and shipped JavaScript | routes nobody links or ships                                    |
| mass assignment, skipped workflow step                                  | from observed write bodies and flows                     | field lists from schemas                          | server-side effects with no visible result                      |
| cookie flags, session rotation, logout, rate limit, account enumeration | yes                                                      | nothing more                                      | timing enumeration below network jitter                         |
| JWT `alg: none`, stripped signature                                     | with an issued token                                     | nothing more                                      | expiry and audience checks, which need the key or a stale token |
| token stored in the browser                                             | after a real UI sign-in                                  | nothing more                                      | nothing                                                         |
| security headers, CSP, framing, CORS, CSRF, open redirects              | yes                                                      | nothing more                                      | nothing                                                         |
| stack traces, debug endpoints, `.git`, directory listings               | with a short path list and malformed requests            | nothing more                                      | paths not in the list                                           |
| secrets and source maps in shipped code                                 | yes, the code is public                                  | routes and keys read from the maps                | server-side secrets                                             |
| reflected, stored, and DOM XSS                                          | with a marker payload in a browser                       | sinks found in source maps                        | sinks behind roles you lack                                     |
| SQL and NoSQL injection                                                 | suspected from errors, confirmed by a boolean difference | parameters from the API document                  | blind injection with no visible difference                      |
| SSRF                                                                    | only against the app's own address                       | parameter names from the schema                   | internal network reach, which needs an outside callback         |
| runtime and component CVEs                                              | with a CVE scanner whose template tests behaviour        | versions read from shipped code                   | components patched in place                                     |

## Order of checks

1.  Read the scope. With no scope, run steps 2 to 4 only.
2.  Discovery, passive: pages, forms, overlays, scripts, source maps, and the API document if public.
3.  Headers on a page, a 404, and a malformed-body 400; cookies and web storage after a real sign-in.
4.  Shipped code: keys, source maps, admin routes.
5.  With scope: object and function authorization with two tenants and two roles, mass assignment, workflow steps.
6.  With scope: session rotation, logout, throttling on a name with no account, enumeration, `alg: none`.
7.  With scope: CORS with a foreign origin and `null`, CSRF with a foreign Origin, redirects.
8.  With scope: debug, metrics, VCS, and listing paths; API fields compared with the UI; malformed parameters per route.
9.  With scope: XSS and injection with markers and boolean differences; SSRF at the app's own address; upload size and name.
10. With scope and gray-box access: schemathesis with two peers; one allowlisted CVE scan at a set rate.
11. Diff scanner output by rule against the noise baseline, and keep only findings with checked evidence.

## What an outside check cannot cover, and what does

| gap                                                          | covered by                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| token expiry, audience, and key handling                     | white-box review, or a stale token from the environment                 |
| blind injection, internal SSRF reach, deserialization        | authorised active testing with an outside callback, or code review      |
| tenants and roles you hold no account for                    | accounts from the owner, or code review                                 |
| business-logic abuse such as refund fraud or race conditions | threat modeling with the owner; race checks need authorised concurrency |
| unknown flaws                                                | a penetration test or a bug bounty                                      |
