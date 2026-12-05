"use client";

import React, { useState } from "react";
import type { ProjectItem } from "@/../content/projects";
import type { HackathonArticle } from "@/../content/hackathons";
import type { StackRow } from "@/../content/stack";
import type { AboutData, ContactData, SiteContentKey } from "@/lib/siteContent";

interface SaveFn {
  <K extends SiteContentKey>(key: K, data: unknown, label: string): Promise<boolean>;
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  background: "#080b10",
  border: "1px solid #2d384e",
  borderRadius: 6,
  color: "#f0f6fc",
  fontSize: 16
};

const cardStyle: React.CSSProperties = {
  background: "#131822",
  border: "1px solid #232c3d",
  borderRadius: 12,
  padding: 20
};

/* ========================================================================== */
/* PROJECTS EDITOR                                                            */
/* ========================================================================== */
export function ProjectsEditor({
  items,
  onChange,
  onSave,
  statusMsg
}: {
  items: ProjectItem[];
  onChange: (next: ProjectItem[]) => void;
  onSave: SaveFn;
  statusMsg: string;
}) {
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draft, setDraft] = useState<ProjectItem | null>(null);

  const openNew = () => {
    setEditingIdx(-1);
    setDraft({
      id: `proj-${Date.now()}`,
      kick: "Live · 2026 to present",
      title: "",
      description: "",
      facts: [],
      chips: [],
      links: []
    });
  };

  const openEdit = (idx: number) => {
    setEditingIdx(idx);
    setDraft(JSON.parse(JSON.stringify(items[idx])));
  };

  const saveDraft = async () => {
    if (!draft || !draft.title.trim()) {
      alert("Project title is required");
      return;
    }
    const cleanId = draft.id.trim() || draft.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const itemToSave = { ...draft, id: cleanId };
    const next = editingIdx === -1 ? [...items, itemToSave] : items.map((p, i) => (i === editingIdx ? itemToSave : p));
    onChange(next);
    const ok = await onSave("projects", next, "Projects");
    if (ok) {
      setDraft(null);
      setEditingIdx(null);
    }
  };

  const deleteItem = async (idx: number) => {
    if (!confirm(`Delete project "${items[idx].title}"?`)) return;
    const next = items.filter((_, i) => i !== idx);
    onChange(next);
    await onSave("projects", next, "Projects");
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>Projects (~/projects)</h2>
          <p style={{ fontSize: 12, color: "#8b949e", marginTop: 2 }}>
            Manage your featured builds inside the Laptop terminal.
          </p>
        </div>
        <button
          type="button"
          className="admin-btn"
          onClick={openNew}
          style={{
            padding: "10px 16px",
            background: "#238636",
            color: "#fff",
            border: "none",
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer"
          }}
        >
          + Add Project
        </button>
      </div>

      {statusMsg && (
        <div style={{ padding: "10px 14px", background: "rgba(35,134,54,0.2)", border: "1px solid #238636", borderRadius: 8, color: "#7ee787", fontSize: 13 }}>
          {statusMsg}
        </div>
      )}

      {items.map((proj, idx) => (
        <div key={proj.id} className="admin-post-item" style={{ ...cardStyle, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 4 }}>{proj.kick}</div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: "#f0f6fc" }}>{proj.title}</h3>
            <p style={{ fontSize: 13, color: "#c9d1d9", marginTop: 4 }}>{proj.description}</p>
          </div>
          <div className="admin-post-actions" style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            <button type="button" className="admin-btn" onClick={() => openEdit(idx)} style={{ padding: "8px 14px", background: "#1f2737", border: "1px solid #334057", color: "#f0f6fc", borderRadius: 6, fontSize: 12, cursor: "pointer" }}>
              Edit
            </button>
            <button type="button" className="admin-btn" onClick={() => deleteItem(idx)} style={{ padding: "8px 14px", background: "rgba(224,82,82,0.15)", border: "1px solid #e05252", color: "#ff7b72", borderRadius: 6, fontSize: 12, cursor: "pointer" }}>
              Delete
            </button>
          </div>
        </div>
      ))}

      {draft && (
        <div className="admin-modal-overlay" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.78)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: 16 }}>
          <div className="admin-modal-dialog" style={{ background: "#131822", border: "1px solid #232c3d", borderRadius: 12, width: "100%", maxWidth: 680, maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "14px 20px", borderBottom: "1px solid #1f2737", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "#f0f6fc" }}>{editingIdx === -1 ? "Add Project" : `Edit: ${draft.title}`}</h3>
              <button type="button" onClick={() => setDraft(null)} style={{ background: "none", border: "none", color: "#8b949e", fontSize: 22, cursor: "pointer" }}>✕</button>
            </div>
            <div style={{ padding: 20, overflowY: "auto", display: "grid", gap: 14, flex: 1 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Title *</label>
                <input className="admin-input" style={inputStyle} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. GoFocusGen" />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Kicker / Timeline</label>
                <input className="admin-input" style={inputStyle} value={draft.kick} onChange={(e) => setDraft({ ...draft, kick: e.target.value })} placeholder="Live · 2026 to present" />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Description</label>
                <textarea className="admin-input" rows={3} style={inputStyle} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Key Facts (one per line)</label>
                <textarea className="admin-input" rows={3} style={inputStyle} value={draft.facts.join("\n")} onChange={(e) => setDraft({ ...draft, facts: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Tech Chips (comma separated)</label>
                <input className="admin-input" style={inputStyle} value={draft.chips.join(", ")} onChange={(e) => setDraft({ ...draft, chips: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} placeholder="Next.js, Vercel, Supabase" />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Links (format: Label | URL, one per line)</label>
                <textarea
                  className="admin-input"
                  rows={2}
                  style={inputStyle}
                  value={draft.links.map((l) => `${l.label} | ${l.url}`).join("\n")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      links: e.target.value
                        .split("\n")
                        .map((line) => {
                          const [label, ...rest] = line.split("|");
                          return label && rest.length ? { label: label.trim(), url: rest.join("|").trim() } : null;
                        })
                        .filter((x): x is { label: string; url: string } => Boolean(x))
                    })
                  }
                  placeholder="Live site | https://example.com"
                />
              </div>
            </div>
            <div style={{ padding: "14px 20px", borderTop: "1px solid #1f2737", display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="admin-btn" onClick={() => setDraft(null)} style={{ padding: "8px 16px", background: "#1f2737", color: "#c9d1d9", border: "1px solid #334057", borderRadius: 6, cursor: "pointer" }}>Cancel</button>
              <button type="button" className="admin-btn" onClick={saveDraft} style={{ padding: "8px 20px", background: "#238636", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600, cursor: "pointer" }}>Save Project</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* HACKATHONS EDITOR                                                          */
/* ========================================================================== */
export function HackathonsEditor({
  items,
  onChange,
  onSave,
  statusMsg
}: {
  items: HackathonArticle[];
  onChange: (next: HackathonArticle[]) => void;
  onSave: SaveFn;
  statusMsg: string;
}) {
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draft, setDraft] = useState<HackathonArticle | null>(null);

  const openNew = () => {
    setEditingIdx(-1);
    setDraft({
      id: `hack-${Date.now()}`,
      kick: "Hackathon · 2026",
      title: "",
      description: "",
      chips: [],
      links: []
    });
  };

  const openEdit = (idx: number) => {
    setEditingIdx(idx);
    setDraft(JSON.parse(JSON.stringify(items[idx])));
  };

  const saveDraft = async () => {
    if (!draft || !draft.title.trim()) {
      alert("Hackathon / project title is required");
      return;
    }
    const cleanId = draft.id.trim() || draft.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const itemToSave = { ...draft, id: cleanId };
    const next = editingIdx === -1 ? [...items, itemToSave] : items.map((h, i) => (i === editingIdx ? itemToSave : h));
    onChange(next);
    const ok = await onSave("hackathons", next, "Hackathons");
    if (ok) {
      setDraft(null);
      setEditingIdx(null);
    }
  };

  const deleteItem = async (idx: number) => {
    if (!confirm(`Delete "${items[idx].title}"?`)) return;
    const next = items.filter((_, i) => i !== idx);
    onChange(next);
    await onSave("hackathons", next, "Hackathons");
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>Hackathons (~/hackathons)</h2>
          <p style={{ fontSize: 12, color: "#8b949e", marginTop: 2 }}>
            Add or update hackathon entries, placements, and project links.
          </p>
        </div>
        <button
          type="button"
          className="admin-btn"
          onClick={openNew}
          style={{ padding: "10px 16px", background: "#238636", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
        >
          + Add Hackathon
        </button>
      </div>

      {statusMsg && (
        <div style={{ padding: "10px 14px", background: "rgba(35,134,54,0.2)", border: "1px solid #238636", borderRadius: 8, color: "#7ee787", fontSize: 13 }}>
          {statusMsg}
        </div>
      )}

      {items.map((hack, idx) => (
        <div key={hack.id} className="admin-post-item" style={{ ...cardStyle, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 4 }}>{hack.kick}</div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: "#f0f6fc" }}>{hack.title}</h3>
            {hack.description && <p style={{ fontSize: 13, color: "#c9d1d9", marginTop: 4 }}>{hack.description}</p>}
            {hack.subItems && hack.subItems.length > 0 && (
              <p style={{ fontSize: 12, color: "#58a6ff", marginTop: 4 }}>{hack.subItems.length} sprint sub-items</p>
            )}
          </div>
          <div className="admin-post-actions" style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            <button type="button" className="admin-btn" onClick={() => openEdit(idx)} style={{ padding: "8px 14px", background: "#1f2737", border: "1px solid #334057", color: "#f0f6fc", borderRadius: 6, fontSize: 12, cursor: "pointer" }}>
              Edit
            </button>
            <button type="button" className="admin-btn" onClick={() => deleteItem(idx)} style={{ padding: "8px 14px", background: "rgba(224,82,82,0.15)", border: "1px solid #e05252", color: "#ff7b72", borderRadius: 6, fontSize: 12, cursor: "pointer" }}>
              Delete
            </button>
          </div>
        </div>
      ))}

      {draft && (
        <div className="admin-modal-overlay" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.78)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: 16 }}>
          <div className="admin-modal-dialog" style={{ background: "#131822", border: "1px solid #232c3d", borderRadius: 12, width: "100%", maxWidth: 680, maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "14px 20px", borderBottom: "1px solid #1f2737", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "#f0f6fc" }}>{editingIdx === -1 ? "Add Hackathon" : `Edit: ${draft.title}`}</h3>
              <button type="button" onClick={() => setDraft(null)} style={{ background: "none", border: "none", color: "#8b949e", fontSize: 22, cursor: "pointer" }}>✕</button>
            </div>
            <div style={{ padding: 20, overflowY: "auto", display: "grid", gap: 14, flex: 1 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Title *</label>
                <input className="admin-input" style={inputStyle} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Kicker / Event &amp; Result</label>
                <input className="admin-input" style={inputStyle} value={draft.kick} onChange={(e) => setDraft({ ...draft, kick: e.target.value })} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Description</label>
                <textarea className="admin-input" rows={3} style={inputStyle} value={draft.description || ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Tech Chips (comma separated)</label>
                <input className="admin-input" style={inputStyle} value={(draft.chips || []).join(", ")} onChange={(e) => setDraft({ ...draft, chips: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Links (format: Label | URL, one per line)</label>
                <textarea
                  className="admin-input"
                  rows={2}
                  style={inputStyle}
                  value={(draft.links || []).map((l) => `${l.label} | ${l.url}`).join("\n")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      links: e.target.value
                        .split("\n")
                        .map((line) => {
                          const [label, ...rest] = line.split("|");
                          return label && rest.length ? { label: label.trim(), url: rest.join("|").trim() } : null;
                        })
                        .filter((x): x is { label: string; url: string } => Boolean(x))
                    })
                  }
                  placeholder="Source | https://github.com/..."
                />
              </div>
            </div>
            <div style={{ padding: "14px 20px", borderTop: "1px solid #1f2737", display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="admin-btn" onClick={() => setDraft(null)} style={{ padding: "8px 16px", background: "#1f2737", color: "#c9d1d9", border: "1px solid #334057", borderRadius: 6, cursor: "pointer" }}>Cancel</button>
              <button type="button" className="admin-btn" onClick={saveDraft} style={{ padding: "8px 20px", background: "#238636", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600, cursor: "pointer" }}>Save Hackathon</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* STACK EDITOR                                                               */
/* ========================================================================== */
export function StackEditor({
  items,
  onChange,
  onSave,
  statusMsg
}: {
  items: StackRow[];
  onChange: (next: StackRow[]) => void;
  onSave: SaveFn;
  statusMsg: string;
}) {
  return (
    <div style={{ ...cardStyle, display: "grid", gap: 16 }}>
      <div>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>Tech Stack (~/stack)</h2>
        <p style={{ fontSize: 12, color: "#8b949e", marginTop: 4 }}>
          Update your languages, frameworks, AI systems, tools, and working style.
        </p>
      </div>

      {statusMsg && (
        <div style={{ padding: "10px 14px", background: "rgba(35,134,54,0.2)", border: "1px solid #238636", borderRadius: 8, color: "#7ee787", fontSize: 13 }}>
          {statusMsg}
        </div>
      )}

      {items.map((row, idx) => (
        <div key={idx} style={{ background: "#0c1017", border: "1px solid #242f44", borderRadius: 8, padding: 14, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
            <input
              className="admin-input"
              style={{ ...inputStyle, fontWeight: 700 }}
              value={row.category}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...next[idx], category: e.target.value };
                onChange(next);
              }}
              placeholder="Category name"
            />
            <button
              type="button"
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              style={{ background: "none", border: "none", color: "#ff7b72", fontSize: 18, cursor: "pointer", padding: 6 }}
            >
              ✕
            </button>
          </div>
          {row.paragraph !== undefined && !row.chips ? (
            <textarea
              className="admin-input"
              rows={2}
              style={inputStyle}
              value={row.paragraph || ""}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...next[idx], paragraph: e.target.value };
                onChange(next);
              }}
            />
          ) : (
            <input
              className="admin-input"
              style={inputStyle}
              value={(row.chips || []).join(", ")}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...next[idx], chips: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) };
                onChange(next);
              }}
              placeholder="Comma separated items..."
            />
          )}
        </div>
      ))}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          className="admin-btn"
          onClick={() => onChange([...items, { category: "New Category", chips: [] }])}
          style={{ padding: "10px 16px", background: "#1f2737", border: "1px solid #334057", color: "#f0f6fc", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
        >
          + Add Stack Row
        </button>
        <button
          type="button"
          className="admin-btn"
          onClick={() => onSave("stack", items, "Tech Stack")}
          style={{ padding: "10px 22px", background: "#238636", color: "#fff", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer" }}
        >
          Save Tech Stack
        </button>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* ABOUT & CONTACT EDITOR                                                     */
/* ========================================================================== */
export function AboutContactEditor({
  about,
  contact,
  onAboutChange,
  onContactChange,
  onSave,
  statusMsg
}: {
  about: AboutData;
  contact: ContactData;
  onAboutChange: (next: AboutData) => void;
  onContactChange: (next: ContactData) => void;
  onSave: SaveFn;
  statusMsg: string;
}) {
  return (
    <div style={{ display: "grid", gap: 20 }}>
      {statusMsg && (
        <div style={{ padding: "10px 14px", background: "rgba(35,134,54,0.2)", border: "1px solid #238636", borderRadius: 8, color: "#7ee787", fontSize: 13 }}>
          {statusMsg}
        </div>
      )}

      {/* ABOUT SECTION */}
      <div style={{ ...cardStyle, display: "grid", gap: 14 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>About Me (/about)</h2>
        <div>
          <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Intro Headline</label>
          <textarea className="admin-input" rows={2} style={inputStyle} value={about.lead} onChange={(e) => onAboutChange({ ...about, lead: e.target.value })} />
        </div>
        <div>
          <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Bio Paragraphs (one paragraph per blank line)</label>
          <textarea
            className="admin-input"
            rows={5}
            style={inputStyle}
            value={about.paragraphs.join("\n\n")}
            onChange={(e) => onAboutChange({ ...about, paragraphs: e.target.value.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean) })}
          />
        </div>
        <div>
          <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Meta Lines (one per line)</label>
          <textarea
            className="admin-input"
            rows={3}
            style={inputStyle}
            value={about.meta.join("\n")}
            onChange={(e) => onAboutChange({ ...about, meta: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })}
          />
        </div>
        <div>
          <button
            type="button"
            className="admin-btn"
            onClick={() => onSave("about", about, "About")}
            style={{ padding: "10px 22px", background: "#238636", color: "#fff", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer" }}
          >
            Save About Info
          </button>
        </div>
      </div>

      {/* CONTACT SECTION */}
      <div style={{ ...cardStyle, display: "grid", gap: 14 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>Contact &amp; Links (/contact)</h2>
        <div>
          <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Direct Inquiry Email</label>
          <input className="admin-input" style={inputStyle} value={contact.email} onChange={(e) => onContactChange({ ...contact, email: e.target.value })} />
        </div>
        <div>
          <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Availability Sticky Note</label>
          <textarea className="admin-input" rows={3} style={inputStyle} value={contact.lead} onChange={(e) => onContactChange({ ...contact, lead: e.target.value })} />
        </div>
        <div>
          <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 4 }}>Social &amp; Resume Links (Label | URL | Subtext, one per line)</label>
          <textarea
            className="admin-input"
            rows={4}
            style={inputStyle}
            value={contact.links.map((l) => `${l.label} | ${l.url} | ${l.subtext}`).join("\n")}
            onChange={(e) =>
              onContactChange({
                ...contact,
                links: e.target.value
                  .split("\n")
                  .map((line) => {
                    const parts = line.split("|");
                    if (parts.length < 2) return null;
                    return {
                      label: parts[0].trim(),
                      url: parts[1].trim(),
                      subtext: (parts[2] || "").trim()
                    };
                  })
                  .filter((x): x is { label: string; url: string; subtext: string } => Boolean(x && x.label && x.url))
              })
            }
          />
        </div>
        <div>
          <button
            type="button"
            className="admin-btn"
            onClick={() => onSave("contact", contact, "Contact")}
            style={{ padding: "10px 22px", background: "#238636", color: "#fff", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer" }}
          >
            Save Contact Info
          </button>
        </div>
      </div>
    </div>
  );
}
