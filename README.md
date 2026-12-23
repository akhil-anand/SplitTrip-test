# SplitTrip

Split travel costs and see who owes whom.

[![GitHub stars](https://img.shields.io/github/stars/akhil-anand/SplitTrip-test?style=flat&color=087e75)](https://github.com/akhil-anand/SplitTrip-test/stargazers) [![GitHub forks](https://img.shields.io/github/forks/akhil-anand/SplitTrip-test?style=flat&color=3857a6)](https://github.com/akhil-anand/SplitTrip-test/forks)

**[Open the live demo](https://akhil-anand.github.io/SplitTrip-test/)** · [Akhil’s project collection](https://github.com/akhil-anand/akhil-anand)

[![Lisbon trip expenses and suggested repayments](docs/preview.jpg)](https://akhil-anand.github.io/SplitTrip-test/)

Add a dinner to the Lisbon trip. Select just the people who ate, then compare **Show shares** with the updated settlement list. The hosted sample keeps changes in your browser.

**Built with** TypeScript · Next.js · React · SQLite locally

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
