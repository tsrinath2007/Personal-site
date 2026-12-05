"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { photos as staticPhotos, PhotoItem } from "@/../content/photos";
import { supabase } from "@/lib/supabase";

export function PhotosDrawer() {
  const [photoList, setPhotoList] = useState<PhotoItem[]>(staticPhotos);

  useEffect(() => {
    let active = true;

    Promise.all([
      supabase.from("photos").select("*").order("created_at", { ascending: true }),
      supabase.from("site_content").select("data").eq("key", "deleted_photos").maybeSingle()
    ]).then(([photosRes, deletedRes]) => {
      if (!active) return;

      const deletedSet =
        !deletedRes.error && deletedRes.data && Array.isArray(deletedRes.data.data)
          ? new Set(deletedRes.data.data.map(String))
          : new Set<string>();

      const map = new Map<string, PhotoItem>();
      for (const p of staticPhotos) {
        if (!deletedSet.has(p.id)) {
          map.set(p.id, p);
        }
      }

      if (!photosRes.error && photosRes.data) {
        for (const row of photosRes.data as PhotoItem[]) {
          if (!deletedSet.has(row.id)) {
            map.set(row.id, row);
          }
        }
      }

      setPhotoList(Array.from(map.values()));
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <p className="lead">A few pictures from outside the code.</p>
      <div className="polas">
        {photoList.map((item) => {
          const hasImage = Boolean(item.src);
          return (
            <div
              key={item.id}
              className={`pola ${hasImage ? "has" : ""}`}
              style={{ "--tilt": item.tilt } as React.CSSProperties}
            >
              <span className="ph">
                {!hasImage && (
                  <svg viewBox="0 0 48 40" aria-hidden="true">
                    <rect x="3" y="8" width="42" height="28" rx="4" />
                    <circle cx="24" cy="22" r="7" />
                    <path d="M16 8l3-5h10l3 5" />
                  </svg>
                )}
                {hasImage && item.src && (
                  <Image
                    src={item.src}
                    alt={item.alt}
                    fill
                    unoptimized={item.src.startsWith("data:")}
                    sizes="(max-width: 600px) 100vw, 200px"
                    style={{ objectFit: "cover" }}
                  />
                )}
                {!hasImage && <span className="add">Photo</span>}
              </span>
              <span className="cap">{item.caption}</span>
              {item.description && (
                <span
                  style={{
                    display: "block",
                    fontSize: "0.76rem",
                    color: "var(--ink-2)",
                    marginTop: 4,
                    lineHeight: 1.3,
                    textAlign: "center"
                  }}
                >
                  {item.description}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="k">Polaroid snapshots from my desk and gallery.</p>
    </>
  );
}
