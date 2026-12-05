import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { supabase } from "@/lib/supabase";
import defaultPhotosJson from "@/../content/photos.json";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const TOKEN_VALUE = "ses_authenticated_session_93817";
const PHOTOS_FILE = path.join(process.cwd(), "content", "photos.json");

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0"
};

interface PhotoRecord {
  id: string;
  src?: string | null;
  alt?: string;
  caption?: string;
  description?: string | null;
  location?: string | null;
  tilt?: string;
}

function isAuthorized(req: NextRequest): boolean {
  const token = req.cookies.get("ses_admin_token")?.value;
  return token === TOKEN_VALUE;
}

function getLocalPhotos(): PhotoRecord[] {
  try {
    if (fs.existsSync(PHOTOS_FILE)) {
      return JSON.parse(fs.readFileSync(PHOTOS_FILE, "utf-8"));
    }
  } catch {
    // ignore
  }
  return defaultPhotosJson as PhotoRecord[];
}

async function getDeletedPhotoIds(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from("site_content")
      .select("data")
      .eq("key", "deleted_photos")
      .maybeSingle();

    if (!error && data && Array.isArray(data.data)) {
      return data.data.map(String);
    }
  } catch {
    // ignore
  }
  return [];
}

async function setDeletedPhotoIds(ids: string[]) {
  await supabase.from("site_content").upsert({
    key: "deleted_photos",
    data: Array.from(new Set(ids)),
    updated_at: new Date().toISOString()
  });
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const localPhotos = getLocalPhotos();
    const photoMap = new Map<string, PhotoRecord>();
    let deletedSet = new Set<string>();

    const [supaRes, deletedIds] = await Promise.all([
      supabase.from("photos").select("*").order("created_at", { ascending: true }),
      getDeletedPhotoIds()
    ]);

    deletedSet = new Set(deletedIds);

    for (const item of localPhotos) {
      if (!deletedSet.has(item.id)) {
        photoMap.set(item.id, item);
      }
    }

    if (!supaRes.error && supaRes.data) {
      for (const row of supaRes.data) {
        if (!deletedSet.has(row.id)) {
          photoMap.set(row.id, row);
        }
      }
    }

    return NextResponse.json({ photos: Array.from(photoMap.values()) }, { headers: NO_CACHE_HEADERS });
  } catch {
    return NextResponse.json({ error: "Failed to read photos" }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const body = await req.json();

    if (Array.isArray(body)) {
      const payload = body.map((item) => ({
        id: String(item.id),
        src: item.src || null,
        alt: item.alt || "",
        caption: item.caption || "",
        description: item.description || null,
        location: item.location || null,
        tilt: item.tilt || "0deg"
      }));

      if (payload.length > 0) {
        const { error: supaError } = await supabase.from("photos").upsert(payload);
        if (supaError) {
          return NextResponse.json(
            {
              error: `Supabase error: ${supaError.message}. Run the SQL Setup script in your Supabase SQL Editor first.`,
              needsSetup: supaError.code === "PGRST205"
            },
            { status: 500, headers: NO_CACHE_HEADERS }
          );
        }

        // Remove any saved IDs from deleted_photos
        const activeIds = new Set(payload.map((p) => p.id));
        const deleted = (await getDeletedPhotoIds()).filter((id) => !activeIds.has(id));
        await setDeletedPhotoIds(deleted);
      }
    }

    try {
      fs.writeFileSync(PHOTOS_FILE, JSON.stringify(body, null, 2), "utf-8");
    } catch {
      // Serverless (Vercel) filesystem is read-only. Ignore safely.
    }

    return NextResponse.json({ success: true, photos: body }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to update photos";
    return NextResponse.json({ error: errorMsg }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Photo id is required" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    // 1. Delete from Supabase photos AND add to deleted_photos so bundled photos.json entries stay deleted
    const { error: delErr } = await supabase.from("photos").delete().eq("id", id);
    if (delErr) {
      return NextResponse.json({ error: `Supabase delete error: ${delErr.message}` }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    const deleted = await getDeletedPhotoIds();
    deleted.push(id);
    await setDeletedPhotoIds(deleted);

    let updated: PhotoRecord[] = [];
    try {
      if (fs.existsSync(PHOTOS_FILE)) {
        const currentPhotos = JSON.parse(fs.readFileSync(PHOTOS_FILE, "utf-8"));
        updated = currentPhotos.filter((p: { id: string }) => p.id !== id);
        fs.writeFileSync(PHOTOS_FILE, JSON.stringify(updated, null, 2), "utf-8");
      }
    } catch {
      // ignore read-only error
    }

    return NextResponse.json({ success: true, photos: updated }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to delete photo";
    return NextResponse.json({ error: errorMsg }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
