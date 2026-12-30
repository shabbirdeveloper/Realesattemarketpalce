# Waiting for the client

| # | Question | Blocks | What the system does until then |
|---|---|---|---|
| 1 | What is item "35"? | unknown | nothing |
| 2 | The extra screenshots | layout of booking tabs | nothing |
| 3 | Which "add control" becomes a plus icon? | small UI change | unchanged |
| 4 | When is a property Offered, Reserved, Signed, Paid, Booked? Is the deposit needed for the final booking? | phases 6 to 8 | Offered = open offer, Reserved = accepted, Booked = paid booking |
| 5 | Is there a second deadline for signing the contract? | phase 7 | only the offer has a deadline |
| 6 | Contract template (approved wording) | phase 7 | existing documents are unchanged |
| 7 | Digital signature: which method, is identity checked, legal review? | phase 7 | not built |
| 8 | Buyback: who may ask, consent of the owner, commission, deposit, cancellation, new contract | phase 9 | not built |
| 9 | Who is the user "Python"? Exact login needed | access limit | nothing changed |
| 10 | AI API key (Claude Max is not an API key) | automatic reading of replies | every reply waits for the admin |
| 11 | May a clear "yes" become an offer without a person? | phase 5 | yes (can be switched to manual) |
| 12 | Are the list prices with or without 3.8% VAT? | offer, invoice | price as listed, no VAT line in the offer |
| 13 | Real vendor addresses (today one test address) | going live | all mails go to `VENDOR_EMAIL` |
| 14 | Should agent and client also get an e-mail, and in which words? | phase 6 | agent: bell only |
| 15 | Is a simple electronic signature enough (legal review), and may Rebook sign for the landlord? | use with real clients | the admin signs for the landlord, the note in BOOKING_WORKFLOW applies |
| 16 | WEF week: 16 to 22 January (6 nights, design 40) or 16 to 23 January (7 nights, this site)? Which nights do the list prices cover? | dates and totals | 16 to 23 January, 7 nights |
| 17 | Is the price of a quotation without cleaning, VAT and guest tax? | price terms on the quotation | shown as "not included" |

Answered by design 40: 4 (Reserved = accepted, Booked = both signatures and all invoices paid), 5 (no second deadline), 6 (terms taken word for word), 7 (typed name or photo; legal review open, see 15), 12 (3.8% VAT is added to the rent).
