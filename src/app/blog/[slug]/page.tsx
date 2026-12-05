import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { getAllPosts, getPostBySlug } from "@/lib/blog";
import { hackathons } from "@/../content/hackathons";

interface BlogPostPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export const dynamicParams = true;
export const revalidate = 0;

export async function generateStaticParams() {
  const posts = await getAllPosts();
  return posts.map((post) => ({
    slug: post.slug
  }));
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    return {
      title: "Post Not Found — SES.Builds"
    };
  }

  return {
    title: `${post.title} — SES.Builds`,
    description: post.summary
  };
}

export const dynamic = "force-dynamic";

function renderInlineMarkdown(text: string) {
  // Parse **bold**, *italic*, `code`, and [link](url)
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      tokens.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      tokens.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      tokens.push(
        <code
          key={key++}
          style={{
            background: "rgba(0,0,0,0.06)",
            padding: "2px 6px",
            borderRadius: 4,
            fontSize: "0.9em",
            fontFamily: "var(--mono)"
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("[")) {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (m) {
        tokens.push(
          <a
            key={key++}
            href={m[2]}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--accent, #e05252)", textDecoration: "underline" }}
          >
            {m[1]}
          </a>
        );
      } else {
        tokens.push(token);
      }
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push(text.slice(lastIdx));
  }

  return tokens.length > 0 ? tokens : text;
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  // Simple clean markdown rendering for lines
  const lines = post.content.trim().split(/\r?\n/);

  return (
    <div style={{ minHeight: "100vh", background: "var(--wall, #f0e8e1)", color: "var(--ink)" }}>
      <header
        className="top"
        style={{
          position: "relative",
          background: "transparent",
          backdropFilter: "none",
          WebkitBackdropFilter: "none",
          border: "none",
          borderBottom: "none",
          boxShadow: "none",
          pointerEvents: "auto"
        }}
      >
        <div className="top-in">
          <Link href="/" className="brand" style={{ textDecoration: "none", color: "inherit" }}>
            SES.Builds
          </Link>
          <nav className="nav" aria-label="Main">
            <Link href="/">Desk</Link>
            <Link href="/blog">Blog</Link>
          </nav>
          <Link href="/#contact" className="pill top-available-pill" style={{ textDecoration: "none", color: "inherit" }}>
            <span className="dot" aria-hidden="true"></span>
            Available for opportunities <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>

      <main style={{ maxWidth: 760, margin: "40px auto", padding: "0 20px" }}>
        <div style={{ marginBottom: 28 }}>
          <Link
            href="/blog"
            className="k"
            style={{
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              marginBottom: 16
            }}
          >
            ← Back to all posts
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            {post.draft && <span className="tagd">Draft</span>}
            {post.date && <span className="k">{post.date}</span>}
          </div>

          <h1 style={{ fontSize: "clamp(2rem, 5vw, 2.8rem)", fontWeight: 700, margin: "8px 0" }}>
            {post.title}
          </h1>

          {post.summary && (
            <p className="lead" style={{ marginTop: 12, fontStyle: "italic" }}>
              {post.summary}
            </p>
          )}

          {post.relatedHackathon && (
            <div
              style={{
                marginTop: 20,
                padding: "16px 20px",
                background: "rgba(0, 0, 0, 0.03)",
                border: "1px solid var(--line)",
                borderRadius: 8,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: "0.75rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--ink-2)",
                    fontWeight: 700,
                    display: "block"
                  }}
                >
                  🏆 Related Hackathon Project
                </span>
                <p style={{ margin: "4px 0 0", fontWeight: 600, fontSize: "1.05rem" }}>
                  {hackathons.find((h) => h.id === post.relatedHackathon)?.title || post.relatedHackathon}
                </p>
              </div>
              <Link
                href="/laptop"
                style={{
                  fontSize: "0.85rem",
                  padding: "7px 14px",
                  background: "var(--ink)",
                  color: "var(--paper)",
                  borderRadius: 6,
                  textDecoration: "none",
                  fontWeight: 600
                }}
              >
                Open in Terminal ↗
              </Link>
            </div>
          )}
        </div>

        <article
          style={{
            borderTop: "1px solid var(--line)",
            paddingTop: 28,
            display: "grid",
            gap: 16,
            fontSize: "1.125rem",
            lineHeight: 1.7
          }}
        >
          {lines.map((line, idx) => {
            const trimmed = line.trim();
            if (!trimmed) return null;
            if (trimmed.startsWith("# ")) {
              return null; // Already rendered in header
            }
            const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
            if (imgMatch) {
              return (
                <figure key={idx} style={{ margin: "12px 0" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgMatch[2]}
                    alt={imgMatch[1] || "Blog image"}
                    style={{
                      width: "100%",
                      maxHeight: 520,
                      objectFit: "cover",
                      borderRadius: 10,
                      border: "1px solid var(--line)"
                    }}
                  />
                  {imgMatch[1] && (
                    <figcaption style={{ fontSize: "0.85rem", color: "var(--ink-2)", marginTop: 6, textAlign: "center" }}>
                      {imgMatch[1]}
                    </figcaption>
                  )}
                </figure>
              );
            }
            if (trimmed.startsWith("### ")) {
              return (
                <h3 key={idx} style={{ fontSize: "1.3rem", marginTop: 14 }}>
                  {renderInlineMarkdown(trimmed.replace(/^###\s+/, ""))}
                </h3>
              );
            }
            if (trimmed.startsWith("## ")) {
              return (
                <h2 key={idx} style={{ fontSize: "1.6rem", marginTop: 20 }}>
                  {renderInlineMarkdown(trimmed.replace(/^##\s+/, ""))}
                </h2>
              );
            }
            if (trimmed.startsWith("> ")) {
              return (
                <blockquote
                  key={idx}
                  style={{
                    margin: "8px 0",
                    paddingLeft: 16,
                    borderLeft: "3px solid var(--accent, #e05252)",
                    color: "var(--ink-2)",
                    fontStyle: "italic"
                  }}
                >
                  {renderInlineMarkdown(trimmed.replace(/^>\s+/, ""))}
                </blockquote>
              );
            }
            if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
              return (
                <li key={idx} style={{ marginLeft: 20 }}>
                  {renderInlineMarkdown(trimmed.slice(2))}
                </li>
              );
            }
            return <p key={idx}>{renderInlineMarkdown(trimmed)}</p>;
          })}
        </article>
      </main>
    </div>
  );
}
