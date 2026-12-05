"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  DEFAULT_SITE_CONTENT,
  NowData,
  AboutData,
  ContactData,
  SiteContentKey
} from "@/lib/siteContent";
import type { ProjectItem } from "@/../content/projects";
import type { HackathonArticle } from "@/../content/hackathons";
import type { StackRow } from "@/../content/stack";
import {
  ProjectsEditor,
  HackathonsEditor,
  StackEditor,
  AboutContactEditor
} from "./SiteContentEditors";

interface BlogPostItem {
  slug: string;
  title: string;
  summary: string;
  date: string;
  draft: boolean;
  spineColor: string;
  relatedHackathon?: string;
  content: string;
}

interface PhotoItem {
  id: string;
  src?: string;
  alt: string;
  caption: string;
  description?: string;
  location?: string;
  tilt: string;
}

interface DiagnosticsState {
  postsTable: boolean;
  photosTable: boolean;
  siteContentTable: boolean;
  portfolioBucket: boolean;
}

type AdminTab = "blog" | "photos" | "focus" | "now" | "projects" | "hackathons" | "stack" | "about";

const COLOR_PRESETS = [
  { name: "Tan", val: "var(--tan)" },
  { name: "Peach", val: "var(--peach)" },
  { name: "Sage", val: "var(--sage)" },
  { name: "Sky", val: "var(--sky)" },
  { name: "Lavender", val: "var(--lavender)" }
];

const SUPABASE_SETUP_SQL = `-- 1. Create photos table
create table if not exists public.photos (
  id text primary key,
  src text,
  alt text default '',
  caption text default '',
  description text,
  location text,
  tilt text default '0deg',
  created_at timestamp with time zone default timezone('utc'::text, now())
);

-- 2. Create posts table
create table if not exists public.posts (
  slug text primary key,
  title text not null,
  summary text,
  date text,
  draft boolean default false,
  spine_color text default 'var(--tan)',
  related_hackathon text,
  content text,
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

-- 3. Create site_content table (Focus, Where I Am, Projects, Hackathons, Stack, About, Contact)
create table if not exists public.site_content (
  key text primary key,
  data jsonb not null,
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

-- 4. Grant API permissions & Enable Public Access
grant usage on schema public to anon, authenticated;
grant all privileges on table public.photos, public.posts, public.site_content to anon, authenticated;

alter table public.photos enable row level security;
drop policy if exists "Allow all photos" on public.photos;
create policy "Allow all photos" on public.photos for all using (true) with check (true);

alter table public.posts enable row level security;
drop policy if exists "Allow all posts" on public.posts;
create policy "Allow all posts" on public.posts for all using (true) with check (true);

alter table public.site_content enable row level security;
drop policy if exists "Allow all site_content" on public.site_content;
create policy "Allow all site_content" on public.site_content for all using (true) with check (true);

-- 5. Create portfolio storage bucket for direct phone camera uploads
insert into storage.buckets (id, name, public)
values ('portfolio', 'portfolio', true)
on conflict (id) do nothing;

drop policy if exists "Allow public uploads to portfolio" on storage.objects;
create policy "Allow public uploads to portfolio" on storage.objects
  for all using (bucket_id = 'portfolio') with check (bucket_id = 'portfolio');`;

