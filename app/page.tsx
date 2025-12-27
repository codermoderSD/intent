"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { parseIntent, type LogStep } from "@/lib/agent";
import { executeFunctionCall } from "@/lib/execute";
import { Expense } from "@/lib/function";

type AnalysisData = {
  total: number;
  count: number;
  average: number;
  period: string;
  breakdown?: Record<string, { total: number; count: number }>;
  filters: Record<string, string>;
} | null;

type TimelineStep = {
  id: string;
  runId: string; // To group steps by execution
  label: string;
  content: string;
  type:
    | "input"
    | "loading"
    | "model"
    | "parse"
    | "function"
    | "result"
    | "error"
    | "analysis";
  status: "pending" | "running" | "done" | "error";
};

export default function Home() {
  const [input, setInput] = useState("");
  const [timeline, setTimeline] = useState<TimelineStep[]>([]);
  const [transactions, setTransactions] = useState<Expense[]>([]);
  const [analysisData, setAnalysisData] = useState<AnalysisData>(null);
  const [isRunning, setIsRunning] = useState(false);
  const stepCounter = useRef(0);
  const runIdCounter = useRef(0);
  const rightPanelRef = useRef<HTMLDivElement>(null);

  // Generate unique step ID
  const generateStepId = useCallback(() => {
    stepCounter.current += 1;
    return `step-${Date.now()}-${stepCounter.current}`;
  }, []);

  // Load transactions from localStorage
  const loadTransactions = useCallback(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("expenses_db");
      setTransactions(stored ? JSON.parse(stored) : []);
    }
  }, []);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  // Auto-scroll to latest execution
  useEffect(() => {
    if (rightPanelRef.current) {
      rightPanelRef.current.scrollTo({
        top: rightPanelRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [timeline]);

  const addStep = useCallback(
    (step: Omit<TimelineStep, "id" | "runId">, runId: string) => {
      setTimeline((t) => [...t, { ...step, id: generateStepId(), runId }]);
    },
    [generateStepId]
  );

  const updateLastStep = useCallback((updates: Partial<TimelineStep>) => {
    setTimeline((t) => {
      if (t.length === 0) return t;
      const newTimeline = [...t];
      newTimeline[newTimeline.length - 1] = {
        ...newTimeline[newTimeline.length - 1],
        ...updates,
      };
      return newTimeline;
    });
  }, []);

  async function handleRun() {
    if (!input.trim() || isRunning) return;

    setIsRunning(true);

    // Generate unique run ID for this execution
    runIdCounter.current += 1;
    const currentRunId = `run-${Date.now()}-${runIdCounter.current}`;

    // Add separator if there are existing steps
    if (timeline.length > 0) {
      setTimeline((prev) => [
        ...prev,
        {
          id: generateStepId(),
          runId: "separator",
          label: "─────",
          content: `New request at ${new Date().toLocaleTimeString()}`,
          type: "input",
          status: "done",
        },
      ]);
    }

    // Step 1: User input
    addStep(
      {
        label: "User Input",
        content: input,
        type: "input",
        status: "done",
      },
      currentRunId
    );

    // Step 2: Loading model
    addStep(
      {
        label: "Loading Model",
        content: "Initializing FLAN-T5 model...",
        type: "loading",
        status: "running",
      },
      currentRunId
    );

    try {
      // Run parser with log callback
      const onLog = (log: LogStep) => {
        if (log.step === "model_loaded") {
          updateLastStep({ content: "Model ready", status: "done" });
          addStep(
            {
              label: "Building Prompt",
              content: (log.data?.prompt as string) || "Constructing prompt...",
              type: "parse",
              status: "running",
            },
            currentRunId
          );
        } else if (log.step === "prompt_sent") {
          updateLastStep({ status: "done" });
          addStep(
            {
              label: "LLM Inference",
              content: "Running inference...",
              type: "model",
              status: "running",
            },
            currentRunId
          );
        } else if (log.step === "llm_response") {
          updateLastStep({
            content: `Raw output: ${log.data?.raw || ""}`,
            status: "done",
          });
        } else if (log.step === "parsed") {
          addStep(
            {
              label: "Parsed Intent",
              content: JSON.stringify(log.data?.parsed, null, 2),
              type: "parse",
              status: "done",
            },
            currentRunId
          );
        } else if (log.step === "fallback") {
          addStep(
            {
              label: "Fallback Parser",
              content: "Using regex-based parsing",
              type: "parse",
              status: "done",
            },
            currentRunId
          );
        }
      };

      const functionCall = await parseIntent(input, onLog);

      // Step: Execute function
      addStep(
        {
          label: "Executing Function",
          content: `Calling ${functionCall.name}()`,
          type: "function",
          status: "running",
        },
        currentRunId
      );

      const result = await executeFunctionCall(functionCall);

      updateLastStep({ status: "done" });

      // Step: Result - format differently for analysis
      const isAnalysis = functionCall.name === "analyze_spending";
      if (isAnalysis && result) {
        const analysisResult = result as {
          total: number;
          count: number;
          average: number;
          period: string;
          breakdown?: Record<string, { total: number; count: number }>;
          filters: Record<string, string>;
        };

        // Store analysis data for KPI cards
        setAnalysisData(analysisResult);

        let content = `📊 Spending Analysis (${analysisResult.period})\n\n`;
        content += `Total: ₹${analysisResult.total.toLocaleString()}\n`;
        content += `Transactions: ${analysisResult.count}\n`;
        content += `Average: ₹${analysisResult.average.toLocaleString()}\n`;

        if (Object.keys(analysisResult.filters).length > 0) {
          content += `\nFilters: ${Object.entries(analysisResult.filters)
            .map(([k, v]) => `${k}=${v}`)
            .join(", ")}\n`;
        }

        if (analysisResult.breakdown) {
          content += `\nBreakdown:\n`;
          const sorted = Object.entries(analysisResult.breakdown).sort(
            (a, b) => b[1].total - a[1].total
          );
          for (const [key, data] of sorted) {
            const percentage =
              analysisResult.total > 0
                ? Math.round((data.total / analysisResult.total) * 100)
                : 0;
            content += `  • ${key}: ₹${data.total.toLocaleString()} (${
              data.count
            } txns, ${percentage}%)\n`;
          }
        }

        addStep(
          {
            label: "Analysis Result",
            content,
            type: "analysis",
            status: "done",
          },
          currentRunId
        );
      } else {
        addStep(
          {
            label: "Result",
            content: JSON.stringify(result, null, 2),
            type: "result",
            status: "done",
          },
          currentRunId
        );
      }

      loadTransactions();
      setInput("");
    } catch (err) {
      addStep(
        {
          label: "Error",
          content: err instanceof Error ? err.message : "An error occurred",
          type: "error",
          status: "error",
        },
        currentRunId
      );
    } finally {
      setIsRunning(false);
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && e.metaKey) {
      handleRun();
    }
  };

  const clearTransactions = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("expenses_db");
      setTransactions([]);
    }
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getStepColor = (type: TimelineStep["type"]) => {
    switch (type) {
      case "input":
        return "text-blue-400 bg-blue-500/10 border-blue-500/30";
      case "loading":
        return "text-amber-400 bg-amber-500/10 border-amber-500/30";
      case "model":
        return "text-purple-400 bg-purple-500/10 border-purple-500/30";
      case "parse":
        return "text-cyan-400 bg-cyan-500/10 border-cyan-500/30";
      case "function":
        return "text-indigo-400 bg-indigo-500/10 border-indigo-500/30";
      case "result":
        return "text-green-400 bg-green-500/10 border-green-500/30";
      case "analysis":
        return "text-pink-400 bg-pink-500/10 border-pink-500/30";
      case "error":
        return "text-red-400 bg-red-500/10 border-red-500/30";
      default:
        return "text-zinc-400 bg-zinc-500/10 border-zinc-500/30";
    }
  };

  const getDotColor = (
    type: TimelineStep["type"],
    status: TimelineStep["status"]
  ) => {
    if (status === "running") return "bg-amber-500 animate-pulse";
    if (status === "error") return "bg-red-500";
    switch (type) {
      case "input":
        return "bg-blue-500";
      case "loading":
        return "bg-amber-500";
      case "model":
        return "bg-purple-500";
      case "parse":
        return "bg-cyan-500";
      case "function":
        return "bg-indigo-500";
      case "result":
        return "bg-green-500";
      case "analysis":
        return "bg-pink-500";
      default:
        return "bg-zinc-500";
    }
  };

  return (
    <main className="h-screen flex flex-col bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-800/50 bg-zinc-900/50 backdrop-blur-md shrink-0 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
          <div>
            <h1 className="text-base sm:text-lg font-semibold text-zinc-100">
              Expense Interpreter
            </h1>
            <p className="text-[10px] sm:text-xs text-zinc-500 hidden sm:block">
              Natural language → Function call → Action
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-green-500/10 border border-green-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
              <span className="text-[10px] sm:text-xs text-green-400">
                Browser AI
              </span>
            </span>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto w-full overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-2 h-full">
          {/* Left Panel - Input & Transactions */}
          <div className="border-b lg:border-b-0 lg:border-r border-zinc-800/50 flex flex-col h-full min-h-0 lg:overflow-hidden">
            <div className="shrink-0 p-4 sm:p-6 space-y-3 sm:space-y-4">
              {/* Input Section */}
              <section className="space-y-2 sm:space-y-3">
                <label className="block text-[10px] sm:text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Input
                </label>
                <div className="relative">
                  <textarea
                    className="w-full bg-zinc-900/50 border border-zinc-800 rounded-xl p-3 sm:p-4 text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-600 resize-none font-mono text-xs sm:text-sm transition-all"
                    placeholder='Try: "Spent 1k on charger" or "How much spent this week?"'
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isRunning}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] sm:text-xs text-zinc-600 font-mono">
                    ⌘ + Enter
                  </span>
                  <button
                    onClick={handleRun}
                    disabled={isRunning || !input.trim()}
                    className="px-4 sm:px-5 py-2 bg-zinc-100 text-zinc-900 rounded-lg text-xs sm:text-sm font-medium hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-lg shadow-zinc-100/5"
                  >
                    {isRunning ? (
                      <span className="flex items-center gap-2">
                        <svg
                          className="w-4 h-4 animate-spin"
                          viewBox="0 0 24 24"
                          fill="none"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        Processing
                      </span>
                    ) : (
                      "Run"
                    )}
                  </button>
                </div>
              </section>

              {/* Analysis KPI Cards */}
              {analysisData && (
                <section className="space-y-2 sm:space-y-3">
                  <label className="block text-[10px] sm:text-xs font-medium text-zinc-400 uppercase tracking-wider">
                    📊 Analysis Results
                  </label>
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {/* Total KPI */}
                    <div className="bg-linear-to-br from-pink-500/10 to-pink-600/5 border border-pink-500/20 rounded-lg sm:rounded-xl p-2 sm:p-4 hover:from-pink-500/15 hover:to-pink-600/8 transition-all duration-300 cursor-default">
                      <div className="text-[10px] sm:text-xs text-pink-400 font-medium mb-0.5 sm:mb-1">
                        Total
                      </div>
                      <div className="text-sm sm:text-2xl font-bold text-pink-300">
                        ₹{analysisData.total.toLocaleString()}
                      </div>
                      <div className="text-[9px] sm:text-xs text-pink-500/60 mt-0.5 sm:mt-1 truncate">
                        {analysisData.period}
                      </div>
                    </div>

                    {/* Count KPI */}
                    <div className="bg-linear-to-br from-cyan-500/10 to-cyan-600/5 border border-cyan-500/20 rounded-lg sm:rounded-xl p-2 sm:p-4 hover:from-cyan-500/15 hover:to-cyan-600/8 transition-all duration-300 cursor-default">
                      <div className="text-[10px] sm:text-xs text-cyan-400 font-medium mb-0.5 sm:mb-1">
                        Txns
                      </div>
                      <div className="text-sm sm:text-2xl font-bold text-cyan-300">
                        {analysisData.count}
                      </div>
                      <div className="text-[9px] sm:text-xs text-cyan-500/60 mt-0.5 sm:mt-1 truncate">
                        total
                      </div>
                    </div>

                    {/* Average KPI */}
                    <div className="bg-linear-to-br from-purple-500/10 to-purple-600/5 border border-purple-500/20 rounded-lg sm:rounded-xl p-2 sm:p-4 hover:from-purple-500/15 hover:to-purple-600/8 transition-all duration-300 cursor-default">
                      <div className="text-[10px] sm:text-xs text-purple-400 font-medium mb-0.5 sm:mb-1">
                        Avg
                      </div>
                      <div className="text-sm sm:text-2xl font-bold text-purple-300">
                        ₹{analysisData.average.toLocaleString()}
                      </div>
                      <div className="text-[9px] sm:text-xs text-purple-500/60 mt-0.5 sm:mt-1 truncate">
                        per txn
                      </div>
                    </div>
                  </div>

                  {/* Breakdown Chart */}
                  {analysisData.breakdown && (
                    <div className="bg-zinc-900/30 border border-zinc-800/50 rounded-lg sm:rounded-xl p-3 sm:p-4">
                      <div className="text-[10px] sm:text-xs font-medium text-zinc-400 mb-2 sm:mb-3">
                        Breakdown
                      </div>
                      <div className="space-y-2">
                        {Object.entries(analysisData.breakdown)
                          .sort((a, b) => b[1].total - a[1].total)
                          .map(([key, data]) => {
                            const percentage =
                              analysisData.total > 0
                                ? Math.round(
                                    (data.total / analysisData.total) * 100
                                  )
                                : 0;
                            return (
                              <div key={key} className="space-y-1">
                                <div className="flex items-center justify-between text-[10px] sm:text-xs">
                                  <span className="text-zinc-300 truncate">
                                    {key}
                                  </span>
                                  <span className="text-zinc-400 ml-2 whitespace-nowrap">
                                    ₹{data.total.toLocaleString()} ({percentage}
                                    %)
                                  </span>
                                </div>
                                <div className="h-1.5 sm:h-2 bg-zinc-800/50 rounded-full overflow-hidden group">
                                  <div
                                    className="h-full bg-linear-to-r from-pink-500 to-purple-500 rounded-full transition-all duration-500 group-hover:from-pink-400 group-hover:to-purple-400"
                                    style={{ width: `${percentage}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Transactions Section - Scrollable */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-4 sm:pb-6">
              <section className="space-y-2 sm:space-y-3">
                <div className="flex items-center justify-between sticky top-0 bg-zinc-950 py-2 z-10">
                  <label className="block text-[10px] sm:text-xs font-medium text-zinc-400 uppercase tracking-wider">
                    Transactions
                    <span className="ml-2 text-zinc-600">
                      ({transactions.length})
                    </span>
                  </label>
                  {transactions.length > 0 && (
                    <button
                      onClick={clearTransactions}
                      className="text-[10px] sm:text-xs text-zinc-600 hover:text-zinc-300 hover:bg-zinc-800/30 px-2 py-1 rounded transition-all duration-200"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {transactions.length === 0 ? (
                  <div className="bg-zinc-900/30 border border-zinc-800/50 border-dashed rounded-lg sm:rounded-xl p-6 sm:p-8 text-center">
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-zinc-800/50 flex items-center justify-center mx-auto mb-2 sm:mb-3">
                      <svg
                        className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-600"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.5}
                          d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                        />
                      </svg>
                    </div>
                    <p className="text-zinc-500 text-xs sm:text-sm">
                      No transactions yet
                    </p>
                    <p className="text-zinc-600 text-[10px] sm:text-xs mt-1">
                      Add an expense using natural language
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {transactions
                      .slice()
                      .reverse()
                      .map((tx) => (
                        <div
                          key={tx.id}
                          className="bg-zinc-900/50 border border-zinc-800/50 rounded-lg sm:rounded-xl p-3 sm:p-4 hover:bg-zinc-900/70 hover:border-zinc-700/70 transition-all duration-200 hover:shadow-lg hover:shadow-zinc-950/50"
                        >
                          <div className="flex items-start justify-between gap-2 sm:gap-4">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs sm:text-sm text-zinc-300 truncate">
                                {tx.note}
                              </p>
                              <div className="flex items-center gap-1 sm:gap-2 mt-1.5 sm:mt-2 flex-wrap">
                                <span className="text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 bg-zinc-800/70 text-zinc-400 rounded-md">
                                  {tx.category}
                                </span>
                                <span className="text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 bg-zinc-800/50 text-zinc-500 rounded-md">
                                  {tx.payment}
                                </span>
                                <span className="text-[10px] sm:text-xs text-zinc-600">
                                  {formatDate(tx.timestamp)}
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-sm sm:text-lg font-semibold font-mono text-zinc-100">
                                ₹{tx.amount.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Right Panel - LLM Steps - Scrollable */}
          <div
            ref={rightPanelRef}
            className="p-4 sm:p-6 bg-zinc-900/20 overflow-y-auto h-full min-h-0 max-h-[30vh] lg:max-h-none pt-0 sm:pt-0"
          >
            <section className="space-y-2 sm:space-y-3">
              <div className="flex items-center justify-between sticky top-0 bg-zinc-950 py-1 pt-4 z-10 sm:pt-4">
                <label className="block text-[10px] sm:text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Execution Pipeline
                </label>
                {timeline.length > 0 && (
                  <button
                    onClick={() => setTimeline([])}
                    className="text-[10px] sm:text-xs text-zinc-600 hover:text-zinc-300 hover:bg-zinc-800/30 px-2 py-1 rounded transition-all duration-200"
                  >
                    Clear history
                  </button>
                )}
              </div>
              {timeline.length === 0 ? (
                <div className="border border-zinc-800/50 border-dashed rounded-lg sm:rounded-xl p-6 sm:p-8 text-center">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-zinc-800/50 flex items-center justify-center mx-auto mb-2 sm:mb-3">
                    <svg
                      className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.5}
                        d="M13 10V3L4 14h7v7l9-11h-7z"
                      />
                    </svg>
                  </div>
                  <p className="text-zinc-500 text-xs sm:text-sm">
                    Pipeline ready
                  </p>
                  <p className="text-zinc-600 text-[10px] sm:text-xs mt-1">
                    Run a command to see execution steps
                  </p>
                </div>
              ) : (
                <div className="relative space-y-2 sm:space-y-3">
                  {/* Vertical line */}
                  <div className="absolute left-1.75 sm:left-2.25 top-3 bottom-3 w-px bg-zinc-800/50" />

                  {timeline.map((step, index) => {
                    // Check if this is the start of a new run
                    const isNewRun =
                      index === 0 || timeline[index - 1].runId !== step.runId;
                    const isSeparator = step.runId === "separator";

                    return (
                      <div
                        key={step.id}
                        className={`relative pl-6 sm:pl-7 transition-all duration-300 ${
                          isNewRun && !isSeparator ? "mt-6 sm:mt-10" : ""
                        }`}
                      >
                        {/* Dot */}
                        <div
                          className={`absolute left-0 top-3 w-3.5 h-3.5 sm:w-4.5 sm:h-4.5 rounded-full border-2 border-zinc-900 ${getDotColor(
                            step.type,
                            step.status
                          )}`}
                        />

                        <div
                          className={`border rounded-lg overflow-hidden transition-all duration-200 hover:border-zinc-700/70 ${
                            step.status === "error"
                              ? "border-red-500/30 shadow-lg shadow-red-500/10"
                              : "border-zinc-800/50"
                          } ${
                            step.status === "running" ? "animate-pulse" : ""
                          }`}
                        >
                          {/* Header */}
                          <div className="px-2 sm:px-3 py-1.5 sm:py-2 bg-zinc-900/50 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                              <span className="text-[10px] sm:text-xs text-zinc-600 font-mono shrink-0">
                                {String(index + 1).padStart(2, "0")}
                              </span>
                              <span className="text-xs sm:text-sm font-medium text-zinc-300 truncate">
                                {step.label}
                              </span>
                            </div>
                            <span
                              className={`text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full border uppercase tracking-wider font-medium shrink-0 ${getStepColor(
                                step.type
                              )}`}
                            >
                              {step.status === "running"
                                ? "running"
                                : step.type}
                            </span>
                          </div>

                          {/* Content */}
                          <div className="px-2 sm:px-3 py-2 sm:py-2.5 bg-zinc-950/50">
                            <pre className="font-mono text-[10px] sm:text-xs text-zinc-400 whitespace-pre-wrap wrap-break-word leading-relaxed">
                              {step.content}
                            </pre>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-zinc-800/50 bg-zinc-900/30 py-2 sm:py-3 text-center text-[10px] sm:text-xs text-zinc-600 shrink-0">
        Browser-only AI • No server calls • Data stored in localStorage
      </footer>
    </main>
  );
}
