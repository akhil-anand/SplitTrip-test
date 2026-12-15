"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { categories, currencies, money, parseCents, summarize } from "@/lib/split";
import type { Expense, Trip } from "@/lib/split";

const symbols: Record<string, string> = {
  Expenses: "▤", Balances: "⇄", Members: "♧",
  Accommodation: "⌂", "Food & drinks": "◈", Transport: "↗", Activities: "✧", Other: "·",
};

function Avatar({ name, index }: { name: string; index: number }) {
  return <span className={`avatar tone-${index % 4}`} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>;
}

function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}>
    <div className="dialog-title"><h2>{title}</h2><button type="button" className="icon-button" onClick={close} aria-label="Close">×</button></div>
    {children}
  </dialog>;
}

type Save = (data: Record<string, unknown>) => Promise<void>;

function TripForm({ save, busy, error }: { save: Save; busy: boolean; error: string }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void save({
      action: "createTrip", name: data.get("name"), currency: data.get("currency"),
      members: String(data.get("members")).split("\n").map(name => name.trim()).filter(Boolean)
    });
  }
  return <form onSubmit={submit}>
    <label>Trip name<input name="name" required maxLength={80} placeholder="e.g. Lisbon weekend" /></label>
    <label>Currency<select name="currency">{currencies.map(currency => <option key={currency}>{currency}</option>)}</select></label>
    <label>Members<textarea name="members" required rows={4} placeholder={"Alex\nJordan\nSam"} /><small>Enter one name per line, with at least two members.</small></label>
    {error && <p role="alert" className="error">{error}</p>}
    <Button type="submit" className="justify-self-start" disabled={busy}>{busy ? "Creating…" : "Create trip"}</Button>
  </form>;
}

function ExpenseForm({ trip, save, busy, error }: { trip: Trip; save: Save; busy: boolean; error: string }) {
  const [mode, setMode] = useState("equal");
  const [amount, setAmount] = useState("");
  const [shares, setShares] = useState<Record<string, string>>({});
  const today = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  let allocated = 0;
  try { allocated = Object.values(shares).reduce((sum, value) => sum + parseCents(value || "0"), 0); } catch { /* Invalid input is reported on submit. */ }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void save({
      action: "createExpense", tripId: trip.id, description: data.get("description"),
      amount, payerId: Number(data.get("payerId")), category: data.get("category"), date: data.get("date"),
      mode, shares, participants: data.getAll("participant").map(Number)
    });
  }
  return <form onSubmit={submit}>
    <label>Description<input name="description" required maxLength={100} placeholder="e.g. Dinner at the market" /></label>
    <div className="fields">
      <label>Amount ({trip.currency})<input required inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <label>Date<input type="date" name="date" required defaultValue={today} /></label>
      <label>Paid by<select name="payerId">{trip.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
      <label>Category<select name="category">{categories.map(category => <option key={category}>{category}</option>)}</select></label>
    </div>
    <fieldset>
      <legend>Split method</legend>
      <div className="segmented">
        <label><input type="radio" name="mode" checked={mode === "equal"} onChange={() => setMode("equal")} /> Equal</label>
        <label><input type="radio" name="mode" checked={mode === "custom"} onChange={() => setMode("custom")} /> Custom amounts</label>
      </div>
    </fieldset>
    <fieldset>
      <legend>{mode === "equal" ? "Split between" : `Shares in ${trip.currency}`}</legend>
      {trip.members.map((member, index) => <label className="share-row" key={member.id}>
        <span><Avatar name={member.name} index={index} />{member.name}</span>
        {mode === "equal"
          ? <input type="checkbox" name="participant" value={member.id} defaultChecked />
          : <input inputMode="decimal" placeholder="0.00" value={shares[member.id] ?? ""} onChange={event => setShares({ ...shares, [member.id]: event.target.value })} />}
      </label>)}
      {mode === "custom" && <small>Allocated {money(allocated, trip.currency)}. Shares must add up to the total.</small>}
    </fieldset>
    {error && <p role="alert" className="error">{error}</p>}
    <Button type="submit" className="justify-self-start" disabled={busy}>{busy ? "Saving…" : "Save expense"}</Button>
  </form>;
}

