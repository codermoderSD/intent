// Model caching and loading state
let generator: any = null;
let isLoading = false;
let loadError: Error | null = null;

export async function loadLLM() {
  if (typeof window === "undefined") {
    throw new Error("LLM must run in browser");
  }

  if (loadError) throw loadError;
  if (generator) return generator;

  // Prevent concurrent loading
  if (isLoading) {
    while (isLoading) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (loadError) throw loadError;
    return generator;
  }

  isLoading = true;

  try {
    const transformers = await import("@xenova/transformers");
    const pipeline = transformers.pipeline;
    const env = transformers.env;

    if (!pipeline || !env) {
      console.error(
        "Transformers module structure:",
        Object.keys(transformers)
      );
      throw new Error(
        "Failed to load transformers module - pipeline or env not found"
      );
    }

    // REQUIRED for Next.js
    env.allowLocalModels = false;
    env.useBrowserCache = true;

    console.log(
      "Loading FLAN-T5 model... (this may take a few minutes on first load)"
    );

    generator = await pipeline("text2text-generation", "Xenova/flan-t5-small", {
      quantized: true,
    });

    console.log("Model loaded successfully!");
    return generator;
  } catch (error) {
    loadError = error instanceof Error ? error : new Error(String(error));
    console.error("Failed to load LLM:", loadError);
    throw loadError;
  } finally {
    isLoading = false;
  }
}

// Alias for backwards compatibility
export const initLLM = loadLLM;
