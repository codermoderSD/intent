import { loadLLM } from "./llm";
import { buildPrompt, CATEGORIES, PAYMENT_METHODS } from "./prompt";

export interface ParsedIntent {
  name: string;
  arguments: Record<string, unknown>;
}

export interface LogStep {
  step: string;
  data?: Record<string, unknown>;
}

export type LogCallback = (log: LogStep) => void;

// Determines if input is a query ("how much?") vs expense ("spent 500")
function isAnalysisQuery(input: string): boolean {
  const lowerInput = input.toLowerCase();
  const hasAmount = input.match(/(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)(k|m)?/i);

  const expenseIndicators = [
    /^spent\s+/i,
    /^paid\s+/i,
    /^gave\s+/i,
    /^buy\s+/i,
    /^bought\s+/i,
    /^spend\s+[\d]/i,
    /^pay\s+[\d]/i,
    /^using\s+(upi|cash|card)/i,
  ];

  if (
    hasAmount &&
    expenseIndicators.some((pattern) => pattern.test(lowerInput))
  ) {
    return false;
  }

  const strongAnalysisKeywords = [
    "how much",
    "how many",
    "what did i",
    "show me",
    "show my",
    "analyze",
    "analysis",
    "breakdown",
    "summary",
    "report",
    "total spent",
    "total spending",
    "spending on",
    "spending by",
    "spending in",
    "spent on",
    "spent in",
    "spent by",
    "compare",
    "average",
    "statistics",
    "stats",
  ];

  return strongAnalysisKeywords.some((kw) => lowerInput.includes(kw));
}

// Extracts filters from analysis queries (time, category, payment, grouping)
function parseAnalysisQuery(input: string): ParsedIntent {
  const lowerInput = input.toLowerCase();

  // Extract time period
  let days = 30;
  const daysMatch = input.match(/(\d+)\s*days?/i);
  const weekMatch =
    lowerInput.includes("week") || lowerInput.includes("7 days");
  const monthMatch =
    lowerInput.includes("month") || lowerInput.includes("30 days");
  const todayMatch = lowerInput.includes("today");

  if (daysMatch) days = parseInt(daysMatch[1]);
  else if (todayMatch) days = 1;
  else if (weekMatch) days = 7;
  else if (monthMatch) days = 30;

  // Detect grouping
  let groupBy: "category" | "payment" | undefined;
  if (
    lowerInput.includes("by category") ||
    lowerInput.includes("categories") ||
    lowerInput.includes("category wise")
  ) {
    groupBy = "category";
  } else if (
    lowerInput.includes("by payment") ||
    lowerInput.includes("payment wise") ||
    lowerInput.includes("payment method")
  ) {
    groupBy = "payment";
  }

  // Detect category filter
  let filterCategory: string | undefined;
  const categoryKeywords: Record<string, string> = {
    food: "Food",
    eating: "Food",
    restaurant: "Food",
    swiggy: "Food",
    zomato: "Food",
    transport: "Transport",
    uber: "Transport",
    ola: "Transport",
    cab: "Transport",
    shopping: "Shopping",
    clothes: "Shopping",
    clothing: "Shopping",
    amazon: "Shopping",
    entertainment: "Entertainment",
    movie: "Entertainment",
    netflix: "Entertainment",
    health: "Health",
    medical: "Health",
    medicine: "Health",
    doctor: "Health",
    utilities: "Utilities",
    bills: "Utilities",
    electricity: "Utilities",
    education: "Education",
    course: "Education",
    books: "Education",
    rent: "Rent",
  };

  for (const [keyword, cat] of Object.entries(categoryKeywords)) {
    if (lowerInput.includes(keyword)) {
      filterCategory = cat;
      break;
    }
  }

  // Detect payment filter
  let filterPayment: string | undefined;
  if (
    lowerInput.includes("upi") ||
    lowerInput.includes("gpay") ||
    lowerInput.includes("phonepe")
  ) {
    filterPayment = "upi";
  } else if (lowerInput.includes("cash")) {
    filterPayment = "cash";
  } else if (
    lowerInput.includes("card") ||
    lowerInput.includes("credit") ||
    lowerInput.includes("debit")
  ) {
    filterPayment = "card";
  } else if (
    lowerInput.includes("bank transfer") ||
    lowerInput.includes("neft")
  ) {
    filterPayment = "bank";
  }

  return {
    name: "analyze_spending",
    arguments: {
      days,
      ...(groupBy && { groupBy }),
      ...(filterCategory && { filterCategory }),
      ...(filterPayment && { filterPayment }),
    },
  };
}

