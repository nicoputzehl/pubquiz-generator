import { useEffect, useId, useRef, useState } from 'react';
import { useEditorRefresh } from './EditorContext';

type Props = {
  /** Stabile DOM-ID, z. B. für den Sprung aus der Problemliste. */
  id?: string;
  label: string;
  value: string;
  onSave: (value: string) => Promise<void> | void;
  multiline?: boolean;
  placeholder?: string;
  hint?: string;
  autoFocus?: boolean;
  /** Verzögerung, nach der beim Tippen gespeichert wird. Beim Verlassen des Feldes sofort. */
  debounceMs?: number;
};

/**
 * Textfeld, das selbst speichert: kurz nach dem Tippen und spätestens beim Verlassen.
 * Solange das Feld fokussiert ist, überschreiben neue `value`-Props den Entwurf nicht.
 */
export function AutoSaveField({ id: fixedId, label, value, onSave, multiline, placeholder, hint, autoFocus, debounceMs = 600 }: Props) {
  const generatedId = useId();
  const id = fixedId ?? generatedId;
  const refresh = useEditorRefresh();
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const saved = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  useEffect(() => {
    if (!focused.current) {
      setDraft(value);
      saved.current = value;
    }
  }, [value]);

  const flush = (next: string) => {
    clearTimeout(timer.current);
    if (next === saved.current) return;
    saved.current = next;
    void Promise.resolve(saveRef.current(next)).then(() => refreshRef.current?.());
  };

  // Beim Verlassen der Seite (z. B. Wechsel in die Präsentation) nichts verlieren
  const draftRef = useRef(draft);
  draftRef.current = draft;
  useEffect(() => () => flush(draftRef.current), []); // eslint-disable-line react-hooks/exhaustive-deps

  const common = {
    id,
    value: draft,
    placeholder,
    autoFocus,
    onFocus: () => {
      focused.current = true;
    },
    // Text direkt aus dem Feld lesen: Beim schnellen Einfügen + Weiterspringen kann das Verlassen
    // eintreffen, bevor React den neuen Text verarbeitet hat – `draft` wäre dann noch alt und die
    // Eingabe ginge verloren.
    onBlur: (e: { currentTarget: { value: string } }) => {
      focused.current = false;
      draftRef.current = e.currentTarget.value;
      flush(e.currentTarget.value);
    },
    onChange: (e: { target: { value: string } }) => {
      const next = e.target.value;
      draftRef.current = next;
      setDraft(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => flush(next), debounceMs);
    },
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea rows={3} {...common} /> : <input type="text" {...common} />}
      {hint && <small className="field__hint">{hint}</small>}
    </div>
  );
}
