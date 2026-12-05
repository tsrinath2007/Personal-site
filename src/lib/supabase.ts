import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://tnuzkvbreqwyfxakrllb.supabase.co";
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_oRLKBeGqHHoaPWWX0jd4tg_iNtBanlz";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
