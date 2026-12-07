"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { acceptInvite } from "../../lib/family-parents";
import { createClient } from "../../lib/supabase/server";

export async function acceptInviteAction(): Promise<void> {
  const status = await acceptInvite(await createClient());
  // The family name in the header changes with the family.
  revalidatePath("/dashboard", "layout");
  redirect(status === "joined" ? "/dashboard" : `/dashboard?invite_error=${status}`);
}
