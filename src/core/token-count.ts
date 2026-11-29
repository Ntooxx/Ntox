import type { Message } from "../types/index.js";

export function countTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil((text.length / 4 + (text.match(/\S+/g) || []).length * 1.33) / 2);
}

export function countMessageTokens(messages: Message[]): number {
  return messages.reduce((sum, message) => sum + countTokens(message.content), 0);
}

export function formatTokenCount(n: number): string {
  if (n < 1000) return `${n}`;
  return `${(n / 1000).toFixed(1)}k`;
}

export function formatCost(cost: number): string {
  if (cost < 0.001) return "$0.00";
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(3)}`;
}
