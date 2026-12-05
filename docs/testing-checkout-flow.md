# How to test the checkout flow

This guide tests the whole flow in Test Mode, on your own machine. No money moves.

```
shop pricing page → checkout popup → Test Gateway → PayBridge /return → shop /result
```

The "client page" is the sample shop in [`apps/sample-shop`](../apps/sample-shop/README.md).

## 1. Before you start

You need Node.js 26, pnpm 11 and Docker. Run these from the repository root.

First time only:

```bash
nvm use
pnpm install
pnpm docker:up
pnpm db:deploy
pnpm db:seed
```

Every time:

```bash
pnpm docker:up
pnpm dev
```

`pnpm db:seed` creates the Test keys, the Pricing Table and the shop's Webhook Endpoint. Running it again resets the seeded rows, so any changes you made to them are lost.

| Service     | Address                 |
| ----------- | ----------------------- |
| Sample shop | <http://localhost:5175> |
| Checkout    | <http://localhost:3200> |
| API         | <http://localhost:9999> |
| Console     | <http://localhost:8888> |

To check that the API is up, open <http://localhost:9999/api/health>. It should show `"status":"ok"`. For the checkout app, open <http://localhost:3200/healthz>.

The checkout app is a Next.js app. Under `pnpm dev` it runs `next dev`, and the scripts browsers load (the snippet's `paybridge.js` and the scripts of the checkout and return pages) and the Test Gateway page's stylesheet are rebuilt when you change them; reload the page to see the change. To try the production build instead, stop `pnpm dev` and run the following, then start the API and the sample shop on their own:

```bash
pnpm --filter @paybridge/checkout build
pnpm --filter @paybridge/checkout start
```

## 2. Test a successful payment

1. Open <http://localhost:5175>. You see the pricing cards, signed in as `demo-user-1`.
2. Click **Mua ngay** on **Basic**. The checkout opens in a popup.
3. Click **Test Gateway**. You are sent to the simulator page. It is light or dark as your device is set, and works with scripting turned off.
4. Click **Paid**.
5. Wait to be sent through PayBridge's `/return` page to the shop's `/result` page.

Expected on `/result`:

| Item              | Expected                                             |
| ----------------- | ---------------------------------------------------- |
| Status            | `SUCCEEDED`                                          |
| Amount            | The Amount of the plan you bought                    |
| Webhooks received | Includes `payment.succeeded`, marked `verified`      |
| Access            | `Plan unlocked for demo-user-1`                      |

Webhooks can arrive a few seconds after the page opens. The page checks again every 2 seconds.

## 3. Test a declined payment

Repeat the steps above, but click **Declined**.

| Item              | Expected                                        |
| ----------------- | ----------------------------------------------- |
| Status            | `PENDING` (the Customer may try again)          |
| Webhooks received | Includes `payment.created`, no `payment.succeeded` |
| Access            | `Nothing unlocked` (see the note below)         |

There is no `payment.failed` Webhook. The page stops checking after 5 minutes; reload it to check again.

**Note:** the shop remembers unlocks until it restarts. If you already paid for the same plan, restart the shop or choose another plan.

## 4. Other outcomes on the simulator

| Button                  | What it tests                                                       |
| ----------------------- | ------------------------------------------------------------------- |
| Left pending            | The gateway has no answer yet                                       |
| Paid a different Amount | Type another amount first. Opens an amount-mismatch Review          |
| Paid late               | Offered only when the attempt is already closed. A late success     |

## 5. Check from the server side

- **Console** (<http://localhost:8888>, Test Mode): look at the Payment, its Webhook deliveries and any Review.
- **AI agent** with the PayBridge tools: ask it to "list the latest test payments and their webhook deliveries".

## 6. Run the automated test

This runs the paid and declined flows with Playwright, on its own database. Stop `pnpm dev` first, because port 5175 must be free. Docker must be running.

```bash
pnpm --filter @paybridge/checkout build
pnpm --filter @paybridge/sample-shop test:e2e
```

To use your installed Chrome, set `PLAYWRIGHT_CHANNEL=chrome`.

## 7. Troubleshooting

| Problem                                  | What to do                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| The popup is an empty or broken frame    | Run `pnpm db:seed` again and reload                                        |
| The pricing cards do not appear          | Check that the checkout (`:3200`) and API (`:9999`) are running            |
| A plan cannot be bought                  | It may be archived (for example **Legacy Starter**) or have no usable gateway |
| A new plan is not on the page            | Add it to the Pricing Table. A table holds one to three plans              |
| No Webhooks on `/result`                 | Check that Redis is running and look at the delivery in the Console        |
| Unlocks and Webhooks disappeared         | The sample shop keeps them in memory, so a restart clears them             |
