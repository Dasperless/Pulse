# Pulse invariants

## Verified in Milestone 1 (`tests/prop_sort.blood`)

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

Also checked: the RNG matches SplitMix64 reference output, `next_range` stays in `[min, max)`,
and `shuffle` permutes.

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

## Later milestones (not implemented)

Pathfinding (Milestone 3):

- A returned path starts at the start, ends at the goal, moves between neighbours and avoids walls.
- `Dijkstra` and `A*` (admissible heuristic) return paths of equal cost; `BFS` does too on unit costs.
- A path is reported missing only when the goal is unreachable.
- The same seed and preset give the same grid and the same trace.

WASM replay (Milestone 2):

- `init(seed, algo)` followed by any split of `step_batch(n)` calls yields the same events as one native run.
- `export_trace()` equals the native trace for the same seed.
- Scrubbing to step `k` equals replaying the first `k` events.
