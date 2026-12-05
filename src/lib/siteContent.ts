"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import defaultNowJson from "@/../content/now.json";
import { projects as defaultProjects, ProjectItem } from "@/../content/projects";
import { hackathons as defaultHackathons, HackathonArticle } from "@/../content/hackathons";
import { stackData as defaultStack, StackRow } from "@/../content/stack";
import { aboutData as defaultAbout } from "@/../content/about";
import { contactData as defaultContact } from "@/../content/contact";

export interface NowData {
  header: string;
  origin: { code: string; city: string };
  destination: { code: string; city: string };
  fields: { label: string; value: string }[];
  stubText: string;
  focus: {
    title: string;
    items: string[];
  };
}

export interface AboutData {
  lead: string;
  paragraphs: string[];
  meta: string[];
}

export interface ContactData {
  lead: string;
  email: string;
  links: { label: string; url: string; subtext: string }[];
}

export type SiteContentKey = "now" | "projects" | "hackathons" | "stack" | "about" | "contact";

export interface SiteContentMap {
  now: NowData;
  projects: ProjectItem[];
  hackathons: HackathonArticle[];
  stack: StackRow[];
  about: AboutData;
  contact: ContactData;
}

export const DEFAULT_SITE_CONTENT: SiteContentMap = {
  now: defaultNowJson as NowData,
  projects: defaultProjects,
  hackathons: defaultHackathons,
  stack: defaultStack,
  about: defaultAbout as AboutData,
  contact: defaultContact as ContactData
};

export function useSiteContent<K extends SiteContentKey>(key: K): SiteContentMap[K] {
  const [data, setData] = useState<SiteContentMap[K]>(DEFAULT_SITE_CONTENT[key]);

  useEffect(() => {
    let active = true;

    supabase
      .from("site_content")
      .select("data")
      .eq("key", key)
      .maybeSingle()
      .then(({ data: row, error }) => {
        if (!active) return;
        if (!error && row && row.data) {
          setData(row.data as SiteContentMap[K]);
        }
      });

    return () => {
      active = false;
    };
  }, [key]);

  return data;
}
