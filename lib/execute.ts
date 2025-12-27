import * as functions from "./function";

export async function executeFunctionCall(json: any) {
  const fn = (functions as any)[json.name];
  if (!fn) throw new Error("Unknown function");
  return fn(json.arguments);
}
