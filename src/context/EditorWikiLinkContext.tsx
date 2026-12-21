import React, { createContext, useContext } from "react";
import type { Entry } from "../types";

export interface LevelUpWikiItem {
  id: string;
  title: string;
  kind: "skill" | "resource";
  subtitle?: string;
}

export interface EditorWikiLinkContextValue {
  allNotes: Entry[];
  allLevelUpItems?: LevelUpWikiItem[];
  onOpenNote: (
    noteId: string,
    title?: string,
    options?: { newTab?: boolean },
  ) => void;
  onCreateLinkedNote: (title: string) => Entry;
}

const EditorWikiLinkContext =
  createContext<EditorWikiLinkContextValue | null>(null);

export const EditorWikiLinkProvider: React.FC<{
  value: EditorWikiLinkContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => {
  return (
    <EditorWikiLinkContext.Provider value={value}>
      {children}
    </EditorWikiLinkContext.Provider>
  );
};

export function useEditorWikiLinks(): EditorWikiLinkContextValue | null {
  return useContext(EditorWikiLinkContext);
}
