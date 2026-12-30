# Pulse invariants

## Verified in Milestone 1 (`tests/prop_sort_tests.blood`)

For Quicksort, Mergesort and Heapsort, on empty, singleton, sorted, reverse-sorted,
duplicate-heavy, seeded random and generated inputs:

1. **Non-decreasing output:** `out[k] <= out[k + 1]` for every adjacent pair.
2. **Permutation:** same length and same frequency of every value as the input.
3. **Determinism:** the same seed gives the same array, and the same array gives the same trace.
4. **Replay:** applying the trace's `Swap` and `Set` events to a copy of the input gives the output.
5. **Well-formed trace:** indices are in bounds, there are no self-swaps, each position is
   `MarkSorted` exactly once and never written afterwards, and one `Done` comes last with totals
   that match the events.
6. **The properties can fail:** an off-by-one swap in heapsort is caught and shrunk to `[0, 1]`.

Also checked: the RNG matches SplitMix64 reference output, `next_range` stays in `[min, max)`.


## Trace semantics

- Indices are zero-based positions in the array being sorted.
- `Compare(i, j)` in Quicksort and Heapsort refers to the values currently at `i` and `j`.
  In Quicksort, `j` is always the pivot.
- `Compare(i, j)` in Mergesort names the positions the two run heads held **when that merge began**.
  Position `i` may have been overwritten since, so a renderer should treat it as a highlight only.
- Mergesort emits every `MarkSorted` after the final merge.
- `Done(comparisons, swaps, writes)`: `writes` counts `Set` events only.

## Index bounds

The helpers that touch the array state their bounds as `requires` contracts. In Blood 0.0.26 these
are checked at run time (`requires_violation`). A `where` refinement can only mention `self`, so it
cannot express "less than this array's length".

## Verified in Milestone 2 (`tests/session_tests.blood`, `tests/ui_tests.blood`)

1. **Batch independence:** any split of `step(n)` calls reaches the same state as one call.
2. **Scrubbing:** `seek(k)`, forwards or backwards, equals one straight run of `k` steps, and a finished
   run satisfies the sort or path end state.
3. **Determinism:** the same seed gives the same trace words, pinned by golden digests for seed 42.
4. **App logic:** links round-trip every setup; playback, stepping and scrubbing stay inside the trace.

The browser app is `src/ui/`, all Blood, compiled to one WebAssembly module with no imports. It holds a
`pulse.session.Session` and calls `step` and `seek` on it directly. The golden digests are checked in
the native build only.

## Verified in Milestone 3 (`tests/pathfind_tests.blood`)

On generated grids (shrunk on failure) and on the three presets:

1. A returned path starts at the start, ends at the goal, moves between neighbours and avoids walls,
   and its reported cost is the sum of the cells it enters.
2. BFS, Dijkstra and A* (Manhattan distance) return paths of equal cost on unit-cost grids.
3. A path is reported missing only when a separate flood fill cannot reach the goal.
4. The same seed and preset give the same grid, and the same grid gives the same trace.
5. The maze and rooms presets always connect start and goal. Random walls may not.

## Weighted A* (`tests/pathfind_tests.blood`)

`wastar` (algorithm id 6) orders the open list by `g + 2h`, with `h` the Manhattan distance, and
never reopens a closed cell. On generated grids with cell costs 1 to 9 and walls, shrunk on failure:

1. The path is valid, and is found exactly when the goal is reachable.
2. Its cost is at least Dijkstra's and at most twice Dijkstra's.
3. The same grid gives the same trace.
4. **The properties can fail:** "weighted A* is always optimal" is violated and shrunk to a grid of
   at most 3x3. A fixed 3x2 grid shows the same gap.

A replay link is `#seed=<u64>&algo=<name>` plus `&preset=<maze|rooms|random>` for pathfinding.
