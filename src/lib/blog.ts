import fs from "fs";
import path from "path";
import { cache } from "react";
import { supabase } from "@/lib/supabase";

export interface BlogPost {
  slug: string;
  title: string;
  summary: string;
  date: string;
  draft: boolean;
  spineColor: string;
  relatedHackathon?: string;
  content: string;
}

const BLOG_DIR = path.join(process.cwd(), "content", "blog");

function parseFrontmatter(fileContent: string): { frontmatter: Record<string, string | boolean>; content: string } {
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

export function getLocalPosts(): BlogPost[] {
  try {
    if (!fs.existsSync(BLOG_DIR)) {
      return [];
    }

    const files = fs.readdirSync(BLOG_DIR).filter((file) => file.endsWith(".md") || file.endsWith(".mdx"));

    return files.map((file) => {
      const slug = file.replace(/\.(md|mdx)$/, "");
      const fullPath = path.join(BLOG_DIR, file);
      const fileContent = fs.readFileSync(fullPath, "utf-8");
      const { frontmatter, content } = parseFrontmatter(fileContent);

      return {
        slug,
        title: String(frontmatter.title || slug),
        summary: String(frontmatter.summary || ""),
        date: String(frontmatter.date || ""),
        draft: Boolean(frontmatter.draft),
        spineColor: String(frontmatter.spineColor || "var(--tan)"),
        relatedHackathon: frontmatter.relatedHackathon ? String(frontmatter.relatedHackathon) : undefined,
        content
      };
    });
  } catch {
    return [];
  }
}

export function getLocalPostBySlug(slug: string): BlogPost | null {
  try {
    const mdPath = path.join(BLOG_DIR, `${slug}.md`);
    const mdxPath = path.join(BLOG_DIR, `${slug}.mdx`);
    const fullPath = fs.existsSync(mdPath) ? mdPath : fs.existsSync(mdxPath) ? mdxPath : null;

    if (!fullPath) return null;

    const fileContent = fs.readFileSync(fullPath, "utf-8");
    const { frontmatter, content } = parseFrontmatter(fileContent);

    return {
      slug,
      title: String(frontmatter.title || slug),
      summary: String(frontmatter.summary || ""),
      date: String(frontmatter.date || ""),
      draft: Boolean(frontmatter.draft),
      spineColor: String(frontmatter.spineColor || "var(--tan)"),
      relatedHackathon: frontmatter.relatedHackathon ? String(frontmatter.relatedHackathon) : undefined,
      content
    };
  } catch {
    return null;
  }
}

export const getAllPosts = cache(async (): Promise<BlogPost[]> => {
  const localPosts = getLocalPosts();
  const postMap = new Map<string, BlogPost>();
  let deletedSlugs = new Set<string>();

  try {
    const [postsRes, deletedRes] = await Promise.all([
      supabase.from("posts").select("*").order("date", { ascending: false }),
      supabase.from("site_content").select("data").eq("key", "deleted_posts").maybeSingle()
    ]);

    if (!deletedRes.error && deletedRes.data && Array.isArray(deletedRes.data.data)) {
      deletedSlugs = new Set(deletedRes.data.data.map(String));
    }

    for (const post of localPosts) {
      if (!deletedSlugs.has(post.slug)) {
        postMap.set(post.slug, post);
      }
    }

    if (!postsRes.error && postsRes.data) {
      for (const p of postsRes.data) {
        if (!deletedSlugs.has(p.slug)) {
          postMap.set(p.slug, {
            slug: p.slug,
            title: p.title || p.slug,
            summary: p.summary || "",
            date: p.date || new Date().toISOString().split("T")[0],
            draft: Boolean(p.draft),
            spineColor: p.spine_color || p.spineColor || "var(--tan)",
            relatedHackathon: p.related_hackathon || p.relatedHackathon || undefined,
            content: (p.content || "").trim()
          });
        }
      }
    }
  } catch {
    for (const post of localPosts) {
      postMap.set(post.slug, post);
    }
  }

  const posts = Array.from(postMap.values());
  return posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
});

export const getPostBySlug = cache(async (slug: string): Promise<BlogPost | null> => {
  try {
    const [postRes, deletedRes] = await Promise.all([
      supabase.from("posts").select("*").eq("slug", slug).maybeSingle(),
      supabase.from("site_content").select("data").eq("key", "deleted_posts").maybeSingle()
    ]);

    const deletedSlugs =
      !deletedRes.error && deletedRes.data && Array.isArray(deletedRes.data.data)
        ? new Set(deletedRes.data.data.map(String))
        : new Set<string>();

    if (deletedSlugs.has(slug)) {
      return null;
    }

    if (!postRes.error && postRes.data) {
      const supaPost = postRes.data;
      return {
        slug: supaPost.slug,
        title: supaPost.title || supaPost.slug,
        summary: supaPost.summary || "",
        date: supaPost.date || new Date().toISOString().split("T")[0],
        draft: Boolean(supaPost.draft),
        spineColor: supaPost.spine_color || supaPost.spineColor || "var(--tan)",
        relatedHackathon: supaPost.related_hackathon || supaPost.relatedHackathon || undefined,
        content: (supaPost.content || "").trim()
      };
    }
  } catch {
    // fallback
  }

  return getLocalPostBySlug(slug);
});
