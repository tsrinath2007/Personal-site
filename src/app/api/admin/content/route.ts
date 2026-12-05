import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { supabase } from "@/lib/supabase";
import defaultNowJson from "@/../content/now.json";
import { projects as defaultProjects } from "@/../content/projects";
import { hackathons as defaultHackathons } from "@/../content/hackathons";
import { stackData as defaultStack } from "@/../content/stack";
import { aboutData as defaultAbout } from "@/../content/about";
import { contactData as defaultContact } from "@/../content/contact";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const TOKEN_VALUE = "ses_authenticated_session_93817";
const NOW_FILE = path.join(process.cwd(), "content", "now.json");

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0"
};

const VALID_KEYS = new Set(["now", "projects", "hackathons", "stack", "about", "contact"]);

function isAuthorized(req: NextRequest): boolean {
  const token = req.cookies.get("ses_admin_token")?.value;
  return token === TOKEN_VALUE;
}

function getLocalDefaults() {
  let nowVal = defaultNowJson;
  try {
    if (fs.existsSync(NOW_FILE)) {
      nowVal = JSON.parse(fs.readFileSync(NOW_FILE, "utf-8"));
    }
  } catch {
    // ignore
  }
  return {
    now: nowVal,
    projects: defaultProjects,
    hackathons: defaultHackathons,
    stack: defaultStack,
    about: defaultAbout,
    contact: defaultContact
  };
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  const content = getLocalDefaults() as Record<string, unknown>;
  const diagnostics = {
    postsTable: false,
    photosTable: false,
    siteContentTable: false,
    portfolioBucket: false
  };

  // Run quick table + storage checks in parallel
  const [postsCheck, photosCheck, siteContentRes, bucketRes] = await Promise.all([
    supabase.from("posts").select("slug").limit(1),
    supabase.from("photos").select("id").limit(1),
    supabase.from("site_content").select("key, data"),
    supabase.storage.from("portfolio").createSignedUploadUrl("_probe.txt")
  ]);

  diagnostics.postsTable = !postsCheck.error;
  diagnostics.photosTable = !photosCheck.error;
  diagnostics.siteContentTable = !siteContentRes.error;
  // Check storage bucket exists cleanly via small upload/list probe if list had no error
  diagnostics.portfolioBucket = !bucketRes.error;

  if (!siteContentRes.error && Array.isArray(siteContentRes.data)) {
    for (const row of siteContentRes.data) {
      if (row.key && VALID_KEYS.has(row.key) && row.data) {
        content[row.key] = row.data;
      }
    }
  }

  return NextResponse.json({ content, diagnostics }, { headers: NO_CACHE_HEADERS });
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const body = await req.json();
    const { key, data } = body;

    if (!key || !VALID_KEYS.has(key)) {
      return NextResponse.json({ error: "Invalid content key" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    // 1. Save to Supabase site_content table FIRST
    const { error: supaError } = await supabase.from("site_content").upsert({
      key,
      data,
      updated_at: new Date().toISOString()
    });

    if (supaError) {
      return NextResponse.json(
        {
          error: `Supabase error (${supaError.code || "DB"}): ${supaError.message}. Please run the SQL setup script in your Supabase SQL Editor first.`,
          needsSetup: supaError.code === "PGRST205"
        },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // 2. Also update local now.json if key === "now" (ignored on read-only Vercel)
    if (key === "now") {
      try {
        fs.writeFileSync(NOW_FILE, JSON.stringify(data, null, 2), "utf-8");
      } catch {
        // Serverless read-only FS: ignore safely
      }
    }

    return NextResponse.json({ success: true, key, data }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to save content";
    return NextResponse.json({ error: errorMsg }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
