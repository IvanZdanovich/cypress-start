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
Done when the check reports no drift, or `node scripts/colours.js sync` fixed it in a separate change. If you edit drifted files, your change and the old drift land in one diff, and a reviewer cannot tell them apart.

LIST — List the keys near the new concept with `node scripts/colours.js list --prefix=<prefix> --json` before adding one.
Done when you know whether a key for the concept already exists, and you reuse it if it does. If you skip the search, a near-duplicate key splits one concept in two.

EDIT — Edit keys only through `node scripts/colours.js`, previewing each change with `--dry-run`.
Done when every theme file in `cypress/colours/` holds the change in sorted position, and every usage reads a key that exists. The CLI writes every theme file the same way. If you edit a file by hand, one theme misses the key or the sort breaks.

```text
node scripts/colours.js add <key> <default-value> [--<theme>="value"]
node scripts/colours.js rename <old-key> <new-key>
node scripts/colours.js remove <key> [<key> ...]
```

REGENERATE — Regenerate `cypress/support/colours.d.ts` with `npm run colours:gen-types` after any add, rename, remove, or sync.
Done when the `ColourKey` union lists exactly the keys of `default-theme-colours.json`. If you skip it, the editor offers keys that no longer exist. `checkJs` is off, so nothing fails at build time.

REFRESH — Refresh the active map with `COLOUR_THEME=default npm run pretest` before running specs that read a changed value.
Done when `cypress/colours/colours.json` holds the new values. If you only regenerate types, specs still read the old colours.

VALIDATE — Validate the theme files with `node scripts/colours.js validate`.
Done when it reports no problem. It checks grammar, flatness, sort order, prefix collisions, and values in every theme. The type union is built from the default theme only, so if you skip this, drift in another theme goes unseen.

# Reasoning Principles

REPLACE_LITERAL_COLOURS — Replace every literal `rgb(…)` or hex value in a spec or command with a `colours['key']` lookup, adding the key when none exists.
The key is the contract between the app theme and the tests. If you keep a literal, it skips the theme and breaks without warning when the app changes the colour. The cost is a key lookup on every colour assertion.

READ_WITH_LITERAL_BRACKETS — Read colours with a literal bracket key, such as `colours['toaster.success']`, never with dot access, a built key, or a fallback.
Only a literal key is checked against `ColourKey`. If you write `colours[key] || ''`, a missing key hides until the assertion compares against an empty string. Following this costs nothing.

LEAVE_ACTIVE_MAP_GENERATED — Leave `cypress/colours/colours.json` to the generator, and read it through the global `colours`.
Pretest copies the `COLOUR_THEME` theme file there, and `cypress/support/strict-map.js` makes a read of an unknown key throw. If you edit it by hand, the next run overwrites your change. Following this costs nothing.

KEEP_ONE_KEY_PER_CONCEPT — Keep one key per visual concept, and point every usage at it.
If two keys hold one concept, a theme change fixes half the usages and leaves the rest stale. To merge duplicates, point every usage at the survivor first, then remove the others. The cost is a merge pass when duplicates appear.

UPDATE_OR_SPLIT_KEY — Update the value when the app changes a colour, and split the key when its meaning splits.
If one key keeps two meanings, one of them gets the wrong value. The cost is a rename pass for the usages that move.

REMOVE_DEAD_KEY — Remove a key only after a search shows that no spec, command, or frontend file uses it.
If you keep dead keys, nobody can tell which colours the tests really cover. If you remove a used key, the type check fails. The cost is one search per removal.

ASSERT_THEME_FROM_ACTIVE_MAP — Assert `colours['key']` in a theme-switch spec run with the target `COLOUR_THEME`.
The expected value then comes from the active theme, so one spec covers every theme. If you assert a literal for each theme, the spec needs a branch per theme. Following this costs nothing.

# Output Shape

SHAPE_KEY_AS_COMPONENT_STATE — Shape each key as `component.state` or `component.element.state`, in `lowerCamelCase` segments, with at most 4 segments.
Name the first segment after the UI component, such as `button`, `checkbox`, `text`, or `toaster`, and end with the visual state below. If you name a key after its colour value, it loses its meaning when the theme changes. The cost is a longer key.

```text
compliant, nonCompliant, notAnswered, notApplicable, marked, default, hasComment, error, success
```

# Validation

SHAPE_KEY_AS_COMPONENT_STATE_CHECK — Confirm every key matches `component.state` or `component.element.state` with at most 4 segments.
KEEP_ONE_KEY_PER_CONCEPT_CHECK — Confirm no two keys hold the same value for one visual concept.
REPLACE_LITERAL_COLOURS_CHECK — Confirm no spec or command holds a literal `rgb(` or hex colour.
READ_WITH_LITERAL_BRACKETS_CHECK — Confirm no `colours.` dot access, fallback, or built key remains in specs or commands.
REGENERATE_CHECK — Confirm `colours.d.ts` was regenerated after the last key change.
VALIDATE_CHECK — Run `node scripts/colours.js validate` and confirm it reports no problem.
