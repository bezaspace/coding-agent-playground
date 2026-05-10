import { estimateTokens } from "./estimate";

export interface TruncatedText {
  text: string;
  truncated: boolean;
  tokenEstimate: number;
}

export function truncateForObservation(text: string, maxTokens = 4096): TruncatedText {
  const approxChars = maxTokens * 4;
  if (text.length <= approxChars) {
    return { text, truncated: false, tokenEstimate: estimateTokens(text) };
  }

  const head = text.slice(0, Math.floor(approxChars * 0.7));
  const tail = text.slice(text.length - Math.floor(approxChars * 0.2));
  const marker = `\n\n[truncated ${text.length - head.length - tail.length} chars]\n\n`;
  const joined = `${head}${marker}${tail}`;
  return { text: joined, truncated: true, tokenEstimate: estimateTokens(joined) };
}
