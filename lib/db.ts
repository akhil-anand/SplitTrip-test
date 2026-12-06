import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sampleTrip } from "./demo";
import { categories, currencies, equalShares, InputError, parseCents } from "./split";
import type { Expense, Member, Share, Trip } from "./split";

let database: DatabaseSync | undefined;

function db() {
  if (database) return database;
  const directory = process.env.SPLITTRIP_DATA_DIR || join(process.cwd(), ".data");
  mkdirSync(directory, { recursive: true });
  const connection = new DatabaseSync(join(directory, "splittrip.sqlite"));
  connection.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS trips (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, currency TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY, tripId INTEGER NOT NULL REFERENCES trips(id),
      name TEXT NOT NULL, UNIQUE (tripId, id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY, tripId INTEGER NOT NULL REFERENCES trips(id),
      payerId INTEGER NOT NULL, cents INTEGER NOT NULL CHECK (cents > 0),
      description TEXT NOT NULL, category TEXT NOT NULL, date TEXT NOT NULL,
      UNIQUE (tripId, id), FOREIGN KEY (tripId, payerId) REFERENCES members(tripId, id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS shares (
      tripId INTEGER NOT NULL, expenseId INTEGER NOT NULL, memberId INTEGER NOT NULL,
      cents INTEGER NOT NULL CHECK (cents >= 0), PRIMARY KEY (expenseId, memberId),
      FOREIGN KEY (tripId, expenseId) REFERENCES expenses(tripId, id) ON DELETE CASCADE,
      FOREIGN KEY (tripId, memberId) REFERENCES members(tripId, id)
    ) STRICT;
  `);
  database = connection;
  return connection;
}

function transaction<T>(work: (connection: DatabaseSync) => T, write = true) {
  const connection = db();
  connection.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
  try {
    const result = work(connection);
    connection.exec("COMMIT");
    return result;
  } catch (error) {
    connection.exec("ROLLBACK");
    throw error;
  }
}

function requiredText(value: unknown, label: string, max: number) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new InputError(`${label} must be between 1 and ${max} characters.`);
  }
  return value.trim();
}

function validId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function readTrips(): Trip[] {
  return transaction(connection => {
    const trips = connection.prepare("SELECT id, name, currency FROM trips ORDER BY id DESC").all() as Omit<Trip, "members" | "expenses">[];
    const members = connection.prepare("SELECT id, tripId, name FROM members ORDER BY id").all() as (Member & { tripId: number })[];
    const expenses = connection.prepare("SELECT * FROM expenses ORDER BY date DESC, id DESC").all() as (Omit<Expense, "shares"> & { tripId: number })[];
    const shares = connection.prepare("SELECT expenseId, memberId, cents FROM shares ORDER BY memberId").all() as (Share & { expenseId: number })[];
    const sharesByExpense = new Map<number, Share[]>();
    for (const { expenseId, ...share } of shares) {
      const existing = sharesByExpense.get(expenseId) ?? [];
      existing.push(share);
      sharesByExpense.set(expenseId, existing);
    }
    return trips.map(trip => ({
      ...trip,
      members: members.filter(member => member.tripId === trip.id).map(({ id, name }) => ({ id, name })),
      expenses: expenses.filter(expense => expense.tripId === trip.id).map(expense => ({
        ...expense, shares: sharesByExpense.get(expense.id) ?? [],
      })),
    }));
  }, false);
}

function insertTrip(connection: DatabaseSync, name: string, currency: string, names: string[]) {
  const id = Number(connection.prepare("INSERT INTO trips(name, currency) VALUES (?, ?)").run(name, currency).lastInsertRowid);
  const insertMember = connection.prepare("INSERT INTO members(tripId, name) VALUES (?, ?)");
  const members = names.map(member => Number(insertMember.run(id, member).lastInsertRowid));
  return { id, members };
}

function insertExpense(connection: DatabaseSync, tripId: number, expense: Omit<Expense, "id">) {
  const id = connection.prepare(
    "INSERT INTO expenses(tripId, payerId, cents, description, category, date) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(tripId, expense.payerId, expense.cents, expense.description, expense.category, expense.date).lastInsertRowid;
  const insertShare = connection.prepare("INSERT INTO shares(tripId, expenseId, memberId, cents) VALUES (?, ?, ?, ?)");
  for (const share of expense.shares) insertShare.run(tripId, id, share.memberId, share.cents);
}

export function createTrip(input: Record<string, unknown>) {
  const name = requiredText(input.name, "Trip name", 80);
  const currency = requiredText(input.currency, "Currency", 3);
  if (!(currencies as readonly string[]).includes(currency)) throw new InputError("Select a supported currency.");
  if (!Array.isArray(input.members) || input.members.length < 2 || input.members.length > 30) {
    throw new InputError("Add between 2 and 30 members.");
  }
  const names = input.members.map(value => requiredText(value, "Member name", 40));
  if (new Set(names.map(value => value.toLowerCase())).size !== names.length) {
    throw new InputError("Use a unique name for each member.");
  }
  return transaction(connection => insertTrip(connection, name, currency, names).id);
}

export function createDemo() {
  return transaction(connection => {
    const { name, currency, members: sampleMembers, expenses } = sampleTrip;
    const { id, members } = insertTrip(connection, name, currency, sampleMembers.map(member => member.name));
    const memberIds = new Map(sampleMembers.map((member, index) => [member.id, members[index]]));
    for (const expense of expenses) {
      insertExpense(connection, id, {
        ...expense,
        payerId: memberIds.get(expense.payerId)!,
        shares: expense.shares.map(share => ({ ...share, memberId: memberIds.get(share.memberId)! })),
      });
    }
    return id;
  });
}

export function createExpense(input: Record<string, unknown>) {
  const { tripId, payerId } = input;
  if (!validId(tripId) || !validId(payerId)) throw new InputError("Select a trip and payer.");
  const description = requiredText(input.description, "Description", 100);
  const category = requiredText(input.category, "Category", 30);
  if (!categories.includes(category)) throw new InputError("Select a valid category.");
  const date = requiredText(input.date, "Date", 10);
  const parsed = new Date(date + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new InputError("Enter a valid expense date.");
  }
  const cents = parseCents(input.amount);
  if (cents <= 0) throw new InputError("Enter an amount greater than zero.");

  transaction(connection => {
    const members = connection.prepare("SELECT id FROM members WHERE tripId = ? ORDER BY id").all(tripId) as { id: number }[];
    const ids = members.map(member => member.id);
    if (!ids.includes(payerId)) throw new InputError("The payer must be a member of this trip.");
    let shares: Share[];
    if (input.mode === "equal") {
      const participants = input.participants;
      if (!Array.isArray(participants) || !participants.length || participants.some(id => !ids.includes(id)) ||
          new Set(participants).size !== participants.length) {
        throw new InputError("Select at least one trip member to split the expense with.");
      }
      shares = equalShares(cents, ids.filter(id => participants.includes(id)));
    } else if (input.mode === "custom" && input.shares && typeof input.shares === "object" && !Array.isArray(input.shares)) {
      const values = input.shares as Record<string, unknown>;
      if (Object.keys(values).some(key => !ids.some(id => String(id) === key))) {
        throw new InputError("Splits can only include members of this trip.");
      }
      shares = ids.map(memberId => ({
        memberId, cents: parseCents(values[memberId] === "" || values[memberId] === undefined ? "0" : values[memberId]),
      }));
      if (shares.reduce((sum, share) => sum + share.cents, 0) !== cents) {
        throw new InputError("The custom shares must add up to the expense amount.");
      }
    } else {
      throw new InputError("Select a valid split method.");
    }
    insertExpense(connection, tripId, { description, category, date, cents, payerId, shares });
  });
}

export function deleteExpense(input: Record<string, unknown>) {
  if (!validId(input.tripId) || !validId(input.expenseId)) throw new InputError("Select a valid expense.");
  const result = db().prepare("DELETE FROM expenses WHERE tripId = ? AND id = ?").run(input.tripId, input.expenseId);
  if (!result.changes) throw new InputError("This expense was already removed.");
}
