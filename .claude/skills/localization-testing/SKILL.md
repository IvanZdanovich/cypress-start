---
name: localization-testing
description: Use when asserting localized UI text in a Cypress spec or command, or adding, renaming, merging, or removing `l10n` keys across the locale JSON files and their generated types. Not for theme colours; use colour-theme-testing.
---

# Intent

Produce text assertions that read every expected string from one flat, typed key per concept, so a wording change needs one edit.
When entries conflict or none applies, choose the option that keeps one key per concept and fails loudly on a bad key.

# Steps

FLOW: CHECK → LIST → EDIT → REGENERATE → REFRESH → VALIDATE

CHECK — Check the locale files for drift with `node scripts/l10n.js sync --check` before you edit a key.
Done when the check reports no drift, or `node scripts/l10n.js sync` fixed it in a separate change. If you edit drifted files, your change and the old drift land in one diff, and a reviewer cannot tell them apart.

LIST — List the keys near the new concept with `node scripts/l10n.js list --prefix=<prefix> --json` before adding one.
Done when you know whether a key for the concept already exists, and you reuse it if it does. If you skip the search, a near-duplicate key splits one concept in two.

EDIT — Edit keys only through `node scripts/l10n.js`, previewing each change with `--dry-run`.
Done when every locale file in `cypress/localization/` holds the change in sorted position, and every usage reads a key that exists. The CLI writes every locale file the same way. If you edit a file by hand, one language misses the key or the sort breaks.

```text
node scripts/l10n.js add <key> <english-value> [--<lang>="value"]
node scripts/l10n.js rename <old-key> <new-key>
node scripts/l10n.js remove <key> [<key> ...]
```

REGENERATE — Regenerate `cypress/support/l10n.d.ts` with `npm run l10n:gen-types` after any add, rename, remove, or sync.
Done when the `L10nKey` union lists exactly the keys of `en-localization.json`. If you skip it, the editor offers keys that no longer exist. `checkJs` is off, so nothing fails at build time.

REFRESH — Refresh the active map with `LANGUAGE=en npm run pretest` before running specs that read a changed string.
Done when `cypress/localization/l10n.json` holds the new strings. If you only regenerate types, specs still read the old strings.

VALIDATE — Validate the locale files with `node scripts/l10n.js validate`.
Done when it reports no problem. It checks grammar, flatness, sort order, prefix collisions, and values in every language. The type union is built from English only, so if you skip this, drift in another language goes unseen.

# Reasoning Principles

REPLACE_LITERAL_TEXT — Replace every literal UI string in a spec or command with an `l10n['key']` lookup, adding the key when none exists.
The key is the contract between the frontend and the tests. If you keep a literal, it skips the active language and breaks when the wording changes. The cost is a key lookup on every text assertion.

READ_WITH_LITERAL_BRACKETS — Read strings with a literal bracket key, such as `l10n['itemList.title']`, never through `t()`, `tGroup()`, nested access, a built key, or a fallback.
Only a literal key is checked against `L10nKey`, so a renamed key fails while you edit. If you write `l10n[key] || ''`, a missing key hides until the assertion fails. Following this costs nothing.

LEAVE_ACTIVE_MAP_GENERATED — Leave `cypress/localization/l10n.json` to the generator, and read it through the global `l10n`.
Pretest copies the `LANGUAGE` locale file there, and `cypress/support/strict-map.js` makes a read of an unknown key throw. If you edit it by hand, the next run overwrites your change. Following this costs nothing.

KEEP_ONE_KEY_PER_CONCEPT — Keep one key per concept, and point every usage at it.
If two keys hold one concept, a wording change fixes half the usages and leaves the rest stale. To merge duplicates, point every usage at the survivor first, then remove the others. The cost is a merge pass when duplicates appear.

PICK_ONE_SPELLING — Pick one spelling per concept, and log a real wording defect in `bug-log/`.
Use `toast` over `toaster`, `common.list.noResults` over result-not-found variants, `create` over `creation`, and `{{var}}` over `{var}`. If you keep mixed spellings, one concept splits across several keys. The cost is a bug entry for each product wording defect.

UPDATE_OR_SPLIT_KEY — Update the value when the frontend changes the text, and split the key when its meaning splits.
If one key keeps two meanings, one of them shows the wrong string. The cost is a rename pass for the usages that move.

PROMOTE_SHARED_STRINGS — Promote a string to `common.*` only when it is identical everywhere and tied to a reusable component or a domain noun.
Otherwise keep it under the owning feature. If you promote a string that only looks shared, `common` fills with strings no other page uses. The cost is a judgement on what is truly shared.

```text
common.button.*                  identical buttons
common.validation.specialChars   shared special-characters message
common.<component>.*             reusable components such as filter, paginator, list
common.entity.*                  domain noun labels reused across filters, tables, forms
common.status.*, common.priority.*, common.language.*, common.accessLevel.*, common.scoringType.*
common.toast.title.*             generic toast titles
```

REMOVE_DEAD_KEY — Remove a key only after a search shows that no spec, command, or frontend file uses it.
If you keep dead keys, nobody can tell which strings the tests really cover. If you remove a used key, the type check fails. The cost is one search per removal.

ASSERT_LANGUAGE_FROM_ACTIVE_MAP — Assert `l10n['key']` in a language-switch spec run with the target `LANGUAGE`.
The expected text then comes from the active language, so one spec covers every language. If you assert a literal translation, the spec needs a branch per language. Following this costs nothing.

# Output Shape

SHAPE_KEY_AS_FEATURE_PATH — Shape each key as `feature.area.element[.role]`, in `lowerCamelCase` segments, with at most 5 segments.
Use five segments only for table headers and option groups, and group every string of one field under `feature.area.field.*`. If you name a key after its English text, it loses its meaning when the wording changes. The cost is a longer key.

```text
presentational  title, label, placeholder, hint, tooltip, message, option, column, tab, empty
validation      required, maxLength, minLength, duplicate, invalid, specialChars
```

# Validation

SHAPE_KEY_AS_FEATURE_PATH_CHECK — Confirm every key matches `feature.area.element[.role]` with at most 5 segments.
KEEP_ONE_KEY_PER_CONCEPT_CHECK — Confirm no two keys share one concept and no key is named after its English text.
REPLACE_LITERAL_TEXT_CHECK — Confirm no spec or command compares visible text with a string literal.
READ_WITH_LITERAL_BRACKETS_CHECK — Confirm no `t()`, `tGroup()`, nested `l10n.` access, fallback, or built key remains in specs or commands.
PICK_ONE_SPELLING_CHECK — Confirm each concept uses one spelling and each wording defect has a `bug-log/` entry.
REGENERATE_CHECK — Confirm `l10n.d.ts` was regenerated after the last key change.
VALIDATE_CHECK — Run `node scripts/l10n.js validate` and confirm it reports no problem.
