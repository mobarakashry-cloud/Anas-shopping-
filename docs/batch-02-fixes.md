# Batch 02 blockers: what changed and why

Branch: `batch-02-market-path`. Base commit: `c7902c4`. Nothing here is merged or pushed to `main`.

Every change below answers one of the blockers or notes in the PR #4 review. The rules live in `lib/market.ts` as pure functions, so the tests in `tests/batch02-fixes.test.ts` cover them without a database. The route handlers stay thin and call those functions.

## Blockers

### 1. Any signed-in user could cancel any order
`app/api/orders/[id]/route.ts` checked ownership for `deliver` and `confirm` and nothing for `cancel`.

Now `canCancelOrder` decides: buyer before paying (`placed`, `awaiting_payment`), seller before handover (`paid`, `accepted`), admin on any order that is not finished. Everyone else gets 403. The route also refuses the transition when the state map disagrees (409), so the two rules cannot drift apart.

### 2. Another user's order came back through `idempotency_key`
`app/api/orders/route.ts` looked the key up with no buyer filter, so reusing someone else's key returned their whole order row.

Now the lookup is `idempotency_key=eq.<key>&buyer_id=eq.<user.id>`. A key that is not yours behaves like a key that does not exist.

### 3. The same listing could be sold twice
The route checked `status=active` and never held the item, so two buyers could both pay for one listing.

Now the listing is claimed with a conditional update (`reserveListing`: `PATCH listings?id=eq.X&status=eq.active&deleted_at=is.null` setting `reserved`). The update matches at most one row, so the second buyer gets an empty result and a 409. If creating the order fails afterwards, the reservation is released. Cancelling an order releases the listing back to `active`; confirming delivery marks it `sold`.

### 4. `complete` returned ok without doing anything
If a client called `/api/payments/complete` without going through `/approve`, there was no `payments` row, the `if (pay)` block was skipped, and the endpoint still answered `{ok:true}`. The amount was only checked on the approve path.

Now one handler (`lib/payments-handler.ts`) serves all three payment routes, and the three route files are one-line wrappers. `complete` and `cancel` refuse to run without a local payment row (409), `complete` re-reads the payment from Pi, requires `developer_completed` or `transaction_verified`, and compares the amount before writing `paid`. A repeated `complete` is idempotent.

## Notes from the same review

- **Amount comparison**: `sameAmount` compares integer micro-π units instead of floats.
- **Suspended accounts**: `requireDbUser` returns null unless `users.status` is `active`.
- **Hidden listings**: `GET /api/listings/[id]` hides deleted rows and shows non-active rows only to the owner and admins.
- **Publishing**: the status is now `PUBLISH_STATUS` in `lib/market.ts` (`active` on Testnet, one-word change to `review` when moderation starts).
- **Duplicate reviews**: a second review on the same order returns 409 instead of a 500.
- **Tests**: the new tests cover the authorization matrix, the state map, amount comparison, and assert that the routes still use the shared rules.

## Still open (not in this change set)

- `schema_migrations.checksum` still holds a fixed label, not a hash of the file. Either compute it in a small apply script or drop the column and say so.
- No rate limiting on `feedback` or listing creation.
- `listing_media` stores a bare `url` with no mime type or byte size.
- The seller can move a paid order straight to `delivered`; when shipping lands this becomes `shipped` then `delivered`.

## How to verify

`npm test -- --run` and `npm run build` on CI. No database is needed for the tests: they exercise the pure rules and read the route files.

## To apply

From the branch `batch-02-market-path`:

```
git apply batch02-fixes.patch
```

or copy the files from `files/` over the tree. Then let CI run. Merge stays with the owner.