// Fallback regex parser when LLM fails
function parseWithRegex(input: string): ParsedIntent | null {
  if (isAnalysisQuery(input)) {
    return parseAnalysisQuery(input);
  }

  const lowerInput = input.toLowerCase();

  // Extract amount with multipliers
  const amountMatch = input.match(/(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)(k|m)?/i);
  let amount: number | null = null;

  if (amountMatch) {
    const numStr = amountMatch[1].replace(/,/g, "");
    const multiplier = amountMatch[2]?.toLowerCase();
    amount = parseFloat(numStr);

    if (multiplier === "k") amount *= 1000;
    else if (multiplier === "m") amount *= 1000000;
  }

  if (!amount) return null;

  // Map keywords to categories
  const categoryMap: Record<string, string> = {
    food: "Food",
    eat: "Food",
    lunch: "Food",
    dinner: "Food",
    breakfast: "Food",
    swiggy: "Food",
    zomato: "Food",
    restaurant: "Food",
    coffee: "Food",
    tea: "Food",
    uber: "Transport",
    ola: "Transport",
    cab: "Transport",
    taxi: "Transport",
    bus: "Transport",
    metro: "Transport",
    petrol: "Transport",
    fuel: "Transport",
    rent: "Rent",
    house: "Rent",
    apartment: "Rent",
    shop: "Shopping",
    amazon: "Shopping",
    flipkart: "Shopping",
    clothes: "Shopping",
    movie: "Entertainment",
    netflix: "Entertainment",
    spotify: "Entertainment",
    doctor: "Health",
    medicine: "Health",
    hospital: "Health",
    pharmacy: "Health",
    electricity: "Utilities",
    water: "Utilities",
    gas: "Utilities",
    bill: "Utilities",
    course: "Education",
    book: "Education",
    school: "Education",
    college: "Education",
  };

  let category = "Other";
  for (const [keyword, cat] of Object.entries(categoryMap)) {
    if (lowerInput.includes(keyword)) {
      category = cat;
      break;
    }
  }

  // Detect payment method
  let payment = "unknown";
  if (
    lowerInput.includes("upi") ||
    lowerInput.includes("gpay") ||
    lowerInput.includes("phonepe") ||
    lowerInput.includes("paytm")
  ) {
    payment = "upi";
  } else if (lowerInput.includes("cash")) {
    payment = "cash";
  } else if (
    lowerInput.includes("card") ||
    lowerInput.includes("credit") ||
    lowerInput.includes("debit")
  ) {
    payment = "card";
  } else if (
    lowerInput.includes("bank") ||
    lowerInput.includes("transfer") ||
    lowerInput.includes("neft") ||
    lowerInput.includes("imps")
  ) {
    payment = "bank";
  }

  // Detect action type
  let action = "add_expense";
  if (
    lowerInput.includes("income") ||
    lowerInput.includes("salary") ||
    lowerInput.includes("received") ||
    lowerInput.includes("earned")
  ) {
    action = "add_income";
  } else if (
    lowerInput.includes("summary") ||
    lowerInput.includes("total") ||
    lowerInput.includes("spent")
  ) {
    if (!amount) action = "get_summary";
  }

  return {
    name: action,
    arguments: {
      amount,
      category,
      payment,
      note: input,
    },
  };
}

// Main entry point: LLM parsing with regex fallback
export async function parseIntent(
  input: string,
  onLog?: LogCallback
): Promise<ParsedIntent> {
  try {
    const llm = await loadLLM();
    onLog?.({ step: "model_loaded" });

    const prompt = buildPrompt(input);
    onLog?.({ step: "model_loaded", data: { prompt } });
    onLog?.({ step: "prompt_sent" });

    const result = await llm(prompt, {
      max_new_tokens: 100,
      num_beams: 2,
      early_stopping: true,
    });

    const raw = Array.isArray(result)
      ? result[0]?.generated_text || result[0]?.text || ""
      : result?.generated_text || result?.text || "";

    console.log("LLM raw output:", raw);
    onLog?.({ step: "llm_response", data: { raw } });

    // Extract JSON from LLM output
    const jsonMatch = raw.match(/\{[^}]+\}/);

    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        console.log("LLM parsed JSON:", parsed);

        // Validate and normalize output
        const result = {
          name: parsed.action || "add_expense",
          arguments: {
            amount: parsed.amount,
            category: CATEGORIES.includes(parsed.category)
              ? parsed.category
              : "Other",
            payment: PAYMENT_METHODS.includes(parsed.payment)
              ? parsed.payment
              : "unknown",
            note: parsed.note || input,
          },
        };
        onLog?.({ step: "parsed", data: { parsed: result } });
        return result;
      } catch (e) {
        console.log("JSON parse failed, using regex fallback");
      }
    }

    // Fallback to regex parsing
    console.log("Using regex fallback parser");
    onLog?.({ step: "fallback" });
    const regexResult = parseWithRegex(input);
    if (regexResult) {
      onLog?.({ step: "parsed", data: { parsed: regexResult } });
      return regexResult;
    }

    throw new Error("Could not parse input");
  } catch (error) {
    console.error("parseIntent error:", error);

    // Last resort: regex parsing
    onLog?.({ step: "fallback" });
    const regexResult = parseWithRegex(input);
    if (regexResult) {
      onLog?.({ step: "parsed", data: { parsed: regexResult } });
      return regexResult;
    }

    throw error;
  }
}
