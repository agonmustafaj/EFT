# Elite Feet Training

Registration site for Elite Feet Training. Parents see live session availability, register a player, and pay before a spot is confirmed. The coach desk manages sessions, payments, cancellations, and the waitlist.

## Run

```bash
npm install
EFT_ADMIN_PASSWORD='choose-a-password' npm start
```

Open http://127.0.0.1:3210

The database is created at `data/eft.sqlite` on first start and seeded with the two sample group sessions:

- 17:00–18:00 U8–U9, The Ground, capacity 10, 8 registered, 2 spots left
- 20:00–21:00 U10–U12, The Ground, capacity 10, full, waitlist

Sample session prices are $45.00 so checkout can be tested. Change prices, times, locations, and capacity in the coach desk.

## Payments

A spot is confirmed only after payment is verified.

- Cards and Apple Pay use Stripe Checkout. Set `STRIPE_SECRET_KEY`. Set `STRIPE_WEBHOOK_SECRET` and point Stripe at `/api/stripe/webhook` for confirmation if the parent closes the success page. Set `PUBLIC_URL` to the public origin.
- If `STRIPE_SECRET_KEY` is missing, card checkout refuses and does not confirm a spot.
- Venmo creates a pending registration. The spot stays unconfirmed until the coach marks the payment paid. Set `VENMO_HANDLE` to show the handle on the payment page.
- There is no demo button that marks a spot paid.

## Coach desk

`/admin/` stays closed until `EFT_ADMIN_PASSWORD` is set. The desk shows registered players, payment status, remaining spots, waitlists, and contact messages. The coach can add or remove players, cancel registrations, offer an open spot to the next waitlist family, and create or edit sessions.

## Tests

```bash
npm test
```
