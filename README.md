# Pulse

A deterministic, seed-replayable pathfinding and sorting visualizer written in
[Blood](https://github.com/anomalyco/blood). Milestone 1 is the headless sorting core.

```sh
blood pkg fetch   # first time only: the `verify` test dependency
blood test
```

Built with Blood 0.0.26. See [`spec/invariants.md`](spec/invariants.md).

To see a shrunk counterexample, remove the `@skip` line in `tests/prop_sort.blood` and run
`blood test -k demo --show-output`.
