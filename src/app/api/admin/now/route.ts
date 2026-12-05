import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { supabase } from "@/lib/supabase";
import defaultNowJson from "@/../content/now.json";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const TOKEN_VALUE = "ses_authenticated_session_93817";
const NOW_FILE = path.join(process.cwd(), "content", "now.json");

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0"
};

function isAuthorized(req: NextRequest): boolean {
  const token = req.cookies.get("ses_admin_token")?.value;
  return token === TOKEN_VALUE;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  // 1. Try Supabase site_content first
  try {
    const { data: row, error } = await supabase
      .from("site_content")
      .select("data")
      .eq("key", "now")
      .maybeSingle();

    if (!error && row && row.data) {
      return NextResponse.json({ data: row.data }, { headers: NO_CACHE_HEADERS });
    }
  } catch {
    // Fall back to local
  }

  // 2. Local now.json fallback
  try {
    if (fs.existsSync(NOW_FILE)) {
      const data = JSON.parse(fs.readFileSync(NOW_FILE, "utf-8"));
      return NextResponse.json({ data }, { headers: NO_CACHE_HEADERS });
    }
    return NextResponse.json({ data: defaultNowJson }, { headers: NO_CACHE_HEADERS });
  } catch {
    return NextResponse.json({ data: defaultNowJson }, { headers: NO_CACHE_HEADERS });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const body = await req.json();

    // 1. Save to Supabase site_content table FIRST
    const { error: supaError } = await supabase.from("site_content").upsert({
      key: "now",
      data: body,
      updated_at: new Date().toISOString()
    });

    if (supaError) {
      return NextResponse.json(
        {
          error: `Supabase error: ${supaError.message}. Run the SQL Setup script in your Supabase SQL Editor first.`,
          needsSetup: supaError.code === "PGRST205"
        },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // 2. Local now.json write (ignored on Vercel read-only FS)
    try {
      fs.writeFileSync(NOW_FILE, JSON.stringify(body, null, 2), "utf-8");
    } catch {
      // Serverless read-only environment
    }

    return NextResponse.json({ success: true, data: body }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to update now.json";
    return NextResponse.json({ error: errorMsg }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
