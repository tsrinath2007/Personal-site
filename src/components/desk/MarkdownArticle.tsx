import React from "react";

function renderInlineMarkdown(text: string) {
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

export function MarkdownArticle({ content }: { content: string }) {
  const lines = content.trim().split(/\r?\n/);

  return (
    <article
      style={{
        display: "grid",
        gap: 14,
        fontSize: "1.06rem",
        lineHeight: 1.72
      }}
    >
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith("# ")) {
          return null;
        }
        const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
        if (imgMatch) {
          return (
            <figure key={idx} style={{ margin: "10px 0" }}>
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
            <h3 key={idx} style={{ fontSize: "1.25rem", marginTop: 12 }}>
              {renderInlineMarkdown(trimmed.replace(/^###\s+/, ""))}
            </h3>
          );
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h2 key={idx} style={{ fontSize: "1.5rem", marginTop: 18 }}>
              {renderInlineMarkdown(trimmed.replace(/^##\s+/, ""))}
            </h2>
          );
        }
        if (trimmed.startsWith("> ")) {
          return (
            <blockquote
              key={idx}
              style={{
                margin: "6px 0",
                paddingLeft: 14,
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
  );
}
