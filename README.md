# SplitTrip

SplitTrip tracks group travel expenses and calculates who should pay whom.

## Run locally

Use Node.js 24. In PowerShell, run:

```powershell
npm.cmd install
npm.cmd run dev
```

Open http://localhost:3000. Create a trip with at least two members, or try the sample trip.

- **Expenses** records the payer and each person's share. Split equally among selected members or enter custom amounts that add up to the total.
- **Balances** shows how much each member paid, their share of expenses, and their net balance.
- **Who owes whom** lists suggested payments to clear those balances.

Each trip uses one currency. Amounts are stored and calculated in integer cents. Data is stored in `.data/splittrip.sqlite` by default. Set `SPLITTRIP_DATA_DIR` to use a different writable data directory. This local app has no user accounts or access controls for individual trips.
