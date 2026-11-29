import { createContext, useContext } from 'react';

/** Lässt Felder den Quiz-Editor nach dem Speichern neu laden (z. B. für die Problemliste). */
export const EditorContext = createContext<{ refresh: () => Promise<void> } | null>(null);

export const useEditorRefresh = () => useContext(EditorContext)?.refresh;
