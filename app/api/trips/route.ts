import { connection } from "next/server";
import { createDemo, createExpense, createTrip, deleteExpense, readTrips } from "@/lib/db";
import { InputError } from "@/lib/split";

export async function GET() {
  await connection();
  return Response.json({ trips: readTrips() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && new URL(origin).host !== request.headers.get("host")) {
      return Response.json({ error: "This request must come from SplitTrip." }, { status: 403 });
    }
    const input: unknown = await request.json().catch(() => null);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new InputError("Invalid request.");
    const payload = input as Record<string, unknown>;
    let tripId: number | undefined;
    switch (payload.action) {
      case "createTrip": tripId = createTrip(payload); break;
      case "demo": tripId = createDemo(); break;
      case "createExpense": createExpense(payload); break;
      case "deleteExpense": deleteExpense(payload); break;
      default: throw new InputError("Unknown action.");
    }
    return Response.json({ tripId, trips: readTrips() });
  } catch (error) {
    if (error instanceof InputError) return Response.json({ error: error.message }, { status: 400 });
    console.error(error);
    return Response.json({ error: "Could not save your changes. Try again." }, { status: 500 });
  }
}
