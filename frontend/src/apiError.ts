/**
 * FastAPI reports handled errors as `{detail: "..."}`, while this project's
 * upload endpoint returns `{error: "..."}`. Read either shape so the UI shows
 * the real reason (e.g. "Gemini API key is missing") instead of a generic
 * fallback. Non-string details (Pydantic validation arrays) are ignored.
 */
export const errorMessage = (
  data: { error?: unknown; detail?: unknown } | null | undefined,
  fallback: string,
): string => {
  const raw = data?.error ?? data?.detail;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw;
  }
  return fallback;
};
