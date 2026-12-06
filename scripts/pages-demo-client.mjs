import { equalShares, money, parseCents, summarize } from "./split.mjs";
import { sampleTrip } from "./demo.mjs";

const trip = structuredClone(sampleTrip);
const storageKey = `splittrip-pages-expenses-v1:${new URL("./", import.meta.url).pathname}`;
let saved = [];
try {
  const entries = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(entries)) saved = entries;
} catch { /* Storage may be unavailable. */ }

const dialog = document.querySelector("dialog");
const form = dialog.querySelector("form");
const error = form.querySelector("[role=alert]");
const mode = form.elements.mode;
const payer = form.elements.payer;
const sharesField = form.querySelector("#custom-shares");
const format = cents => money(cents, trip.currency);
const members = new Map(trip.members.map(member => [member.id, member.name]));

for (const member of trip.members) {
  payer.add(new Option(member.name, member.id));
  const label = document.createElement("label");
  label.textContent = member.name;
  const input = document.createElement("input");
  input.name = `share-${member.id}`;
  input.inputMode = "decimal";
  input.placeholder = "0.00";
  label.append(input);
  sharesField.append(label);
}

function syncMode() {
  sharesField.hidden = mode.value !== "custom";
  sharesField.disabled = sharesField.hidden;
}

function render() {
  trip.expenses = [...sampleTrip.expenses, ...saved];
  const { total, balances, transfers } = summarize(trip);
  document.querySelector("#total").textContent = format(total);
  document.querySelector("#expense-count").textContent = trip.expenses.length;
  const expenses = document.querySelector("#expense-rows");
  expenses.replaceChildren();
  for (const expense of trip.expenses.toReversed()) {
    const row = expenses.insertRow();
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = expense.description;
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Show shares";
    const list = document.createElement("ul");
    for (const share of expense.shares) {
      const item = document.createElement("li");
      item.textContent = `${members.get(share.memberId)} · ${format(share.cents)}`;
      list.append(item);
    }
    details.append(summary, list);
    heading.append(details);
    row.append(heading);
    row.insertCell().textContent = members.get(expense.payerId);
    row.insertCell().textContent = format(expense.cents);
  }

  const balanceRows = document.querySelector("#balance-rows");
  balanceRows.replaceChildren();
  for (const balance of balances) {
    const row = balanceRows.insertRow();
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = balance.name;
    row.append(heading);
    for (const cents of [balance.paid, balance.share, balance.net]) row.insertCell().textContent = format(cents);
  }

  const payments = document.querySelector("#payments");
  payments.replaceChildren();
  for (const transfer of transfers) {
    const item = document.createElement("li");
    const avatar = document.createElement("span");
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = transfer.from.name[0];
    const people = document.createElement("div");
    const from = document.createElement("strong");
    from.textContent = transfer.from.name;
    const to = document.createElement("small");
    to.textContent = `pays ${transfer.to.name}`;
    people.append(from, to);
    const amount = document.createElement("strong");
    amount.textContent = format(transfer.cents);
    item.append(avatar, people, amount);
    payments.append(item);
  }
  document.querySelector("#no-payments").hidden = transfers.length > 0;
}

document.querySelector("#add-expense").addEventListener("click", () => {
  form.reset();
  error.textContent = "";
  syncMode();
  dialog.showModal();
});
document.querySelector("#close-expense").addEventListener("click", () => dialog.close());
mode.addEventListener("change", syncMode);
form.addEventListener("submit", event => {
  event.preventDefault();
  try {
    const description = form.elements.description.value.trim();
    if (!description) throw new Error("Enter an expense description.");
    const cents = parseCents(form.elements.amount.value);
    if (!cents) throw new Error("Enter an amount greater than zero.");
    const ids = trip.members.map(member => member.id);
    const shares = mode.value === "equal" ? equalShares(cents, ids) : ids.map(memberId => ({
      memberId, cents: parseCents(form.elements[`share-${memberId}`].value.trim() || "0"),
    }));
    if (shares.reduce((sum, share) => sum + share.cents, 0) !== cents) {
      throw new Error("Custom shares must add up to the expense amount.");
    }
    const expense = { description, cents, payerId: Number(payer.value), shares };
    const updated = [...saved, expense];
    localStorage.setItem(storageKey, JSON.stringify(updated));
    saved = updated;
    render();
    dialog.close();
  } catch (problem) {
    error.textContent = problem instanceof Error ? problem.message : "Could not save this expense.";
  }
});

document.querySelector("#add-expense").disabled = false;
if (saved.length) render();
