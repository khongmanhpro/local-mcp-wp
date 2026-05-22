import pino from "pino";

export const logger = pino(
  {
    level: process.env.LOG_LEVEL ?? "info",
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level: (label) => ({ level: label }),
    },
  },
  pino.destination({ fd: 2, sync: false }),
);

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function logError(context: string, error: unknown): void {
  logger.error({ context, error: errorMessage(error) }, `[${context}] ${errorMessage(error)}`);
}
