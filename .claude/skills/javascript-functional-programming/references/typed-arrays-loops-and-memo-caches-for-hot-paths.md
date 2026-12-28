# Typed arrays, loops, and memo caches for hot paths

LOCAL_VALUE_MUTATED_FREELY_BEFORE_RETURN — Purity is about what callers can see, so a private array needs no copies.
Wrong: copy a private array or object on every step. You add work and memory, and protect no one.
Check: no value changes after it is returned or shared.

HOT_NUMBER_FIELDS_ONE_TYPEDARRAY_EACH_AFTER_ONE_SHAPE — Use `Float64Array` only after `HOT_OBJECT_ALL_PROPERTIES_SAME_ORDER_NULL_IF_MISSING` is not fast enough.
Wrong: start with columns. You pay for index bookkeeping before you know that you need the speed.
Check: the profile shows that one shape was too slow.
Why: for 100,000 vehicles, one step took 0.12 ms with typed arrays and 0.20 ms with plain objects of one shape.

HOT_PATH_ONE_FOR_OF_NOT_MAP_FILTER_REDUCE_CHAIN — Each step in a chain builds a full new array.
Wrong: chain two steps over one million items. They build two arrays of one million items that are thrown away at once.
Check: every hot path runs in one pass.

HOT_OBJECT_ALL_PROPERTIES_SAME_ORDER_NULL_IF_MISSING — V8 keeps a record of each property layout, and many layouts run slower.
Wrong: add properties under `if` statements. Each combination creates a new layout.
Check: every hot factory returns one literal with all properties.
Why: one step over 100,000 objects took 3.2 ms with eight layouts, and 0.2 ms with one.

MEMO_CACHE_KEYED_BY_PRIMITIVE_ID_OR_STRING — Two objects with the same fields are never `===` equal.
Wrong: key a cache by a newly built object. It misses on every call and keeps growing.
Check: no cache key is an object.
