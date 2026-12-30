# Agent stress test (Milestone 4)

**Task:** a fresh AI agent (Claude, no earlier context on this project) added weighted A*
(`f = g + 2h`) with property tests, then wired it through the session, Wasm build, UI and golden traces. (The UI was JavaScript then; it has since been rewritten in Blood.)

**Method:** its `blood test|check|build|lint` calls went through a wrapper that logged each exit code.

| Measure | Result |
|---|---|
| Logged Blood runs | 9 |
| Failed runs | 3 |
| Compile, type, ownership or lint errors | 0 |
| Failed test runs before the first green one | 3 (green on the 4th) |
| Wall time | about 2 minutes |

All three failures were in the agent's new negative control. It first asserted that shrinking reaches
the smallest possible counterexample (6 cells). Blood's shrinker is heuristic and stopped at 9, so the
agent relaxed its own new assertion to "at most 9 cells, and smaller than the first failure".
The 2x cost bound and the existing tests were not loosened.

**Quirks it reported:** shrink quality depends heavily on the order a generator draws in, and a failed
`assert` shows the compared values but not the shrunk input.

**For comparison**, building Milestones 2 and 3 hit 5 distinct compile errors and no test failures:
a type annotation inside a tuple binding and a detached `///` comment (syntax), a closure writing
through a captured `mut` buffer (ownership), and two Rust habits that do not exist in Blood,
`unreachable()` and `panic()` (unknown names).

**Limits:** this is one run of one small feature, with existing code to copy from. It does not show
how an agent fares on a task with no template, such as jump-point search.
