import { auth } from "@clerk/nextjs/server";
import { createClient as supabase } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

export async function createClient() {
  const { getToken } = await auth();
  return supabase<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { accessToken: () => getToken() }
  );
}
