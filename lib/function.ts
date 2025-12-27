export type Expense = {
  id: string;
  amount: number;
  category: string;
  payment: string;
  note: string;
  timestamp: number;
};

export type AnalysisResult = {
  type: string;
  total: number;
  count: number;
  average: number;
  breakdown?: Record<string, { total: number; count: number }>;
  period: string;
  filters: Record<string, string>;
};

const DB_KEY = "expenses_db";

function getDB(): Expense[] {
  return JSON.parse(localStorage.getItem(DB_KEY) || "[]");
}

function saveDB(data: Expense[]) {
  localStorage.setItem(DB_KEY, JSON.stringify(data));
}

export function add_expense(args: Omit<Expense, "id" | "timestamp">) {
  const db = getDB();
  const expense: Expense = {
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    ...args,
  };
  db.push(expense);
  saveDB(db);
  return expense;
}

export function get_summary({ range }: { range: string }) {
  const db = getDB();
  const now = Date.now();

  const filtered = db.filter((e) => {
    if (range === "today") return now - e.timestamp < 86400000;
    if (range === "week") return now - e.timestamp < 604800000;
    return true;
  });

  const total = filtered.reduce((s, e) => s + e.amount, 0);
  return { total, count: filtered.length };
}

// New analysis function
export function analyze_spending(args: {
  groupBy?: "category" | "payment";
  filterCategory?: string;
  filterPayment?: string;
  days?: number;
}): AnalysisResult {
  const db = getDB();
  const now = Date.now();
  const days = args.days || 30;
  const msInDay = 86400000;

  // Filter by time period
  let filtered = db.filter((e) => now - e.timestamp < days * msInDay);

  // Apply filters
  if (args.filterCategory) {
    filtered = filtered.filter(
      (e) => e.category.toLowerCase() === args.filterCategory!.toLowerCase()
    );
  }
  if (args.filterPayment) {
    filtered = filtered.filter(
      (e) => e.payment.toLowerCase() === args.filterPayment!.toLowerCase()
    );
  }

  const total = filtered.reduce((s, e) => s + e.amount, 0);
  const count = filtered.length;
  const average = count > 0 ? Math.round(total / count) : 0;

  // Group by if specified
  let breakdown: Record<string, { total: number; count: number }> | undefined;
  if (args.groupBy) {
    breakdown = {};
    for (const expense of filtered) {
      const key =
        args.groupBy === "category" ? expense.category : expense.payment;
      if (!breakdown[key]) {
        breakdown[key] = { total: 0, count: 0 };
      }
      breakdown[key].total += expense.amount;
      breakdown[key].count += 1;
    }
  }

  return {
    type: "analysis",
    total,
    count,
    average,
    breakdown,
    period: `${days} days`,
    filters: {
      ...(args.filterCategory && { category: args.filterCategory }),
      ...(args.filterPayment && { payment: args.filterPayment }),
      ...(args.groupBy && { groupBy: args.groupBy }),
    },
  };
}
