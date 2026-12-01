import { notFound } from "next/navigation";
import { BlockRulesView } from "../../../../../components/block-rules-view";
import { listBlockRules } from "../../../../../lib/block-rules";
import { createClient } from "../../../../../lib/supabase/server";
import { DailyLimitsCard } from "../../../../../components/daily-limits-card";
import { listDailyLimits } from "../../../../../lib/daily-limits";
import { listFamilyCategories } from "../../../../../lib/family-categories";
import { AllowedHoursCard } from "../../../../../components/allowed-hours-card";
import { addCategoryAction, addDomainAction, removeRuleAction, saveAllowedHoursAction, saveLimitsAction } from "./actions";

type Props = {
  params: Promise<{ childId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ params, searchParams }: Props) {
  const { childId } = await params;
  const query = await searchParams;
  const client = await createClient();
  const { data: child } = await client.from("children").select("name, allowed_start, allowed_end").eq("id", childId).maybeSingle();
  if (!child) notFound();

  const listed = await listBlockRules(client, childId);
  const queryError = Array.isArray(query.error) ? query.error[0] : query.error;
  const limits = await listDailyLimits(client, childId);
  const custom = await listFamilyCategories(client);
  const customCategories = custom.ok ? custom.categories : [];
  const limitsQueryError = Array.isArray(query.limitsError) ? query.limitsError[0] : query.limitsError;
  const hoursQueryError = Array.isArray(query.hoursError) ? query.hoursError[0] : query.hoursError;
  const hours =
    typeof child.allowed_start === "string" && typeof child.allowed_end === "string"
      ? { start: child.allowed_start, end: child.allowed_end }
      : null;
  return (
    <div className="space-y-6">
      <BlockRulesView
        childId={childId}
        childName={child.name}
        rules={listed.ok ? listed.rules : []}
        error={listed.ok && custom.ok ? (queryError ?? null) : "failed"}
        customCategories={customCategories}
        actions={{ addDomainAction, addCategoryAction, removeRuleAction }}
      />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <DailyLimitsCard
          childId={childId}
          limits={limits.ok ? limits.limits : []}
          error={limits.ok && custom.ok ? (limitsQueryError ?? null) : "failed"}
          customCategories={customCategories}
          action={saveLimitsAction}
        />
        <AllowedHoursCard
          childId={childId}
          hours={hours}
          error={hoursQueryError ?? null}
          action={saveAllowedHoursAction}
        />
      </div>
    </div>
  );
}