async function compressImageForMobile(file: File): Promise<File | Blob> {
  if (file.size < 350 * 1024 || file.type === "image/gif" || file.type === "image/svg+xml") {
    return file;
  }
  return new Promise((resolve) => {
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => resolve(blob || file),
        "image/jpeg",
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export default function SecretAdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  // Auth inputs
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [authError, setAuthError] = useState<string>("");
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);

  // Active tab
  const [activeTab, setActiveTab] = useState<AdminTab>("blog");

  // Blog state
  const [posts, setPosts] = useState<BlogPostItem[]>([]);
  const [editingPost, setEditingPost] = useState<BlogPostItem | null>(null);
  const [originalSlug, setOriginalSlug] = useState<string | null>(null);
  const [isNewPost, setIsNewPost] = useState<boolean>(false);
  const [editorPreview, setEditorPreview] = useState<boolean>(false);
  const [blogStatusMsg, setBlogStatusMsg] = useState<string>("");
  const [savingPost, setSavingPost] = useState<boolean>(false);

  // Photos state
  const [photosList, setPhotosList] = useState<PhotoItem[]>([]);
  const [editingPhoto, setEditingPhoto] = useState<PhotoItem | null>(null);
  const [isNewPhoto, setIsNewPhoto] = useState<boolean>(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState<string>("");
  const [savingPhoto, setSavingPhoto] = useState<boolean>(false);

  // Upload & Supabase state
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [uploadingBlogImage, setUploadingBlogImage] = useState<boolean>(false);
  const [showSupabaseHelper, setShowSupabaseHelper] = useState<boolean>(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsState | null>(null);
  const [sqlCopied, setSqlCopied] = useState<boolean>(false);

  // All Site Content states (initialized with defaults so tabs are NEVER blank!)
  const [nowData, setNowData] = useState<NowData>(DEFAULT_SITE_CONTENT.now);
  const [projectsList, setProjectsList] = useState<ProjectItem[]>(DEFAULT_SITE_CONTENT.projects);
  const [hackathonsList, setHackathonsList] = useState<HackathonArticle[]>(DEFAULT_SITE_CONTENT.hackathons);
  const [stackList, setStackList] = useState<StackRow[]>(DEFAULT_SITE_CONTENT.stack);
  const [aboutData, setAboutData] = useState<AboutData>(DEFAULT_SITE_CONTENT.about);
  const [contactData, setContactData] = useState<ContactData>(DEFAULT_SITE_CONTENT.contact);

  const [newFocusInput, setNewFocusInput] = useState<string>("");
  const [nowStatusMsg, setNowStatusMsg] = useState<string>("");
  const [contentStatusMsg, setContentStatusMsg] = useState<string>("");

  const handleUnauthorized = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("ses_admin_auth");
    }
    setIsAuthenticated(false);
    setAuthError("Session expired. Please sign in again.");
  }, []);

  // Check initial authentication with generous mobile timeout
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    fetch("/api/admin/auth?t=" + Date.now(), {
      cache: "no-store",
      signal: controller.signal
    })
      .then((res) => {
        clearTimeout(timeout);
        if (res.ok) {
          setIsAuthenticated(true);
          localStorage.setItem("ses_admin_auth", "true");
        } else {
          setIsAuthenticated(false);
          localStorage.removeItem("ses_admin_auth");
        }
      })
      .catch(() => {
        // Fallback only if aborted due to offline/timeout
        const cached = typeof window !== "undefined" && localStorage.getItem("ses_admin_auth") === "true";
        setIsAuthenticated(cached);
      })
      .finally(() => setLoading(false));

    return () => clearTimeout(timeout);
  }, []);

  const fetchPosts = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/blog?t=" + Date.now(), { cache: "no-store" });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts || []);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [handleUnauthorized]);

  const fetchPhotos = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/photos?t=" + Date.now(), { cache: "no-store" });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setPhotosList(data.photos || []);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [handleUnauthorized]);

  const fetchAllContent = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/content?t=" + Date.now(), { cache: "no-store" });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        const payload = await res.json();
        const c = payload.content || {};
        if (c.now) setNowData(c.now);
        if (c.projects) setProjectsList(c.projects);
        if (c.hackathons) setHackathonsList(c.hackathons);
        if (c.stack) setStackList(c.stack);
        if (c.about) setAboutData(c.about);
        if (c.contact) setContactData(c.contact);
        if (payload.diagnostics) setDiagnostics(payload.diagnostics);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchPosts();
      fetchPhotos();
      fetchAllContent();
    }
  }, [isAuthenticated, fetchPosts, fetchPhotos, fetchAllContent]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSubmitting(true);

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ username: username.trim(), password })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setIsAuthenticated(true);
        localStorage.setItem("ses_admin_auth", "true");
      } else {
        setAuthError(data.error || "Authentication failed");
      }
    } catch {
      setAuthError("Failed to reach auth server. Check internet connection.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    localStorage.removeItem("ses_admin_auth");
    await fetch("/api/admin/auth", { method: "DELETE", cache: "no-store" });
    setIsAuthenticated(false);
    setUsername("");
    setPassword("");
  };

  const handleCopySql = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(SUPABASE_SETUP_SQL).then(() => {
        setSqlCopied(true);
        setTimeout(() => setSqlCopied(false), 2500);
      });
    } else {
      alert("Copy the SQL script manually from the Setup box.");
    }
  };

  // Unified site_content saver
  const handleSaveSiteContent = async <K extends SiteContentKey>(
    key: K,
    data: unknown,
    label: string
  ): Promise<boolean> => {
    setContentStatusMsg(`Saving ${label}...`);
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ key, data })
      });
      if (res.status === 401) {
        handleUnauthorized();
        return false;
      }
      const resJson = await res.json().catch(() => ({}));
      if (res.ok && resJson.success) {
        setContentStatusMsg(`${label} saved to Supabase! Changes are live.`);
        setTimeout(() => setContentStatusMsg(""), 3500);
        return true;
      } else {
        alert(resJson.error || `Failed to save ${label}`);
        if (resJson.needsSetup) setShowSupabaseHelper(true);
        setContentStatusMsg("");
        return false;
      }
    } catch {
      alert(`Network error saving ${label}`);
      setContentStatusMsg("");
      return false;
    }
  };

  // Blog handlers
  const openNewPost = () => {
    setIsNewPost(true);
    setOriginalSlug(null);
    setEditingPost({
      title: "",
      slug: "",
      summary: "",
      date: new Date().toISOString().split("T")[0],
      draft: false,
      spineColor: "var(--tan)",
      relatedHackathon: "",
      content: "# New Post\n\nWrite your thoughts here..."
    });
    setEditorPreview(false);
  };

  const openEditPost = (post: BlogPostItem) => {
    setIsNewPost(false);
    setOriginalSlug(post.slug);
    setEditingPost({
      ...post,
      relatedHackathon: post.relatedHackathon || ""
    });
    setEditorPreview(false);
  };

  const handleTitleChange = (newTitle: string) => {
    if (!editingPost) return;
    const generatedSlug = isNewPost
      ? newTitle
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9_-]/g, "-")
          .replace(/-+/g, "-")
      : editingPost.slug;

    setEditingPost({
      ...editingPost,
      title: newTitle,
      slug: isNewPost ? generatedSlug : editingPost.slug
    });
  };

  const handleSavePost = async () => {
    if (!editingPost || !editingPost.title.trim() || !editingPost.slug.trim()) {
      alert("Title and slug are required");
      return;
    }

    setSavingPost(true);
    setBlogStatusMsg("Saving post...");
    try {
      const res = await fetch("/api/admin/blog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          ...editingPost,
          oldSlug: originalSlug
        })
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setBlogStatusMsg("Post saved to Supabase! Live on /blog.");
        setEditingPost(null);
        await fetchPosts();
        setTimeout(() => setBlogStatusMsg(""), 3500);
      } else {
        alert(data.error || "Failed to save post");
        if (String(data.error || "").includes("PGRST205") || String(data.error || "").includes("schema cache")) {
          setShowSupabaseHelper(true);
        }
        setBlogStatusMsg("");
      }
    } catch {
      alert("Network error saving post. Please check your connection.");
      setBlogStatusMsg("");
    } finally {
      setSavingPost(false);
    }
  };

  const handleDeletePost = async (slug: string) => {
    if (!confirm(`Are you sure you want to delete post "${slug}"?`)) return;

    setPosts((prev) => prev.filter((p) => p.slug !== slug));

    try {
      const res = await fetch(`/api/admin/blog?slug=${encodeURIComponent(slug)}&t=${Date.now()}`, {
        method: "DELETE",
        cache: "no-store"
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        await fetchPosts();
      } else {
        alert("Failed to delete post on server");
        await fetchPosts();
      }
    } catch {
      alert("Error deleting post");
      await fetchPosts();
    }
  };

  // Photo handlers
  const openNewPhoto = () => {
    setIsNewPhoto(true);
    const nextId = "ph" + Date.now().toString().slice(-5);
    setEditingPhoto({
      id: nextId,
      src: "",
      alt: "",
      caption: "",
      description: "",
      location: "Gallery",
      tilt: "0deg"
    });
  };

  const openEditPhoto = (photo: PhotoItem) => {
    setIsNewPhoto(false);
    setEditingPhoto({ ...photo });
  };

  const handleSavePhoto = async () => {
    if (!editingPhoto || !editingPhoto.caption.trim()) {
      alert("Caption / Title is required");
      return;
    }

    setSavingPhoto(true);
    setPhotoStatusMsg("Saving photo...");
    const updated = isNewPhoto
      ? [...photosList, editingPhoto]
      : photosList.map((p) => (p.id === editingPhoto.id ? editingPhoto : p));

    setPhotosList(updated);

    try {
      const res = await fetch("/api/admin/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(updated)
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setPhotoStatusMsg("Photo saved to Supabase!");
        setEditingPhoto(null);
        setTimeout(() => setPhotoStatusMsg(""), 3500);
      } else {
        alert(data.error || "Failed to save photo to server");
        if (data.needsSetup) setShowSupabaseHelper(true);
        await fetchPhotos();
        setPhotoStatusMsg("");
      }
    } catch {
      alert("Error saving photo");
      await fetchPhotos();
      setPhotoStatusMsg("");
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleDeletePhoto = async (id: string) => {
    if (!confirm("Are you sure you want to delete this photo?")) return;

    setPhotosList((prev) => prev.filter((p) => p.id !== id));

    try {
      const res = await fetch(`/api/admin/photos?id=${encodeURIComponent(id)}&t=${Date.now()}`, {
        method: "DELETE",
        cache: "no-store"
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) {
        alert("Failed to delete photo on server");
        await fetchPhotos();
      }
    } catch {
      alert("Error deleting photo");
      await fetchPhotos();
    }
  };

  // Compress mobile photo -> Try direct Supabase Storage -> Fallback to /api/admin/upload
  const handleUploadFile = async (file: File): Promise<string | null> => {
    try {
      const compressed = await compressImageForMobile(file);
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const safeExt = ["jpg", "jpeg", "png", "webp", "gif"].includes(ext) ? "jpg" : ext;
      const baseName = file.name.replace(/\.[^/.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_");
      const uniqueName = `${Date.now()}_${baseName}.${safeExt}`;

      // 1. Try direct browser upload to Supabase Storage `portfolio` bucket (bypasses Vercel 4.5MB limit completely!)
      try {
        const { data: upData, error: upErr } = await supabase.storage
          .from("portfolio")
          .upload(`uploads/${uniqueName}`, compressed, {
            contentType: compressed instanceof File ? compressed.type : "image/jpeg",
            upsert: true
          });

        if (!upErr && upData) {
          const { data: urlData } = supabase.storage
            .from("portfolio")
            .getPublicUrl(`uploads/${uniqueName}`);
          if (urlData?.publicUrl) {
            return urlData.publicUrl;
          }
        }
      } catch {
        // Fallback to server route
      }

      // 2. Fallback to /api/admin/upload (with compressed <300KB file so Vercel never gives 413!)
      const uploadFile =
        compressed instanceof File
          ? compressed
          : new File([compressed], uniqueName, { type: "image/jpeg" });

      const formData = new FormData();
      formData.append("file", uploadFile);

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData
      });
      if (res.status === 401) {
        handleUnauthorized();
        return null;
      }
      if (!res.ok) {
        const text = await res.text();
        let errMsg = `Upload failed (${res.status})`;
        try {
          const parsed = JSON.parse(text);
          if (parsed.error) errMsg = parsed.error;
        } catch {
          if (res.status === 413) errMsg = "Image too large. Please pick a smaller image.";
        }
        throw new Error(errMsg);
      }
      const data = await res.json();
      return data.url;
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to upload image from phone");
      return null;
    }
  };

  const handlePhotoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingPhoto) return;
    setUploadingPhoto(true);
    try {
      const url = await handleUploadFile(file);
      if (url) {
        const cleanName = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
        setEditingPhoto((prev) =>
          prev
            ? {
                ...prev,
                src: url,
                caption: prev.caption || cleanName,
                alt: prev.alt || cleanName
              }
            : null
        );
      }
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleBlogImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingPost) return;
    setUploadingBlogImage(true);
    try {
      const url = await handleUploadFile(file);
      if (url) {
        const cleanName = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
        const markdownImg = `\n\n![${cleanName}](${url})\n\n`;
        setEditingPost((prev) =>
          prev
            ? {
                ...prev,
                content: (prev.content || "") + markdownImg
              }
            : null
        );
      }
    } finally {
      setUploadingBlogImage(false);
      e.target.value = "";
    }
  };

  // Focus & Now handlers
  const handleAddFocusItem = () => {
    if (!newFocusInput.trim()) return;
    setNowData({
      ...nowData,
      focus: {
        ...nowData.focus,
        items: [...nowData.focus.items, newFocusInput.trim()]
      }
    });
    setNewFocusInput("");
  };

  const handleRemoveFocusItem = (idx: number) => {
    setNowData({
      ...nowData,
      focus: {
        ...nowData.focus,
        items: nowData.focus.items.filter((_, i) => i !== idx)
      }
    });
  };

  const handleUpdateFocusItem = (idx: number, val: string) => {
    const items = [...nowData.focus.items];
    items[idx] = val;
    setNowData({
      ...nowData,
      focus: {
        ...nowData.focus,
        items
      }
    });
  };

  const handleSaveNow = async () => {
    setNowStatusMsg("Saving to Supabase...");
    try {
      const res = await fetch("/api/admin/now", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(nowData)
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setNowStatusMsg("Saved to Supabase! Updates are live.");
        setTimeout(() => setNowStatusMsg(""), 3500);
      } else {
        alert(data.error || "Failed to update data");
        if (data.needsSetup) setShowSupabaseHelper(true);
        setNowStatusMsg("");
      }
    } catch {
      alert("Network error updating data");
      setNowStatusMsg("");
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeContent: "center", background: "#0e1117", color: "#e6edf3", fontFamily: "var(--mono)" }}>
        Loading CMS portal...
      </div>
    );
  }

  // LOGIN SCREEN
  if (!isAuthenticated) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "radial-gradient(ellipse at 50% 20%, #171d2b 0%, #0b0e14 100%)",
          color: "#e6edf3",
          fontFamily: "var(--mono)",
          padding: 20
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 420,
            background: "#131822",
            border: "1px solid #232c3d",
            borderRadius: 14,
            padding: 28,
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.6)"
          }}
        >
          <div style={{ marginBottom: 24, textAlign: "center" }}>
            <span
              style={{
                display: "inline-block",
                padding: "4px 10px",
                background: "#080b10",
                border: "1px solid #293449",
                borderRadius: 6,
                fontSize: 12,
                color: "#e05252",
                fontWeight: 600,
                letterSpacing: "0.08em"
              }}
            >
              &gt;_ SES ADMIN ACCESS
            </span>
            <h1 style={{ fontSize: 20, marginTop: 12, fontWeight: 700, color: "#f0f6fc" }}>
              Control Dashboard
            </h1>
            <p style={{ fontSize: 13, color: "#8b949e", marginTop: 4 }}>
              Manage everything from phone or desktop
            </p>
          </div>

          <form onSubmit={handleLogin} style={{ display: "grid", gap: 16 }}>
            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 6, color: "#8b949e" }}>
                Username
              </label>
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="myselfses"
                required
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  background: "#080b10",
                  border: "1px solid #2d384e",
                  borderRadius: 8,
                  color: "#f0f6fc",
                  fontSize: 16,
                  outline: "none"
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 6, color: "#8b949e" }}>
                Password
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  background: "#080b10",
                  border: "1px solid #2d384e",
                  borderRadius: 8,
                  color: "#f0f6fc",
                  fontSize: 16,
                  outline: "none"
                }}
              />
            </div>

            {authError && (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(224, 82, 82, 0.15)",
                  border: "1px solid #e05252",
                  borderRadius: 6,
                  color: "#ff7b72",
                  fontSize: 12
                }}
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              style={{
                marginTop: 8,
                padding: "13px 16px",
                minHeight: 46,
                background: "#e05252",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                fontSize: 15,
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              {authSubmitting ? "Authenticating..." : "Authenticate ↵"}
            </button>
          </form>

          <div style={{ marginTop: 24, textAlign: "center" }}>
            <Link href="/" style={{ color: "#8b949e", fontSize: 12, textDecoration: "underline" }}>
              ← Return to public portfolio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const allCloudReady =
    diagnostics &&
    diagnostics.postsTable &&
    diagnostics.photosTable &&
    diagnostics.siteContentTable &&
    diagnostics.portfolioBucket;

  // AUTHENTICATED ADMIN DASHBOARD
  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0a0e16",
        color: "#e6edf3",
        fontFamily: "var(--mono)",
        paddingBottom: 80
      }}
    >
      <style>{`
        @media (max-width: 768px) {
          .admin-header {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 12px !important;
            padding: 12px 14px !important;
          }
          .admin-header-actions {
            width: 100% !important;
            justify-content: space-between !important;
            flex-wrap: wrap !important;
            gap: 8px !important;
          }
          .admin-tabs {
            overflow-x: auto !important;
            white-space: nowrap !important;
            -webkit-overflow-scrolling: touch !important;
            padding-bottom: 10px !important;
            margin-bottom: 18px !important;
            display: flex !important;
            scrollbar-width: none !important;
            gap: 8px !important;
          }
          .admin-tabs::-webkit-scrollbar {
            display: none !important;
          }
          .admin-tabs button {
            flex-shrink: 0 !important;
            min-height: 42px !important;
          }
          .admin-container {
            padding: 0 12px !important;
            margin-top: 16px !important;
          }
          .admin-modal-overlay {
            padding: 0 !important;
            align-items: flex-end !important;
          }
          .admin-modal-dialog {
            width: 100% !important;
            max-width: 100% !important;
            height: 94dvh !important;
            max-height: 94dvh !important;
            border-radius: 16px 16px 0 0 !important;
          }
          .admin-post-item {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 14px !important;
          }
          .admin-post-item > div:first-child {
            max-width: 100% !important;
          }
          .admin-post-actions {
            width: 100% !important;
            justify-content: flex-start !important;
            flex-wrap: wrap !important;
          }
          .admin-two-col,
          .admin-field-row {
            grid-template-columns: 1fr !important;
          }
          .admin-photos-grid {
            grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)) !important;
            gap: 10px !important;
          }
          .admin-photo-card {
            padding: 10px !important;
          }
          .admin-input {
            font-size: 16px !important;
          }
          .admin-btn {
            min-height: 44px !important;
            touch-action: manipulation !important;
          }
        }
      `}</style>

      {/* Top Header */}
      <header
        className="admin-header"
        style={{
          borderBottom: "1px solid #1f2737",
          background: "#0f1420",
          padding: "14px 28px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span
            style={{
              padding: "4px 8px",
              background: "#080b10",
              border: "1px solid #293449",
              borderRadius: 6,
              fontSize: 12,
              color: "#e05252",
              fontWeight: 700
            }}
          >
            &gt;_ SES // CMS
          </span>
          <span style={{ fontSize: 13, color: "#8b949e" }}>Full Site Admin</span>
        </div>

        <div className="admin-header-actions" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="admin-btn"
            onClick={() => setShowSupabaseHelper(true)}
            style={{
              padding: "6px 12px",
              background: allCloudReady ? "rgba(63, 207, 142, 0.15)" : "rgba(210, 153, 34, 0.18)",
              border: `1px solid ${allCloudReady ? "#3ecf8e" : "#d29922"}`,
              borderRadius: 6,
              fontSize: 11,
              color: allCloudReady ? "#3ecf8e" : "#f2cc60",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              cursor: "pointer"
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: allCloudReady ? "#3ecf8e" : "#f2cc60"
              }}
            />
            {allCloudReady ? "⚡ Supabase Ready" : "⚠️ Setup Supabase SQL"}
          </button>
          <Link
            href="/"
            target="_blank"
            className="admin-btn"
            style={{
              fontSize: 12,
              color: "#58a6ff",
              textDecoration: "none",
              padding: "6px 12px",
              borderRadius: 6,
              background: "rgba(88, 166, 255, 0.1)",
              display: "inline-flex",
              alignItems: "center"
            }}
          >
            View Site ↗
          </Link>
          <button
            type="button"
            className="admin-btn"
            onClick={handleLogout}
            style={{
              padding: "6px 12px",
              background: "#1f2737",
              border: "1px solid #334057",
              color: "#c9d1d9",
              borderRadius: 6,
              fontSize: 12,
              cursor: "pointer"
            }}
          >
            Log Out
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="admin-container" style={{ maxWidth: 1040, margin: "24px auto", padding: "0 20px" }}>
        {/* Live Supabase Setup Warning Banner if new project tables aren't created yet */}
        {diagnostics && !allCloudReady && (
          <div
            style={{
              background: "rgba(210, 153, 34, 0.14)",
              border: "1px solid #d29922",
              borderRadius: 10,
              padding: "14px 16px",
              marginBottom: 20,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12
            }}
          >
            <div style={{ fontSize: 12.5, lineHeight: 1.5, color: "#f2cc60", flex: "1 1 260px" }}>
              <strong>⚠️ New Supabase Project Needs 1-Time SQL Setup:</strong>{" "}
              Missing:{" "}
              {[
                !diagnostics.postsTable && "posts",
                !diagnostics.photosTable && "photos",
                !diagnostics.siteContentTable && "site_content",
                !diagnostics.portfolioBucket && "portfolio bucket"
              ]
                .filter(Boolean)
                .join(", ")}
              . Tap Copy SQL &amp; paste it in Supabase SQL Editor.
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="admin-btn"
                onClick={handleCopySql}
                style={{
                  padding: "8px 14px",
                  background: "#d29922",
                  color: "#0b0e14",
                  border: "none",
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer"
                }}
              >
                {sqlCopied ? "✓ Copied SQL!" : "📋 Copy Setup SQL"}
              </button>
              <a
                href="https://supabase.com/dashboard/project/tnuzkvbreqwyfxakrllb/sql"
                target="_blank"
                rel="noreferrer"
                className="admin-btn"
                style={{
                  padding: "8px 14px",
                  background: "#1f2737",
                  color: "#58a6ff",
                  border: "1px solid #334057",
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 600,
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center"
                }}
              >
                Open SQL Editor ↗
              </a>
            </div>
          </div>
        )}

        {/* Tab Switcher */}
        <div
          className="admin-tabs"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            borderBottom: "1px solid #1f2737",
            paddingBottom: 14,
            marginBottom: 24
          }}
        >
          {[
            { id: "blog", label: `✍️ Blogs (${posts.length})` },
            { id: "photos", label: `📷 Photos (${photosList.length})` },
            { id: "focus", label: "🎯 Focus" },
            { id: "now", label: "✈️ Where I Am" },
            { id: "projects", label: `💻 Projects (${projectsList.length})` },
            { id: "hackathons", label: `🏆 Hackathons (${hackathonsList.length})` },
            { id: "stack", label: "🧰 Stack" },
            { id: "about", label: "👤 About & Contact" }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as AdminTab)}
              style={{
                padding: "9px 15px",
                background: activeTab === tab.id ? "#e05252" : "#131822",
                color: "#fff",
                border: "1px solid " + (activeTab === tab.id ? "#e05252" : "#232c3d"),
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ============================================================== */}
        {/* TAB 1: BLOG POSTS */}
        {/* ============================================================== */}
        {activeTab === "blog" && (
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                marginBottom: 20
              }}
            >
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>
                  Published &amp; Draft Blogs
                </h2>
                <p style={{ fontSize: 12, color: "#8b949e", marginTop: 2 }}>
                  Syncs live to Supabase and renders at <code>/blog</code>
                </p>
              </div>
              <button
                type="button"
                className="admin-btn"
                onClick={openNewPost}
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
                + Write New Blog Post
              </button>
            </div>

            {blogStatusMsg && (
              <div
                style={{
                  padding: "10px 14px",
                  background: "rgba(35, 134, 54, 0.2)",
                  border: "1px solid #238636",
                  borderRadius: 8,
                  color: "#7ee787",
                  fontSize: 13,
                  marginBottom: 16
                }}
              >
                {blogStatusMsg}
              </div>
            )}

            <div style={{ display: "grid", gap: 14 }}>
              {posts.map((post) => (
                <div
                  key={post.slug}
                  className="admin-post-item"
                  style={{
                    background: "#131822",
                    border: "1px solid #232c3d",
                    borderRadius: 10,
                    padding: "16px 20px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center"
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          background: post.spineColor
                        }}
                      />
                      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#f0f6fc" }}>
                        {post.title}
                      </h3>
                      {post.draft ? (
                        <span
                          style={{
                            fontSize: 10,
                            padding: "2px 6px",
                            background: "rgba(210, 153, 34, 0.2)",
                            color: "#d29922",
                            border: "1px solid #d29922",
                            borderRadius: 4
                          }}
                        >
                          Draft
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: 10,
                            padding: "2px 6px",
                            background: "rgba(35, 134, 54, 0.2)",
                            color: "#7ee787",
                            border: "1px solid #238636",
                            borderRadius: 4
                          }}
                        >
                          Published
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: 13, color: "#8b949e", marginBottom: 6 }}>
                      {post.summary}
                    </p>
                    <div style={{ fontSize: 11, color: "#6e7681", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 4 }}>
                      <span>Slug: <code>{post.slug}</code></span>
                      <span>·</span>
                      <span>Date: {post.date}</span>
                    </div>
                  </div>

                  <div className="admin-post-actions" style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                    <Link
                      href={`/blog/${post.slug}`}
                      target="_blank"
                      className="admin-btn"
                      style={{
                        padding: "6px 12px",
                        background: "#1f2737",
                        color: "#58a6ff",
                        borderRadius: 6,
                        fontSize: 12,
                        textDecoration: "none",
                        display: "inline-flex",
                        alignItems: "center"
                      }}
                    >
                      Preview ↗
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditPost(post)}
                      className="admin-btn"
                      style={{
                        padding: "6px 12px",
                        background: "#1f2737",
                        border: "1px solid #334057",
                        color: "#f0f6fc",
                        borderRadius: 6,
                        fontSize: 12,
                        cursor: "pointer"
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePost(post.slug)}
                      className="admin-btn"
                      style={{
                        padding: "6px 12px",
                        background: "rgba(224, 82, 82, 0.15)",
                        border: "1px solid #e05252",
                        color: "#ff7b72",
                        borderRadius: 6,
                        fontSize: 12,
                        cursor: "pointer"
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Post Edit Modal */}
            {editingPost && (
              <div
                className="admin-modal-overlay"
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(0, 0, 0, 0.78)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 9999,
                  padding: 20
                }}
              >
                <div
                  className="admin-modal-dialog"
                  style={{
                    background: "#131822",
                    border: "1px solid #232c3d",
                    borderRadius: 12,
                    width: "100%",
                    maxWidth: 780,
                    maxHeight: "90vh",
                    display: "flex",
                    flexDirection: "column",
                    boxShadow: "0 24px 48px rgba(0, 0, 0, 0.7)"
                  }}
                >
                  <div
                    style={{
                      padding: "14px 20px",
                      borderBottom: "1px solid #1f2737",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center"
                    }}
                  >
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: "#f0f6fc" }}>
                      {isNewPost ? "Write New Blog Post" : `Edit: ${editingPost.title}`}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingPost(null)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "#8b949e",
                        fontSize: 22,
                        cursor: "pointer",
                        padding: 4
                      }}
                    >
                      ✕
                    </button>
                  </div>

                  <div style={{ padding: 20, overflowY: "auto", display: "grid", gap: 14, flex: 1 }}>
                    <div>
                      <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                        Post Title
                      </label>
                      <input
                        type="text"
                        className="admin-input"
                        value={editingPost.title}
                        onChange={(e) => handleTitleChange(e.target.value)}
                        placeholder="e.g. How I built GoFocusGen under 48 hours"
                        style={{
                          width: "100%",
                          padding: "10px 14px",
                          background: "#080b10",
                          border: "1px solid #2d384e",
                          borderRadius: 6,
                          color: "#f0f6fc",
                          fontSize: 16
                        }}
                      />
                    </div>

                    <div className="admin-two-col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                      <div>
                        <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                          Slug (URL Path)
                        </label>
                        <input
                          type="text"
                          className="admin-input"
                          value={editingPost.slug}
                          onChange={(e) => setEditingPost({ ...editingPost, slug: e.target.value })}
                          placeholder="e.g. how-i-built-gofocusgen"
                          style={{
                            width: "100%",
                            padding: "8px 12px",
                            background: "#080b10",
                            border: "1px solid #2d384e",
                            borderRadius: 6,
                            color: "#f0f6fc",
                            fontSize: 16
                          }}
                        />
                      </div>

                      <div>
                        <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                          Publish Date
                        </label>
                        <input
                          type="date"
                          className="admin-input"
                          value={editingPost.date}
                          onChange={(e) => setEditingPost({ ...editingPost, date: e.target.value })}
                          style={{
                            width: "100%",
                            padding: "8px 12px",
                            background: "#080b10",
                            border: "1px solid #2d384e",
                            borderRadius: 6,
                            color: "#f0f6fc",
                            fontSize: 16
                          }}
                        />
                      </div>
                    </div>

                    <div className="admin-two-col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, alignItems: "center" }}>
                      <div>
                        <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                          Book Spine Color
                        </label>
                        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                          {COLOR_PRESETS.map((p) => (
                            <button
                              key={p.name}
                              type="button"
                              onClick={() => setEditingPost({ ...editingPost, spineColor: p.val })}
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: "50%",
                                background: p.val,
                                border:
                                  editingPost.spineColor === p.val
                                    ? "2.5px solid #fff"
                                    : "1px solid rgba(255,255,255,0.2)",
                                cursor: "pointer"
                              }}
                              title={p.name}
                            />
                          ))}
                        </div>
                      </div>

                      <div>
                        <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: "#f0f6fc", cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={!editingPost.draft}
                            onChange={(e) =>
                              setEditingPost({ ...editingPost, draft: !e.target.checked })
                            }
                            style={{ width: 18, height: 18 }}
                          />
                          Publish immediately
                        </label>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                        Summary / Short Description
                      </label>
                      <input
                        type="text"
                        className="admin-input"
                        value={editingPost.summary}
                        onChange={(e) => setEditingPost({ ...editingPost, summary: e.target.value })}
                        placeholder="One-line summary shown on the blog list"
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          background: "#080b10",
                          border: "1px solid #2d384e",
                          borderRadius: 6,
                          color: "#f0f6fc",
                          fontSize: 16
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                        Related Hackathon / Project
                      </label>
                      <select
                        className="admin-input"
                        value={editingPost.relatedHackathon || ""}
                        onChange={(e) => setEditingPost({ ...editingPost, relatedHackathon: e.target.value })}
                        style={{
                          width: "100%",
                          padding: "9px 12px",
                          background: "#080b10",
                          border: "1px solid #2d384e",
                          borderRadius: 6,
                          color: "#f0f6fc",
                          fontSize: 16
                        }}
                      >
                        <option value="">None (Independent Blog Post)</option>
                        {hackathonsList.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.title} ({h.kick})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          marginBottom: 8
                        }}
                      >
                        <label style={{ fontSize: 12, color: "#8b949e" }}>Markdown Content</label>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <label
                            className="admin-btn"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "6px 12px",
                              background: "#238636",
                              color: "#fff",
                              borderRadius: 6,
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: uploadingBlogImage ? "wait" : "pointer"
                            }}
                          >
                            📷 {uploadingBlogImage ? "Compressing & Uploading..." : "Add Phone Photo"}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingBlogImage}
                              onChange={handleBlogImageUpload}
                              style={{ display: "none" }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setEditorPreview(!editorPreview)}
                            style={{
                              background: "none",
                              border: "none",
                              color: "#58a6ff",
                              fontSize: 12,
                              cursor: "pointer"
                            }}
                          >
                            {editorPreview ? "← Edit" : "👁️ Preview"}
                          </button>
                        </div>
                      </div>

                      {!editorPreview ? (
                        <textarea
                          rows={12}
                          className="admin-input"
                          value={editingPost.content}
                          onChange={(e) => setEditingPost({ ...editingPost, content: e.target.value })}
                          style={{
                            width: "100%",
                            padding: "12px 14px",
                            background: "#080b10",
                            border: "1px solid #2d384e",
                            borderRadius: 6,
                            color: "#f0f6fc",
                            fontFamily: "var(--mono)",
                            fontSize: 16,
                            lineHeight: 1.6
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            minHeight: 240,
                            padding: "16px 20px",
                            background: "#080b10",
                            border: "1px solid #2d384e",
                            borderRadius: 6,
                            color: "#f0f6fc",
                            lineHeight: 1.7,
                            fontSize: 14,
                            whiteSpace: "pre-wrap"
                          }}
                        >
                          {editingPost.content}
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: "14px 20px max(16px, env(safe-area-inset-bottom, 0px))",
                      borderTop: "1px solid #1f2737",
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: 12
                    }}
                  >
                    <button
                      type="button"
                      className="admin-btn"
                      onClick={() => setEditingPost(null)}
                      style={{
                        padding: "8px 16px",
                        background: "#1f2737",
                        color: "#c9d1d9",
                        border: "1px solid #334057",
                        borderRadius: 6,
                        fontSize: 13,
                        cursor: "pointer"
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="admin-btn"
                      disabled={savingPost}
                      onClick={handleSavePost}
                      style={{
                        padding: "8px 20px",
                        background: "#238636",
                        color: "#fff",
                        border: "none",
                        borderRadius: 6,
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: savingPost ? "wait" : "pointer"
                      }}
                    >
                      {savingPost ? "Saving..." : "Save Post"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: PHOTOS & POLAROIDS */}
        {/* ============================================================== */}
        {activeTab === "photos" && (
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                marginBottom: 20
              }}
            >
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>
                  Polaroid Photos &amp; Positions
                </h2>
                <p style={{ fontSize: 12, color: "#8b949e", marginTop: 2 }}>
                  Upload photos from your phone camera or gallery and set captions &amp; tilt.
                </p>
              </div>
              <button
                type="button"
                className="admin-btn"
                onClick={openNewPhoto}
                style={{
                  padding: "10px 16px",
                  background: "#238636",
                  color: "#fff",
                  border: "none",
                  borderRadius: 6,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                + Add Photo
              </button>
            </div>

            {photoStatusMsg && (
              <div
                style={{
                  padding: "10px 14px",
                  background: "rgba(56, 139, 253, 0.15)",
                  border: "1px solid #388bfd",
                  borderRadius: 6,
                  color: "#58a6ff",
                  fontSize: 13,
                  marginBottom: 16
                }}
              >
                {photoStatusMsg}
              </div>
            )}

            <div className="admin-photos-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
              {photosList.map((photo) => (
                <div
                  key={photo.id}
                  className="admin-photo-card"
                  style={{
                    background: "#131822",
                    border: "1px solid #232c3d",
                    borderRadius: 10,
                    padding: 16,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between"
                  }}
                >
                  <div>
                    <div
                      style={{
                        background: "#fff",
                        color: "#1a1a1a",
                        padding: "10px 10px 14px",
                        borderRadius: 4,
                        boxShadow: "0 6px 14px rgba(0,0,0,0.4)",
                        marginBottom: 14,
                        transform: `rotate(${photo.tilt || "0deg"})`
                      }}
                    >
                      <div
                        style={{
                          width: "100%",
                          height: 140,
                          background: photo.src ? `url(${photo.src}) center/cover no-repeat` : "#e2ded7",
                          borderRadius: 2,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#888",
                          fontSize: 12
                        }}
                      >
                        {!photo.src && <span>📷 No image</span>}
                      </div>
                      <div
                        style={{
                          marginTop: 8,
                          fontFamily: "var(--font-caveat, cursive), cursive",
                          fontSize: 17,
                          fontWeight: 700,
                          textAlign: "center",
                          color: "#222"
                        }}
                      >
                        {photo.caption || "Untitled"}
                      </div>
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                      <span
                        style={{
                          fontSize: 11,
                          padding: "3px 8px",
                          borderRadius: 4,
                          fontWeight: 600,
                          background: "rgba(163, 113, 247, 0.2)",
                          color: "#d2a8ff",
                          border: "1px solid #8957e5"
                        }}
                      >
                        📌 {photo.location || "Gallery"}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                    <button
                      type="button"
                      className="admin-btn"
                      onClick={() => openEditPhoto(photo)}
                      style={{
                        flex: 1,
                        padding: "6px 12px",
                        background: "#1f2737",
                        border: "1px solid #334057",
                        color: "#f0f6fc",
                        borderRadius: 6,
                        fontSize: 12,
                        cursor: "pointer"
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="admin-btn"
                      onClick={() => handleDeletePhoto(photo.id)}
                      style={{
                        padding: "6px 12px",
                        background: "rgba(224, 82, 82, 0.15)",
                        border: "1px solid #e05252",
                        color: "#ff7b72",
                        borderRadius: 6,
                        fontSize: 12,
                        cursor: "pointer"
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {editingPhoto && (
              <div
                className="admin-modal-overlay"
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(0, 0, 0, 0.78)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 9999,
                  padding: 20
                }}
              >
                <div
                  className="admin-modal-dialog"
                  style={{
                    background: "#131822",
                    border: "1px solid #232c3d",
                    borderRadius: 12,
                    width: "100%",
                    maxWidth: 680,
                    maxHeight: "92vh",
                    display: "flex",
                    flexDirection: "column"
                  }}
                >
                  <div
                    style={{
                      padding: "14px 20px",
                      borderBottom: "1px solid #1f2737",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center"
                    }}
                  >
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: "#f0f6fc" }}>
                      {isNewPhoto ? "Add New Polaroid Photo" : `Edit Polaroid: ${editingPhoto.caption}`}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingPhoto(null)}
                      style={{ background: "none", border: "none", color: "#8b949e", fontSize: 22, cursor: "pointer", padding: 4 }}
                    >
                      ✕
                    </button>
                  </div>

                  <div style={{ padding: 20, overflowY: "auto", display: "grid", gap: 14, flex: 1 }}>
                    <div style={{ background: "#080b10", padding: 14, borderRadius: 8, border: "1px solid #232c3d", textAlign: "center" }}>
                      <div
                        style={{
                          display: "inline-block",
                          background: "#fff",
                          color: "#1a1a1a",
                          padding: "10px 10px 16px",
                          borderRadius: 4,
                          width: 190,
                          transform: `rotate(${editingPhoto.tilt || "0deg"})`
                        }}
                      >
                        <div
                          style={{
                            width: "100%",
                            height: 130,
                            background: editingPhoto.src ? `url(${editingPhoto.src}) center/cover no-repeat` : "#e2ded7",
                            borderRadius: 2,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#888",
                            fontSize: 11
                          }}
                        >
                          {!editingPhoto.src && <span>No image chosen</span>}
                        </div>
                        <div style={{ marginTop: 8, fontFamily: "var(--font-caveat, cursive), cursive", fontSize: 17, fontWeight: 700, color: "#222" }}>
                          {editingPhoto.caption || "Caption preview"}
                        </div>
                      </div>
                    </div>

                    <div style={{ background: "#0c1017", border: "1px dashed #30363d", borderRadius: 8, padding: 14 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: "#f0f6fc", display: "block", marginBottom: 6 }}>
                        📱 Add Picture from Phone or Camera
                      </span>
                      <p style={{ fontSize: 12, color: "#8b949e", marginBottom: 10 }}>
                        Automatically optimizes large phone photos &amp; uploads straight to Supabase.
                      </p>
                      <label
                        className="admin-btn"
                        style={{
                          display: "inline-flex",
                          width: "100%",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 8,
                          padding: "12px 16px",
                          background: "#238636",
                          color: "#fff",
                          borderRadius: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: uploadingPhoto ? "wait" : "pointer"
                        }}
                      >
                        📷 {uploadingPhoto ? "Compressing & Uploading..." : "Take Photo / Choose from Phone"}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingPhoto}
                          onChange={handlePhotoFileUpload}
                          style={{ display: "none" }}
                        />
                      </label>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                        Photo Caption / Title *
                      </label>
                      <input
                        type="text"
                        className="admin-input"
                        value={editingPhoto.caption}
                        onChange={(e) => setEditingPhoto({ ...editingPhoto, caption: e.target.value })}
                        placeholder="e.g. Somewhere in the hills"
                        style={{
                          width: "100%",
                          padding: "10px 14px",
                          background: "#080b10",
                          border: "1px solid #2d384e",
                          borderRadius: 6,
                          color: "#f0f6fc",
                          fontSize: 16
                        }}
                      />
                    </div>

                    <div className="admin-two-col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                      <div>
                        <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>Location</label>
                        <select
                          className="admin-input"
                          value={editingPhoto.location || "Gallery"}
                          onChange={(e) => setEditingPhoto({ ...editingPhoto, location: e.target.value })}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            background: "#080b10",
                            border: "1px solid #2d384e",
                            borderRadius: 6,
                            color: "#f0f6fc",
                            fontSize: 16
                          }}
                        >
                          <option value="Pinned on Wall">📌 Pinned on Wall</option>
                          <option value="Pinned on Desk">📌 Pinned on Desk</option>
                          <option value="Gallery">🖼️ Gallery</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>Tilt Angle</label>
                        <input
                          type="text"
                          className="admin-input"
                          value={editingPhoto.tilt || "0deg"}
                          onChange={(e) => setEditingPhoto({ ...editingPhoto, tilt: e.target.value })}
                          style={{
                            width: "100%",
                            padding: "8px 12px",
                            background: "#080b10",
                            border: "1px solid #2d384e",
                            borderRadius: 6,
                            color: "#f0f6fc",
                            fontSize: 16
                          }}
                        />
                        <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                          {["-3deg", "-1.5deg", "0deg", "1.5deg", "3deg"].map((ang) => (
                            <button
                              key={ang}
                              type="button"
                              onClick={() => setEditingPhoto({ ...editingPhoto, tilt: ang })}
                              style={{
                                padding: "4px 8px",
                                background: editingPhoto.tilt === ang ? "#e05252" : "#1f2737",
                                color: "#fff",
                                border: "none",
                                borderRadius: 4,
                                fontSize: 11,
                                cursor: "pointer"
                              }}
                            >
                              {ang}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                        Image Source URL
                      </label>
                      <input
                        type="text"
                        className="admin-input"
                        value={editingPhoto.src || ""}
                        onChange={(e) => setEditingPhoto({ ...editingPhoto, src: e.target.value })}
                        placeholder="Auto-filled on upload, or paste URL"
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          background: "#080b10",
                          border: "1px solid #2d384e",
                          borderRadius: 6,
                          color: "#f0f6fc",
                          fontSize: 16
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                        Description / Story
                      </label>
                      <textarea
                        rows={2}
                        className="admin-input"
                        value={editingPhoto.description || ""}
                        onChange={(e) => setEditingPhoto({ ...editingPhoto, description: e.target.value })}
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          background: "#080b10",
                          border: "1px solid #2d384e",
                          borderRadius: 6,
                          color: "#f0f6fc",
                          fontSize: 16
                        }}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      padding: "14px 20px max(16px, env(safe-area-inset-bottom, 0px))",
                      borderTop: "1px solid #1f2737",
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: 12
                    }}
                  >
                    <button
                      type="button"
                      className="admin-btn"
                      onClick={() => setEditingPhoto(null)}
                      style={{
                        padding: "8px 16px",
                        background: "#1f2737",
                        border: "1px solid #334057",
                        color: "#c9d1d9",
                        borderRadius: 6,
                        fontSize: 13,
                        cursor: "pointer"
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="admin-btn"
                      disabled={savingPhoto}
                      onClick={handleSavePhoto}
                      style={{
                        padding: "8px 20px",
                        background: "#238636",
                        color: "#fff",
                        border: "none",
                        borderRadius: 6,
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: savingPhoto ? "wait" : "pointer"
                      }}
                    >
                      {savingPhoto ? "Saving..." : "Save Polaroid"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: CURRENT FOCUS */}
        {/* ============================================================== */}
        {activeTab === "focus" && (
          <div style={{ background: "#131822", border: "1px solid #232c3d", borderRadius: 12, padding: 20 }}>
            <div style={{ marginBottom: 16 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>
                What I Am Currently Focused On
              </h2>
              <p style={{ fontSize: 12.5, color: "#8b949e", marginTop: 4 }}>
                Updates the Coffee Mug &amp; Sticky Note popups and the checklist inside Now.
              </p>
            </div>

            {nowStatusMsg && (
              <div style={{ padding: "10px 14px", background: "rgba(35, 134, 54, 0.2)", border: "1px solid #238636", borderRadius: 8, color: "#7ee787", fontSize: 13, marginBottom: 16 }}>
                {nowStatusMsg}
              </div>
            )}

            <div style={{ display: "grid", gap: 10, marginBottom: 18 }}>
              {nowData.focus.items.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    background: "#080b10",
                    border: "1px solid #242f44",
                    borderRadius: 8,
                    padding: "8px 12px"
                  }}
                >
                  <span style={{ color: "#e05252", fontWeight: 700, fontSize: 13 }}>[{idx + 1}]</span>
                  <input
                    type="text"
                    className="admin-input"
                    value={item}
                    onChange={(e) => handleUpdateFocusItem(idx, e.target.value)}
                    style={{
                      flex: 1,
                      background: "transparent",
                      border: "none",
                      color: "#f0f6fc",
                      fontSize: 16,
                      outline: "none"
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveFocusItem(idx)}
                    style={{ background: "none", border: "none", color: "#ff7b72", cursor: "pointer", fontSize: 18, padding: 6 }}
                    title="Remove item"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
              <input
                type="text"
                className="admin-input"
                placeholder="Add new focus item..."
                value={newFocusInput}
                onChange={(e) => setNewFocusInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddFocusItem();
                  }
                }}
                style={{
                  flex: "1 1 200px",
                  padding: "10px 14px",
                  background: "#080b10",
                  border: "1px solid #2d384e",
                  borderRadius: 8,
                  color: "#f0f6fc",
                  fontSize: 16
                }}
              />
              <button
                type="button"
                className="admin-btn"
                onClick={handleAddFocusItem}
                style={{
                  padding: "10px 18px",
                  background: "#1f2737",
                  border: "1px solid #334057",
                  color: "#f0f6fc",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                + Add Item
              </button>
            </div>

            <button
              type="button"
              className="admin-btn"
              onClick={handleSaveNow}
              style={{
                padding: "11px 24px",
                background: "#238636",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              Save Current Focus
            </button>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 4: WHERE I AM (BOARDING PASS) */}
        {/* ============================================================== */}
        {activeTab === "now" && (
          <div style={{ background: "#131822", border: "1px solid #232c3d", borderRadius: 12, padding: 20 }}>
            <div style={{ marginBottom: 18 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f0f6fc" }}>
                Where I Am (Boarding Pass &amp; Status)
              </h2>
              <p style={{ fontSize: 12.5, color: "#8b949e", marginTop: 4 }}>
                Updates your Boarding Pass on the desk and the <code>/now</code> page.
              </p>
            </div>

            {nowStatusMsg && (
              <div style={{ padding: "10px 14px", background: "rgba(35, 134, 54, 0.2)", border: "1px solid #238636", borderRadius: 8, color: "#7ee787", fontSize: 13, marginBottom: 16 }}>
                {nowStatusMsg}
              </div>
            )}

            <div
              className="admin-two-col"
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 16,
                marginBottom: 20,
                padding: 14,
                background: "#080b10",
                border: "1px solid #242f44",
                borderRadius: 8
              }}
            >
              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                  Origin Code &amp; City
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="text"
                    className="admin-input"
                    value={nowData.origin.code}
                    onChange={(e) => setNowData({ ...nowData, origin: { ...nowData.origin, code: e.target.value } })}
                    placeholder="BLR"
                    style={{ width: 84, padding: "8px 10px", background: "#131822", border: "1px solid #2d384e", borderRadius: 6, color: "#f0f6fc", fontSize: 16, fontWeight: 700 }}
                  />
                  <input
                    type="text"
                    className="admin-input"
                    value={nowData.origin.city}
                    onChange={(e) => setNowData({ ...nowData, origin: { ...nowData.origin, city: e.target.value } })}
                    placeholder="Bengaluru"
                    style={{ flex: 1, minWidth: 0, padding: "8px 12px", background: "#131822", border: "1px solid #2d384e", borderRadius: 6, color: "#f0f6fc", fontSize: 16 }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, color: "#8b949e", marginBottom: 6 }}>
                  Destination Code &amp; City
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="text"
                    className="admin-input"
                    value={nowData.destination.code}
                    onChange={(e) => setNowData({ ...nowData, destination: { ...nowData.destination, code: e.target.value } })}
                    placeholder="?"
                    style={{ width: 84, padding: "8px 10px", background: "#131822", border: "1px solid #2d384e", borderRadius: 6, color: "#f0f6fc", fontSize: 16, fontWeight: 700 }}
                  />
                  <input
                    type="text"
                    className="admin-input"
                    value={nowData.destination.city}
                    onChange={(e) => setNowData({ ...nowData, destination: { ...nowData.destination, city: e.target.value } })}
                    placeholder="Destination"
                    style={{ flex: 1, minWidth: 0, padding: "8px 12px", background: "#131822", border: "1px solid #2d384e", borderRadius: 6, color: "#f0f6fc", fontSize: 16 }}
                  />
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gap: 12, marginBottom: 20 }}>
              <h3 style={{ fontSize: 13, color: "#8b949e", fontWeight: 600 }}>
                Passenger Information Fields
              </h3>
              {nowData.fields.map((f, idx) => (
                <div
                  key={idx}
                  className="admin-field-row"
                  style={{ display: "grid", gridTemplateColumns: "180px 1fr", gap: 10, alignItems: "center" }}
                >
                  <input
                    type="text"
                    className="admin-input"
                    value={f.label}
                    onChange={(e) => {
                      const fields = [...nowData.fields];
                      fields[idx] = { ...fields[idx], label: e.target.value };
                      setNowData({ ...nowData, fields });
                    }}
                    style={{ padding: "8px 12px", background: "#080b10", border: "1px solid #242f44", borderRadius: 6, color: "#8b949e", fontSize: 16 }}
                  />
                  <input
                    type="text"
                    className="admin-input"
                    value={f.value}
                    onChange={(e) => {
                      const fields = [...nowData.fields];
                      fields[idx] = { ...fields[idx], value: e.target.value };
                      setNowData({ ...nowData, fields });
                    }}
                    style={{ padding: "8px 12px", background: "#080b10", border: "1px solid #242f44", borderRadius: 6, color: "#f0f6fc", fontSize: 16 }}
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              className="admin-btn"
              onClick={handleSaveNow}
              style={{ padding: "11px 24px", background: "#238636", color: "#fff", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer" }}
            >
              Save Boarding Pass
            </button>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 5: PROJECTS                                                */}
        {/* ============================================================== */}
        {activeTab === "projects" && (
          <ProjectsEditor
            items={projectsList}
            onChange={setProjectsList}
            onSave={handleSaveSiteContent}
            statusMsg={contentStatusMsg}
          />
        )}

        {/* ============================================================== */}
        {/* TAB 6: HACKATHONS                                              */}
        {/* ============================================================== */}
        {activeTab === "hackathons" && (
          <HackathonsEditor
            items={hackathonsList}
            onChange={setHackathonsList}
            onSave={handleSaveSiteContent}
            statusMsg={contentStatusMsg}
          />
        )}

        {/* ============================================================== */}
        {/* TAB 7: TECH STACK                                              */}
        {/* ============================================================== */}
        {activeTab === "stack" && (
          <StackEditor
            items={stackList}
            onChange={setStackList}
            onSave={handleSaveSiteContent}
            statusMsg={contentStatusMsg}
          />
        )}

        {/* ============================================================== */}
        {/* TAB 8: ABOUT & CONTACT                                         */}
        {/* ============================================================== */}
        {activeTab === "about" && (
          <AboutContactEditor
            about={aboutData}
            contact={contactData}
            onAboutChange={setAboutData}
            onContactChange={setContactData}
            onSave={handleSaveSiteContent}
            statusMsg={contentStatusMsg}
          />
        )}

        {/* Supabase Helper Modal */}
        {showSupabaseHelper && (
          <div
            className="admin-modal-overlay"
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0, 0, 0, 0.78)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: 20
            }}
          >
            <div
              className="admin-modal-dialog"
              style={{
                background: "#131822",
                border: "1px solid #232c3d",
                borderRadius: 12,
                width: "100%",
                maxWidth: 680,
                maxHeight: "90vh",
                display: "flex",
                flexDirection: "column"
              }}
            >
              <div style={{ padding: "14px 20px", borderBottom: "1px solid #1f2737", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: "#3ecf8e" }}>
                  Supabase Database &amp; Storage Setup
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSupabaseHelper(false)}
                  style={{ background: "none", border: "none", color: "#8b949e", fontSize: 22, cursor: "pointer" }}
                >
                  ✕
                </button>
              </div>

              <div style={{ padding: 20, overflowY: "auto", display: "grid", gap: 14, flex: 1, fontSize: 13, lineHeight: 1.55 }}>
                <div style={{ background: "#0c1017", padding: 12, borderRadius: 8, border: "1px solid #1f2737" }}>
                  <div style={{ fontWeight: 600, color: "#3ecf8e", marginBottom: 4 }}>
                    Connected Project
                  </div>
                  <div style={{ color: "#8b949e", fontSize: 12, wordBreak: "break-all" }}>
                    URL: <code>https://tnuzkvbreqwyfxakrllb.supabase.co</code>
                  </div>
                  <div style={{ color: "#8b949e", fontSize: 12, marginTop: 4 }}>
                    Key: <code>sb_publishable_...anlz</code>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="admin-btn"
                    onClick={handleCopySql}
                    style={{ padding: "9px 16px", background: "#238636", color: "#fff", border: "none", borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
                  >
                    {sqlCopied ? "✓ Copied SQL Script!" : "📋 Copy Setup SQL"}
                  </button>
                  <a
                    href="https://supabase.com/dashboard/project/tnuzkvbreqwyfxakrllb/sql"
                    target="_blank"
                    rel="noreferrer"
                    className="admin-btn"
                    style={{ padding: "9px 16px", background: "#1f2737", color: "#58a6ff", border: "1px solid #334057", borderRadius: 6, fontSize: 13, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                  >
                    Open Supabase SQL Editor ↗
                  </a>
                </div>

                <pre
                  style={{
                    background: "#080b10",
                    border: "1px solid #2d384e",
                    borderRadius: 6,
                    padding: 14,
                    color: "#7ee787",
                    fontSize: 11,
                    overflowX: "auto",
                    margin: 0,
                    lineHeight: 1.45
                  }}
                >
                  {SUPABASE_SETUP_SQL}
                </pre>
              </div>

              <div style={{ padding: "14px 20px max(16px, env(safe-area-inset-bottom, 0px))", borderTop: "1px solid #1f2737", display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => setShowSupabaseHelper(false)}
                  style={{ padding: "8px 18px", background: "#238636", color: "#fff", border: "none", borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
