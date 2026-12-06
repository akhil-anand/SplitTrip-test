import type { Trip } from "./split";

export const sampleTrip: Trip = {
  id: 1,
  name: "Lisbon weekend",
  currency: "EUR",
  members: [
    { id: 1, name: "Alex" },
    { id: 2, name: "Jordan" },
    { id: 3, name: "Sam" },
    { id: 4, name: "Taylor" },
  ],
  expenses: [
    {
      id: 1, description: "Apartment near Alfama", category: "Accommodation", date: "2026-09-18",
      payerId: 1, cents: 38400,
      shares: [9600, 9600, 9600, 9600].map((cents, i) => ({ memberId: i + 1, cents })),
    },
    {
      id: 2, description: "Dinner at Time Out Market", category: "Food & drinks", date: "2026-09-18",
      payerId: 2, cents: 12450,
      shares: [4200, 3450, 2500, 2300].map((cents, i) => ({ memberId: i + 1, cents })),
    },
    {
      id: 3, description: "Train to Sintra", category: "Transport", date: "2026-09-19",
      payerId: 3, cents: 3680,
      shares: [920, 920, 920, 920].map((cents, i) => ({ memberId: i + 1, cents })),
    },
  ],
};
