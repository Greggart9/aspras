import { env } from "../../config/env";
import type { IntelligenceOrchestrator } from "./intelligence.orchestrator";

export interface IntelligenceWorkerLoop {
  start(): void;
  stop(): Promise<void>;
}

export function createIntelligenceWorkerLoop(
  orchestrator: IntelligenceOrchestrator,
  options: { pollIntervalMs?: number; concurrency?: number } = {}
): IntelligenceWorkerLoop {
  const pollIntervalMs = options.pollIntervalMs ?? 3000;
  const concurrency = Math.max(1, Math.min(options.concurrency ?? env.INTELLIGENCE_WORKER_CONCURRENCY, 4));

  let running = false;
  let timer: NodeJS.Timeout | null = null;
  const activePromises = new Set<Promise<void>>();

  async function tick(): Promise<void> {
    if (!running) return;
    const slots = concurrency - activePromises.size;
    for (let i = 0; i < slots; i += 1) {
      const work = (async () => {
        try {
          const outcome = await orchestrator.processNextJob();
          if (outcome && running) {
            setImmediate(() => {
              void tick();
            });
          }
        } catch (error) {
          console.error(
            "Intelligence worker tick error:",
            error instanceof Error ? error.message : "Unknown error"
          );
        }
      })();
      activePromises.add(work);
      void work.finally(() => {
        activePromises.delete(work);
      });
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      void tick();
      timer = setInterval(() => {
        void tick();
      }, pollIntervalMs);
    },

    async stop() {
      running = false;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      await Promise.allSettled(Array.from(activePromises));
    }
  };
}
