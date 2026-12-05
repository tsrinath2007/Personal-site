import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { supabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const TOKEN_VALUE = "ses_authenticated_session_93817";
const BLOG_DIR = path.join(process.cwd(), "content", "blog");

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0"
};

function isAuthorized(req: NextRequest): boolean {
  const token = req.cookies.get("ses_admin_token")?.value;
  return token === TOKEN_VALUE;
}

function parseFrontmatter(fileContent: string) {
  const match = fileContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, content: fileContent };
  }

  const rawYaml = match[1];
  const content = match[2];
  const frontmatter: Record<string, string | boolean> = {};

  for (const line of rawYaml.split(/\r?\n/)) {
    const colonIndex = line.indexOf(":");
    if (colonIndex !== -1) {
      const key = line.slice(0, colonIndex).trim();
      let val: string | boolean = line.slice(colonIndex + 1).trim();
      if (val === "true") val = true;
      else if (val === "false") val = false;
      frontmatter[key] = val;
    }
  }

  return { frontmatter, content };
}

async function getDeletedSlugs(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from("site_content")
      .select("data")
      .eq("key", "deleted_posts")
      .maybeSingle();

    if (!error && data && Array.isArray(data.data)) {
      return data.data.map(String);
    }
  } catch {
    // ignore
  }
  return [];
}

async function setDeletedSlugs(slugs: string[]) {
  await supabase.from("site_content").upsert({
    key: "deleted_posts",
    data: Array.from(new Set(slugs)),
    updated_at: new Date().toISOString()
  });
}

// GET all posts
export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  const postMap = new Map<string, {
    slug: string;
    title: string;
    summary: string;
    date: string;
    draft: boolean;
    spineColor: string;
    relatedHackathon: string;
    content: string;
  }>();

  let deletedSet = new Set<string>();

  // 1. Fetch Supabase posts + deleted_posts list in parallel
  try {
    const [postsRes, deletedList] = await Promise.all([
      supabase.from("posts").select("*").order("date", { ascending: false }),
      getDeletedSlugs()
    ]);

    deletedSet = new Set(deletedList);

    if (!postsRes.error && postsRes.data) {
      for (const p of postsRes.data) {
        if (!deletedSet.has(p.slug)) {
          postMap.set(p.slug, {
            slug: p.slug,
            title: p.title || p.slug,
            summary: p.summary || "",
            date: p.date || new Date().toISOString().split("T")[0],
            draft: Boolean(p.draft),
            spineColor: p.spine_color || p.spineColor || "var(--tan)",
            relatedHackathon: p.related_hackathon || p.relatedHackathon || "",
            content: (p.content || "").trim()
          });
        }
      }
    }
  } catch {
    // Supabase unavailable
  }

  // 2. Read local files (only if not in deleted_posts and not already overridden by Supabase)
  try {
    if (fs.existsSync(BLOG_DIR)) {
      const files = fs.readdirSync(BLOG_DIR).filter((file) => file.endsWith(".md") || file.endsWith(".mdx"));
      for (const file of files) {
        const slug = file.replace(/\.(md|mdx)$/, "");
        if (!deletedSet.has(slug) && !postMap.has(slug)) {
          const fullPath = path.join(BLOG_DIR, file);
          const fileContent = fs.readFileSync(fullPath, "utf-8");
          const { frontmatter, content } = parseFrontmatter(fileContent);
          postMap.set(slug, {
            slug,
            title: String(frontmatter.title || slug),
            summary: String(frontmatter.summary || ""),
            date: String(frontmatter.date || new Date().toISOString().split("T")[0]),
            draft: Boolean(frontmatter.draft),
            spineColor: String(frontmatter.spineColor || "var(--tan)"),
            relatedHackathon: String(frontmatter.relatedHackathon || ""),
            content: content.trim()
          });
        }
      }
    }
  } catch {
    // Read-only or directory missing
  }

  const posts = Array.from(postMap.values());
  posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return NextResponse.json({ posts }, { headers: NO_CACHE_HEADERS });
}

