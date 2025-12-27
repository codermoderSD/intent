// Categories and payment methods for reference
export const CATEGORIES = [
  "Food",
  "Transport",
  "Rent",
  "Shopping",
  "Entertainment",
  "Health",
  "Utilities",
  "Education",
  "Other",
] as const;

export const PAYMENT_METHODS = [
  "cash",
  "upi",
  "card",
  "bank",
  "unknown",
] as const;

// Build prompt for intent parsing
export function buildPrompt(input: string): string {
  return `Parse this expense into JSON with keys: action, amount, category, payment, note.
Categories: Food, Transport, Rent, Shopping, Entertainment, Health, Utilities, Education, Other
Payment: cash, upi, card, bank, unknown

Input: "${input}"
JSON:`;
}
