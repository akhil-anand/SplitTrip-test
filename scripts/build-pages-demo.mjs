import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { sampleTrip } from "../lib/demo.ts";
import { money, summarize } from "../lib/split.ts";

const output = new URL("../out/pages-demo/", import.meta.url);
const { name, currency, expenses, members } = sampleTrip;
const { total, balances, transfers } = summarize(sampleTrip);
const format = cents => money(cents, currency);
const membersById = new Map(members.map(member => [member.id, member.name]));

function escapeHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, character => entities[character]);
}

const expenseRows = expenses.toReversed().map(expense => `
  <tr>
    <th scope="row">${escapeHtml(expense.description)}
      <details>
        <summary>Show shares</summary>
        <ul>${expense.shares.map(share =>
          `<li>${escapeHtml(membersById.get(share.memberId))} · ${format(share.cents)}</li>`).join("")}</ul>
      </details>
    </th>
    <td>${escapeHtml(membersById.get(expense.payerId))}</td>
    <td>${format(expense.cents)}</td>
  </tr>`).join("");

const balanceRows = balances.map(member => `
  <tr><th scope="row">${escapeHtml(member.name)}</th><td>${format(member.paid)}</td>
    <td>${format(member.share)}</td><td>${format(member.net)}</td></tr>`).join("");

const payments = transfers.map(({ from, to, cents }) => `
  <li><span>${escapeHtml(from.name.slice(0, 1))}</span>
    <div><strong>${escapeHtml(from.name)}</strong><small>pays ${escapeHtml(to.name)}</small></div>
    <strong>${format(cents)}</strong></li>`).join("");

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>SplitTrip | Sample trip</title>
  <link rel="icon" href="./splittrip.svg" type="image/svg+xml">
  <link rel="stylesheet" href="./styles.css">
  <script type="module" src="./demo-client.mjs"></script>
  <style>
    .intro { margin-top: 1rem; color: var(--muted); }
    .demo-grid { margin-bottom: 1rem; }
    .demo-expenses th { white-space: normal; }
    details { margin-top: .3rem; font-weight: 400; }
    summary { cursor: pointer; color: var(--blue); }
    details ul { list-style: none; padding: 0; margin: .4rem 0; }
    .settlements li > span { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; background: var(--sky); }
  </style>
</head>
<body>
  <div class="shell">
    <aside class="sidebar"><div class="brand"><span class="brand-mark" aria-hidden="true"></span>SplitTrip</div></aside>
    <main>
      <header class="page-header">
        <div>
          <p class="eyebrow">SAMPLE TRIP</p>
          <h1>${escapeHtml(name)}</h1>
          <p class="intro">Expenses you add to this demo are saved in this browser.</p>
        </div>
        <button type="button" class="primary" id="add-expense" disabled>＋ Add expense</button>
      </header>
      <section class="metrics" aria-label="Trip totals">
        <div class="metric highlighted"><span>Total spending</span><strong id="total">${format(total)}</strong></div>
        <div class="metric"><span>Expenses logged</span><strong id="expense-count">${expenses.length}</strong></div>
        <div class="metric"><span>Travelers</span><strong>${members.length}</strong></div>
      </section>
      <div class="content-grid demo-grid">
        <section class="panel demo-expenses">
          <div class="panel-heading"><h2>Expenses</h2></div>
          <div class="table-wrap"><table>
            <thead><tr><th scope="col">Expense</th><th scope="col">Paid by</th><th scope="col">Amount</th></tr></thead>
            <tbody id="expense-rows">${expenseRows}</tbody>
          </table></div>
        </section>
        <section class="panel settlements">
          <div class="panel-heading"><h2>Who owes whom</h2></div>
          <ul id="payments">${payments}</ul>
          <p class="placeholder" id="no-payments" ${payments ? "hidden" : ""}>No payments needed.</p>
        </section>
      </div>
      <section class="panel">
        <div class="panel-heading"><h2>Member balances</h2></div>
        <div class="table-wrap"><table>
          <thead><tr><th scope="col">Member</th><th scope="col">Paid</th><th scope="col">Share</th><th scope="col">Balance</th></tr></thead>
          <tbody id="balance-rows">${balanceRows}</tbody>
        </table></div>
      </section>
    </main>
  </div>
  <dialog aria-labelledby="expense-title">
    <div class="dialog-title"><h2 id="expense-title">Add expense</h2><button type="button" class="icon-button" id="close-expense" aria-label="Close">×</button></div>
    <form>
      <label>Description<input name="description" required maxlength="100"></label>
      <label>Amount (${currency})<input name="amount" inputmode="decimal" placeholder="0.00" required></label>
      <label>Paid by<select name="payer"></select></label>
      <label>Split method<select name="mode"><option value="equal">Equal among all travelers</option><option value="custom">Custom amounts</option></select></label>
      <fieldset id="custom-shares" hidden disabled><legend>Shares in ${currency}</legend></fieldset>
      <p class="error" role="alert"></p>
      <button class="primary">Save expense</button>
    </form>
  </dialog>
</body>
</html>
`;

const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
await mkdir(output, { recursive: true });
await Promise.all([
  writeFile(new URL("index.html", output), html),
  writeFile(new URL("styles.css", output), css.replaceAll('"/splittrip.svg"', '"./splittrip.svg"')),
  copyFile(new URL("../public/splittrip.svg", import.meta.url), new URL("splittrip.svg", output)),
  copyFile(new URL("./pages-demo-client.mjs", import.meta.url), new URL("demo-client.mjs", output)),
  ...["split", "demo"].map(async name => {
    const source = await readFile(new URL(`../lib/${name}.ts`, import.meta.url), "utf8");
    await writeFile(new URL(`${name}.mjs`, output), stripTypeScriptTypes(source));
  }),
]);
console.log("Generated out/pages-demo/index.html");