// POST: create or update a post
export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const body = await req.json();
    const { title, slug, summary, date, draft, spineColor, relatedHackathon, content, oldSlug } = body;

    if (!title || !slug) {
      return NextResponse.json({ error: "Title and slug are required" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const cleanSlug = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]/g, "-")
      .replace(/-+/g, "-");

    // 1. ALWAYS save to Supabase FIRST
    const { error: supaError } = await supabase.from("posts").upsert({
      slug: cleanSlug,
      title: title.trim(),
      summary: (summary || "").trim(),
      date: date || new Date().toISOString().split("T")[0],
      draft: Boolean(draft),
      spine_color: spineColor || "var(--tan)",
      related_hackathon: relatedHackathon ? String(relatedHackathon).trim() : null,
      content: (content || "").trim(),
      updated_at: new Date().toISOString()
    });

    if (supaError) {
      console.error("Supabase upsert error:", supaError);
      return NextResponse.json({ error: `Supabase error: ${supaError.message}` }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    // Update deleted_posts list (remove cleanSlug if recreated, add oldSlug if renamed)
    try {
      let deleted = await getDeletedSlugs();
      deleted = deleted.filter((s) => s !== cleanSlug);
      if (oldSlug && oldSlug !== cleanSlug) {
        await supabase.from("posts").delete().eq("slug", oldSlug);
        deleted.push(oldSlug);
      }
      await setDeletedSlugs(deleted);
    } catch {
      // non-fatal
    }

    // 2. Try writing local markdown file (ignored on Vercel EROFS)
    try {
      if (!fs.existsSync(BLOG_DIR)) {
        fs.mkdirSync(BLOG_DIR, { recursive: true });
      }

      if (oldSlug && oldSlug !== cleanSlug) {
        const oldMd = path.join(BLOG_DIR, `${oldSlug}.md`);
        const oldMdx = path.join(BLOG_DIR, `${oldSlug}.mdx`);
        if (fs.existsSync(oldMd)) fs.unlinkSync(oldMd);
        if (fs.existsSync(oldMdx)) fs.unlinkSync(oldMdx);
      }

      const fileContent = `---
title: ${title.replace(/\n/g, " ")}
summary: ${(summary || "").replace(/\n/g, " ")}
date: ${date || new Date().toISOString().split("T")[0]}
draft: ${Boolean(draft)}
spineColor: ${spineColor || "var(--tan)"}
relatedHackathon: ${relatedHackathon ? String(relatedHackathon).replace(/\n/g, " ") : ""}
---

${(content || "").trim()}
`;

      const filePath = path.join(BLOG_DIR, `${cleanSlug}.md`);
      fs.writeFileSync(filePath, fileContent, "utf-8");
    } catch {
      // Ignore read-only error on Vercel
    }

    return NextResponse.json({ success: true, slug: cleanSlug }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to save post";
    return NextResponse.json({ error: errorMsg }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

// DELETE a post
export async function DELETE(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");

    if (!slug) {
      return NextResponse.json({ error: "Slug is required" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    // 1. Delete from Supabase posts AND record slug in deleted_posts so bundled .md files never resurrect
    const { error: delErr } = await supabase.from("posts").delete().eq("slug", slug);
    if (delErr) {
      return NextResponse.json({ error: `Supabase delete error: ${delErr.message}` }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    const deleted = await getDeletedSlugs();
    deleted.push(slug);
    await setDeletedSlugs(deleted);

    // 2. Try deleting local file (ignored on Vercel EROFS)
    try {
      const mdPath = path.join(BLOG_DIR, `${slug}.md`);
      const mdxPath = path.join(BLOG_DIR, `${slug}.mdx`);
      if (fs.existsSync(mdPath)) fs.unlinkSync(mdPath);
      if (fs.existsSync(mdxPath)) fs.unlinkSync(mdxPath);
    } catch {
      // ignore read-only error
    }

    return NextResponse.json({ success: true, message: `Deleted ${slug}` }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to delete post";
    return NextResponse.json({ error: errorMsg }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
