import { OtherCustomUsage, OtherUsage as OtherUsageSchema, type OtherUsage } from "@fg/shared";

/** The other devices' seconds today: built-in categories in `seconds`, custom category ids in `custom`. */
export type OtherUsageWithCustom = OtherUsage & { custom?: Record<string, number> };

export type OtherUsageFields = { otherUsage?: OtherUsage; otherCustomUsage?: OtherCustomUsage };

/** Response fields for a store value; an invalid value is left out, and custom ids never enter `otherUsage`. */
export function otherUsageFields(value: unknown): OtherUsageFields {
  const parsed = OtherUsageSchema.safeParse(value);
  if (!parsed.success) return {};
  const custom = (value as { custom?: unknown }).custom;
  if (custom === undefined) return { otherUsage: parsed.data };
  const customParsed = OtherCustomUsage.safeParse({ day: parsed.data.day, seconds: custom });
  return customParsed.success ? { otherUsage: parsed.data, otherCustomUsage: customParsed.data } : { otherUsage: parsed.data };
}