type Tab = "Expenses" | "Balances" | "Members";

export default function Dashboard() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selected, setSelected] = useState<number>();
  const [tab, setTab] = useState<Tab>("Expenses");
  const [modal, setModal] = useState<"trip" | "expense" | null>(null);
  const [detail, setDetail] = useState<Expense>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/trips", { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        setTrips(data.trips);
      })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load trips. Refresh to try again."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const trip = trips.find(item => item.id === selected) ?? trips[0];
  const summary = trip && summarize(trip);
  const members = trip?.members ?? [];
  const name = (id: number) => members.find(member => member.id === id)?.name ?? "";
  const format = (cents: number) => money(cents, trip?.currency ?? "USD");
  const visible = trip?.expenses.filter(expense =>
    [expense.description, expense.category, name(expense.payerId)].some(value => value.toLowerCase().includes(query.trim().toLowerCase())));
  const close = () => { setModal(null); setDetail(undefined); setError(""); };
  const open = (kind: "trip" | "expense") => { setError(""); setModal(kind); };

  async function save(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/trips", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setTrips(data.trips);
      if (data.tripId) { setSelected(data.tripId); setTab("Expenses"); setQuery(""); }
      close();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not save your changes.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark" aria-hidden="true" />SplitTrip</div>
      <div className="side-group">
        <p className="side-label">YOUR TRIPS</p>
        <div className="trip-list">
          {trips.map(item => <button key={item.id} className={`trip-link ${trip?.id === item.id ? "selected" : ""}`}
            aria-current={trip?.id === item.id ? "true" : undefined}
            onClick={() => { setSelected(item.id); setTab("Expenses"); setQuery(""); }}>
            <span className="trip-dot" />{item.name}
          </button>)}
        </div>
        <button className="new-trip" onClick={() => open("trip")}><span>＋</span> New trip</button>
      </div>
    </aside>
    <main>
      {loading ? <p role="status">Loading trips…</p> : trip && summary ? <>
        <header className="page-header">
          <div><p className="eyebrow">TRIP OVERVIEW</p><h1>{trip.name}</h1>
            <div className="trip-meta"><span className="avatar-stack">{members.slice(0, 4).map((member, i) => <Avatar key={member.id} name={member.name} index={i} />)}</span>
              <span>{members.length} travelers</span><span aria-hidden="true">·</span><span>{trip.currency}</span></div>
          </div>
          <Button onClick={() => open("expense")}><Plus aria-hidden="true" /> Add expense</Button>
        </header>
        <section className="metrics" aria-label="Trip totals">
          <div className="metric highlighted"><span>Total spending</span><strong>{format(summary.total)}</strong><small>Across all expenses</small></div>
          <div className="metric"><span>Expenses logged</span><strong>{trip.expenses.length}</strong><small>Items in this trip</small></div>
          <div className="metric"><span>To settle</span><strong>{format(summary.transfers.reduce((sum, item) => sum + item.cents, 0))}</strong><small>{summary.transfers.length} suggested {summary.transfers.length === 1 ? "payment" : "payments"}</small></div>
        </section>
        <nav className="tabs" aria-label="Trip sections">
          {(["Expenses", "Balances", "Members"] as const).map(item => <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)}>
            <span aria-hidden="true">{symbols[item]}</span> {item}
          </button>)}
        </nav>
        {tab === "Expenses" && <div className="content-grid">
          <section className="panel">
            <div className="panel-heading"><h2>Expenses</h2><input type="search" aria-label="Search expenses" placeholder="Search expenses" value={query} onChange={e => setQuery(e.target.value)} /></div>
            {visible?.length ? <div className="expense-list">{visible.map(expense => <button key={expense.id} className="expense-row"
              onClick={() => { setError(""); setDetail(expense); }}>
              <span className={`category-icon tone-${categories.indexOf(expense.category) % 4}`} aria-hidden="true">{symbols[expense.category]}</span>
              <span className="expense-copy"><strong>{expense.description}</strong><small>{name(expense.payerId)} paid · {expense.category}</small></span>
              <span className="expense-amount"><strong>{format(expense.cents)}</strong><small>{new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(expense.date))}</small></span>
            </button>)}</div> : <p className="placeholder">{query.trim() ? "No expenses match your search." : "Add an expense to start tracking this trip."}</p>}
          </section>
          <Settlements summary={summary} format={format} />
        </div>}
        {tab === "Balances" && <div className="content-grid">
          <section className="panel"><div className="panel-heading"><h2>Member balances</h2></div>
            <div className="table-wrap"><table><thead><tr><th>Member</th><th>Paid</th><th>Share</th><th>Balance</th></tr></thead>
              <tbody>{summary.balances.map(member => <tr key={member.id}><th scope="row">{member.name}</th><td>{format(member.paid)}</td>
                <td>{format(member.share)}</td><td className={member.net > 0 ? "credit" : member.net < 0 ? "debt" : ""}>
                  {member.net > 0 ? "+" : ""}{format(member.net)}</td></tr>)}</tbody></table></div>
          </section>
          <Settlements summary={summary} format={format} />
        </div>}
        {tab === "Members" && <section className="panel"><div className="panel-heading"><h2>Trip members</h2></div>
          {members.map((member, index) => <div className="member-row" key={member.id}><Avatar name={member.name} index={index} />{member.name}</div>)}
        </section>}
      </> : <section className="welcome">
        <div className="brand-mark" aria-hidden="true" /><h1>Start a trip</h1>
        <p>Log shared expenses, split costs your way, and see who owes whom.</p>
        <div className="flex flex-wrap gap-2.5"><Button onClick={() => open("trip")}><Plus aria-hidden="true" /> Create a trip</Button>
          <Button variant="outline" disabled={busy} onClick={() => void save({ action: "demo" })}>{busy ? "Creating…" : "Try a sample trip"}</Button></div>
        {!modal && error && <p role="alert" className="error">{error}</p>}
      </section>}
    </main>
    {modal === "trip" && <Modal title="New trip" close={close}><TripForm save={save} busy={busy} error={error} /></Modal>}
    {modal === "expense" && trip && <Modal title="Add expense" close={close}><ExpenseForm trip={trip} save={save} busy={busy} error={error} /></Modal>}
    {detail && trip && <Modal title={detail.description} close={close}>
      <p className="details">{name(detail.payerId)} paid <strong>{format(detail.cents)}</strong> · {detail.date} · {detail.category}</p>
      <h3>Expense shares</h3>
      {detail.shares.filter(share => share.cents > 0).map(share => <div className="detail-row" key={share.memberId}><span>{name(share.memberId)}</span><strong>{format(share.cents)}</strong></div>)}
      {error && <p role="alert" className="error">{error}</p>}
      <Button variant="destructive" className="mt-4" disabled={busy} onClick={() => {
        if (window.confirm(`Delete "${detail.description}"?`)) void save({ action: "deleteExpense", tripId: trip.id, expenseId: detail.id });
      }}>{busy ? "Deleting…" : "Delete expense"}</Button>
    </Modal>}
  </div>;
}

function Settlements({ summary, format }: { summary: ReturnType<typeof summarize>; format: (cents: number) => string }) {
  return <section className="panel settlements">
    <div className="panel-heading"><h2>Who owes whom</h2><span className="settlement-icon" aria-hidden="true">⇄</span></div>
    {summary.transfers.length ? <ul>{summary.transfers.map(transfer => <li key={`${transfer.from.id}-${transfer.to.id}`}>
      <Avatar name={transfer.from.name} index={summary.balances.findIndex(member => member.id === transfer.from.id)} />
      <div><strong>{transfer.from.name}</strong><small>pays {transfer.to.name}</small></div><strong>{format(transfer.cents)}</strong>
    </li>)}</ul> : <p className="placeholder">No payments needed.</p>}
  </section>;
}
