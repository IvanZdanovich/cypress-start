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
Done when it reports no drift, or `node scripts/l10n.js sync` fixed it in a separate change. If you edit drifted files, a reviewer cannot tell your change from the old drift.

LIST — List the keys near the new concept with `node scripts/l10n.js list --prefix=<prefix> --json` before you add one.
Done when you know whether a key for the concept exists, and you reuse it if it does. If you skip the search, a near-duplicate key splits one concept in two.

EDIT — Edit keys only through `node scripts/l10n.js`, and preview each change with `--dry-run`.
Done when every file in `cypress/localization/` holds the change in sorted position, and every usage reads a key that exists. If you edit a file by hand, one language misses the key or the sort breaks.

```text
node scripts/l10n.js add <key> <english-value> [--<lang>="value"]
node scripts/l10n.js rename <old-key> <new-key>
node scripts/l10n.js remove <key> [<key> ...]
```

REGENERATE — Regenerate `cypress/support/l10n.d.ts` with `npm run l10n:gen-types` after any add, rename, remove, or sync.
Done when the `L10nKey` union lists exactly the keys of `en-localization.json`. `checkJs` is off, so nothing fails at build time. If you skip it, the editor offers keys that no longer exist.

REFRESH — Refresh the active map with `LANGUAGE=en npm run pretest` before you run specs that read a changed value.
Done when `cypress/localization/l10n.json` holds the new values. If you only regenerate types, specs still read the old ones.

VALIDATE — Validate the locale files with `node scripts/l10n.js validate`.
Done when it reports no problem with grammar, flatness, sort order, prefix collisions, or values in any language. The types come from English only, so if you skip this, drift in another language goes unseen.

# Reasoning Principles

LITERAL_UI_TEXT_REPLACED_BY_L10N_KEY — Add the key when none exists; it is the contract between the frontend and the tests.
Wrong: keep the literal. It ignores the active language and breaks when the wording changes.
Check: no spec or command compares visible text with a string literal.

L10N_READ_BY_LITERAL_BRACKET_KEY_NO_FALLBACK — Write `l10n['itemList.title']`; only a literal key is checked against `L10nKey`.
Wrong: write `l10n[key] || ''`. A missing key hides until the assertion compares against an empty string.
Check: specs and commands hold no `t()`, `tGroup()`, nested `l10n.` access, built key, or fallback.

L10N_JSON_IS_GENERATED_NEVER_HAND_EDITED — Pretest copies the `LANGUAGE` file to `cypress/localization/l10n.json`; read it through the global `l10n`.
Wrong: edit it by hand. The next run overwrites your change.
Check: no commit changes that file, and no spec imports it.
Why: `cypress/support/strict-map.js` makes a read of an unknown key throw.

ONE_KEY_PER_CONCEPT_DUPLICATES_MERGED — Point every usage at the key that stays, then remove the others.
Wrong: keep two keys for one concept. A wording change fixes half the usages and leaves the rest stale.
Check: no two keys share one concept, and no key is named after its English text.

ONE_SPELLING_PER_CONCEPT_WORDING_DEFECT_IN_BUG_LOG — Use `toast` over `toaster`, `common.list.noResults`, `create` over `creation`, and `{{var}}` over `{var}`.
Wrong: keep mixed spellings. One concept splits across several keys.
Check: each concept uses one spelling, and each real wording defect has a `bug-log/` entry.

COMMON_KEY_ONLY_IF_TEXT_IS_IDENTICAL_EVERYWHERE — It must also belong to a reusable component or a domain noun; otherwise keep it under its feature.
Wrong: move a string that only looks shared. `common` fills with strings no other page uses.
Check: every `common.*` key has usages on two or more pages.

```text
common.button.*                  identical buttons
common.validation.specialChars   shared special-characters message
common.<component>.*             reusable components such as filter, paginator, list
common.entity.*                  domain noun labels reused across filters, tables, forms
common.status.*, common.priority.*, common.language.*, common.accessLevel.*, common.scoringType.*
common.toast.title.*             generic toast titles
```

VALUE_UPDATED_IF_PRODUCT_CHANGED_KEY_SPLIT_IF_MEANING — Update the value when the app changes the string; split the key when its meaning splits.
Wrong: keep two meanings under one key. One of them gets the wrong value.
Check: every usage of the key means the same thing.

KEY_REMOVED_ONLY_AFTER_SEARCH_FINDS_NO_USAGE — Search specs, commands, and the frontend if you have it.
Wrong: keep dead keys. Nobody can tell which strings the tests really cover.
Check: a search for the key finds nothing outside the locale files.

LANGUAGE_SWITCH_SPEC_RUN_WITH_TARGET_LANGUAGE — Assert `l10n['key']`, so the expected text comes from the active language.
Wrong: assert a literal translation. The spec needs a branch per language.
Check: no spec has a branch or a string for one language.

# Output Shape

L10N_KEY_FEATURE_AREA_ELEMENT_ROLE_MAX_5_SEGMENTS — Write `feature.area.element[.role]` in `lowerCamelCase`; use five only for table headers and option groups.
Wrong: name a key after its English text. The name is false once the wording changes.
Check: every string of one field sits under `feature.area.field.*`, and no key has more than 5 segments.

```text
presentational  title, label, placeholder, hint, tooltip, message, option, column, tab, empty
validation      required, maxLength, minLength, duplicate, invalid, specialChars
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
VALIDATE_CHECK — Run `node scripts/l10n.js validate` and confirm it reports no problem.
TYPES_CHECK — Confirm `l10n.d.ts` was regenerated after the last key change.
