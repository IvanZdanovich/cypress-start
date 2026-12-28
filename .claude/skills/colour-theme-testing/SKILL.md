---
name: colour-theme-testing
description: Use when asserting a theme colour in a Cypress spec or command, or adding, renaming, merging, or removing `colours` keys across the theme JSON files and their generated types. Not for UI text; use localization-testing.
---

# Intent

Produce colour assertions that read every expected colour from one flat, typed key per visual concept, so a theme change needs one edit.
When entries conflict or none applies, choose the option that keeps one key per concept and fails loudly on a bad key.

# Steps

FLOW: CHECK → LIST → EDIT → REGENERATE → REFRESH → VALIDATE

CHECK — Check the theme files for drift with `node scripts/colours.js sync --check` before you edit a key.
Done when it reports no drift, or `node scripts/colours.js sync` fixed it in a separate change. If you edit drifted files, a reviewer cannot tell your change from the old drift.

LIST — List the keys near the new concept with `node scripts/colours.js list --prefix=<prefix> --json` before you add one.
Done when you know whether a key for the concept exists, and you reuse it if it does. If you skip the search, a near-duplicate key splits one concept in two.

EDIT — Edit keys only through `node scripts/colours.js`, and preview each change with `--dry-run`.
Done when every file in `cypress/colours/` holds the change in sorted position, and every usage reads a key that exists. If you edit a file by hand, one theme misses the key or the sort breaks.

```text
node scripts/colours.js add <key> <default-value> [--<theme>="value"]
node scripts/colours.js rename <old-key> <new-key>
node scripts/colours.js remove <key> [<key> ...]
```

REGENERATE — Regenerate `cypress/support/colours.d.ts` with `npm run colours:gen-types` after any add, rename, remove, or sync.
Done when the `ColourKey` union lists exactly the keys of `default-theme-colours.json`. `checkJs` is off, so nothing fails at build time. If you skip it, the editor offers keys that no longer exist.

REFRESH — Refresh the active map with `COLOUR_THEME=default npm run pretest` before you run specs that read a changed value.
Done when `cypress/colours/colours.json` holds the new values. If you only regenerate types, specs still read the old ones.

VALIDATE — Validate the theme files with `node scripts/colours.js validate`.
Done when it reports no problem with grammar, flatness, sort order, prefix collisions, or values in any theme. The types come from the default theme only, so if you skip this, drift in another theme goes unseen.

# Reasoning Principles

RGB_OR_HEX_LITERAL_REPLACED_BY_COLOURS_KEY — Add the key when none exists; it is the contract between the app theme and the tests.
Wrong: keep `rgb(…)` in a spec. It ignores the theme and breaks without warning when the app changes the colour.
Check: no spec or command holds a literal `rgb(` or hex colour.

COLOURS_READ_BY_LITERAL_BRACKET_KEY_NO_FALLBACK — Write `colours['toaster.success']`; only a literal key is checked against `ColourKey`.
Wrong: write `colours[key] || ''`. A missing key hides until the assertion compares against an empty string.
Check: specs and commands hold no `colours.` dot access, built key, or fallback.

COLOURS_JSON_IS_GENERATED_NEVER_HAND_EDITED — Pretest copies the `COLOUR_THEME` file to `cypress/colours/colours.json`; read it through the global `colours`.
Wrong: edit it by hand. The next run overwrites your change.
Check: no commit changes that file, and no spec imports it.
Why: `cypress/support/strict-map.js` makes a read of an unknown key throw.

ONE_KEY_PER_VISUAL_CONCEPT_DUPLICATES_MERGED — Point every usage at the key that stays, then remove the others.
Wrong: keep two keys for one concept. A theme change fixes half the usages and leaves the rest stale.
Check: no two keys hold the same value for one visual concept.

VALUE_UPDATED_IF_PRODUCT_CHANGED_KEY_SPLIT_IF_MEANING — Update the value when the app changes the colour; split the key when its meaning splits.
Wrong: keep two meanings under one key. One of them gets the wrong value.
Check: every usage of the key means the same thing.

KEY_REMOVED_ONLY_AFTER_SEARCH_FINDS_NO_USAGE — Search specs, commands, and the frontend if you have it.
Wrong: keep dead keys. Nobody can tell which colours the tests really cover.
Check: a search for the key finds nothing outside the theme files.

THEME_SWITCH_SPEC_RUN_WITH_TARGET_COLOUR_THEME — Assert `colours['key']`, so the expected value comes from the active theme.
Wrong: assert a literal for each theme. The spec needs a branch per theme.
Check: no spec has a branch or a value for one theme.

# Output Shape

COLOUR_KEY_COMPONENT_ELEMENT_STATE_MAX_4_SEGMENTS — Write `component.state` or `component.element.state` in `lowerCamelCase`, ending in a state below.
Wrong: name a key after its colour value, such as `darkRed`. The name is false once the theme changes.
Check: every key opens with a UI component, such as `button`, `checkbox`, `text`, or `toaster`, and has at most 4 segments.

```text
compliant, nonCompliant, notAnswered, notApplicable, marked, default, hasComment, error, success
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
VALIDATE_CHECK — Run `node scripts/colours.js validate` and confirm it reports no problem.
TYPES_CHECK — Confirm `colours.d.ts` was regenerated after the last key change.
