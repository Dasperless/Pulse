# Claude instructions

## Comments

Do not write comments in code, including doc comments. The only exception is a comment that a license requires, such as a copyright or license header.

## Tests

Do not write tautological tests: tests that pass no matter how the code behaves. Examples include asserting a constant, comparing a value with itself, checking only what the test itself set up, and recomputing the expected value with the same logic as the code under test.

A test must be able to fail when the behavior it covers is broken. Take expected values from a source independent of the code, such as a known result, a reference output, an invariant or a separate oracle.
