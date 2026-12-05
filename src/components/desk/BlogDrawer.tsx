"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { BlogPost } from "@/lib/blog";
import { supabase } from "@/lib/supabase";

interface BlogDrawerProps {
  posts: BlogPost[];
}

export function BlogDrawer({ posts }: BlogDrawerProps) {
  const [livePosts, setLivePosts] = useState<BlogPost[]>(posts);

  useEffect(() => {
    setLivePosts(posts);
  }, [posts]);

  useEffect(() => {
    let active = true;
    supabase
      .from("posts")
      .select("*")
      .order("date", { ascending: false })
      .then(({ data, error }) => {
        if (!active || error || !data || data.length === 0) return;
        const map = new Map<string, BlogPost>();
        for (const p of posts) {
          map.set(p.slug, p);
        }
        for (const row of data) {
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
        const merged = Array.from(map.values()).sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        setLivePosts(merged);
      });
    return () => {
      active = false;
    };
  }, [posts]);

  return (
    <>
      <p className="lead">Notes on how I build things. Each book on the desk is one post.</p>
      <ol className="shelf">
        {livePosts.map((post) => (
          <li key={post.slug}>
            <Link
              href={`/blog/${post.slug}`}
              className="book"
              style={{ "--spine": post.spineColor } as React.CSSProperties}
            >
              <span className="spine" aria-hidden="true"></span>
              <div>
                <h3>{post.title}</h3>
                <p>{post.summary}</p>
              </div>
              {post.draft && <span className="tagd">Draft</span>}
            </Link>
          </li>
        ))}
      </ol>
      <p className="k">Notes, logs and drafts. New posts appear here as books.</p>
    </>
  );
}
