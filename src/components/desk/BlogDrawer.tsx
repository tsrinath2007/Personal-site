"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { BlogPost } from "@/lib/blog";
import { supabase } from "@/lib/supabase";
import { MarkdownArticle } from "./MarkdownArticle";
import { useSiteContent } from "@/lib/siteContent";

interface BlogDrawerProps {
  posts: BlogPost[];
}

export function BlogDrawer({ posts }: BlogDrawerProps) {
  const hackathons = useSiteContent("hackathons");
  const [livePosts, setLivePosts] = useState<BlogPost[]>(posts);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  useEffect(() => {
    setLivePosts(posts);
  }, [posts]);

  useEffect(() => {
    let active = true;

    Promise.all([
      supabase.from("posts").select("*").order("date", { ascending: false }),
      supabase.from("site_content").select("data").eq("key", "deleted_posts").maybeSingle()
    ]).then(([postsRes, deletedRes]) => {
      if (!active) return;

      const deletedSet =
        !deletedRes.error && deletedRes.data && Array.isArray(deletedRes.data.data)
          ? new Set(deletedRes.data.data.map(String))
          : new Set<string>();

      const map = new Map<string, BlogPost>();
      for (const p of posts) {
        if (!deletedSet.has(p.slug)) {
          map.set(p.slug, p);
        }
      }

      if (!postsRes.error && postsRes.data) {
        for (const row of postsRes.data) {
          if (!deletedSet.has(row.slug)) {
            map.set(row.slug, {
              slug: row.slug,
              title: row.title || row.slug,
              summary: row.summary || "",
              date: row.date || "",
              draft: Boolean(row.draft),
              spineColor: row.spine_color || row.spineColor || "var(--tan)",
              relatedHackathon: row.related_hackathon || row.relatedHackathon || undefined,
              content: (row.content || "").trim()
            });
          }
        }
      }

      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      setLivePosts(merged);
    });

    return () => {
      active = false;
    };
  }, [posts]);

  const activePost = selectedSlug ? livePosts.find((p) => p.slug === selectedSlug) || null : null;

  if (activePost) {
    return (
      <div style={{ display: "grid", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <button
            type="button"
            className="btn"
            onClick={() => setSelectedSlug(null)}
            style={{ padding: "7px 14px", fontSize: "0.85rem" }}
          >
            ← All posts
          </button>
          <Link
            href={`/blog/${activePost.slug}`}
            className="k"
            style={{ textDecoration: "underline", fontSize: "0.8rem" }}
          >
            Open full page ↗
          </Link>
        </div>

        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            {activePost.draft && <span className="tagd">Draft</span>}
            {activePost.date && <span className="k">{activePost.date}</span>}
          </div>
          <h2 style={{ fontSize: "clamp(1.6rem, 4vw, 2.2rem)", fontWeight: 700, margin: "4px 0 8px" }}>
            {activePost.title}
          </h2>
          {activePost.summary && (
            <p className="lead" style={{ fontStyle: "italic", marginBottom: 6 }}>
              {activePost.summary}
            </p>
          )}
          {activePost.relatedHackathon && (
            <div
              style={{
                marginTop: 12,
                padding: "10px 14px",
                background: "rgba(0, 0, 0, 0.03)",
                border: "1px solid var(--line)",
                borderRadius: 8,
                fontSize: "0.88rem"
              }}
            >
              <strong>🏆 Related Hackathon: </strong>
              {hackathons.find((h) => h.id === activePost.relatedHackathon)?.title || activePost.relatedHackathon}
            </div>
          )}
        </div>

        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 18 }}>
          <MarkdownArticle content={activePost.content} />
        </div>
      </div>
    );
  }

  return (
    <>
      <p className="lead">Notes on how I build things. Each book on the desk is one post.</p>
      <ol className="shelf">
        {livePosts.map((post) => (
          <li key={post.slug}>
            <button
              type="button"
              onClick={() => setSelectedSlug(post.slug)}
              className="book"
              style={{
                "--spine": post.spineColor,
                width: "100%",
                textAlign: "left",
                cursor: "pointer"
              } as React.CSSProperties}
            >
              <span className="spine" aria-hidden="true"></span>
              <div>
                <h3>{post.title}</h3>
                <p>{post.summary}</p>
              </div>
              {post.draft && <span className="tagd">Draft</span>}
            </button>
          </li>
        ))}
      </ol>
      <p className="k">Notes, logs and drafts. New posts appear here as books.</p>
    </>
  );
}
