# ADR-0009: Member tier event payload v1

- Status: Proposed for Identity/Loyalty/Pricing owner review
- Date: 2026-12-08

## Context

Pricing needs the member's current tier without reading Identity or Loyalty tables. The current code has a UserRegistered producer, but MemberTierChanged was only an untyped event alias. Older PDF material uses the opposite numeric tier mapping from the latest owner-provided rules.

## Proposed contract

- UserRegistered v1 carries `userId`, `email`, and `initialTier: 3` for a new zero-spend Bronze member.
- MemberTierChanged v1 carries `userId`, `oldTier`, `newTier`, and `cumulativeSpend`; tier values use `3=Bronze`, `2=Silver`, `1=Gold`, `0=Platinum`.
- `DomainEvent.version` is the event schema version. Pricing stores the latest projection in its own schema and ignores out-of-order timestamps.

## Compatibility and review

Identity currently emits UserRegistered with initialTier 3, matching the new mapping. Loyalty has no producer in this repository yet. The MemberTierChanged v1 shape must be reviewed and adopted by D before merging; the handler no longer guesses alternative payload field names. This is a proposed public contract, not evidence that Loyalty tier calculation has been implemented.
