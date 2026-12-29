"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const THEME_KEY = "selfstack_theme";
export type EditorialTheme = "paper" | "obsidian";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<EditorialTheme>("paper");

  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_KEY) as EditorialTheme | null;
    const initial: EditorialTheme =
      saved === "obsidian" || saved === "paper" ? saved : "paper";
    setTheme(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

  function toggle() {
    const next: EditorialTheme = theme === "paper" ? "obsidian" : "paper";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem(THEME_KEY, next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      title={`Switch to ${theme === "paper" ? "Dark Obsidian" : "Warm Paper"} editorial theme`}
      className="inline-flex items-center gap-1.5 border border-border px-2 py-1 text-[10px] uppercase tracking-[0.14em] text-muted transition-colors hover:border-border-strong hover:text-foreground"
    >
      {theme === "paper" ? (
        <>
          <Moon className="h-3 w-3" />
          {!compact && <span>Obsidian</span>}
        </>
      ) : (
        <>
          <Sun className="h-3 w-3" />
          {!compact && <span>Paper</span>}
        </>
      )}
    </button>
  );
}
