import { useEffect, useState } from 'react';
import { formatBytes } from '../format';
import { acceptAttribute, isLargeFile, normalizeMediaFile } from '../quiz/mediaFormats';
import type { Question } from '../quiz/model';
import type { Media } from '../storage/mediaRepository';
import { releaseMediaUrl, useMediaUrl } from '../storage/mediaUrl';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';
import { AutoSaveField } from './AutoSaveField';
import { fieldId } from '../quiz/fieldIds';

type Kind = 'video' | 'sound';

/** Video- bzw. Soundfrage: ein Medium auswählen/ersetzen/entfernen und die Antwort. */
export function MediaQuestionEditor({ question, onChanged }: { question: Question & { type: Kind }; onChanged: () => Promise<void> }) {
  const { quizzes, media } = useStorage();
  const kind = question.type;
  const [info, setInfo] = useState<Media | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = useMediaUrl(question.mediaId ?? undefined);

  useEffect(() => {
    let alive = true;
    if (!question.mediaId) setInfo(null);
    else void media.get(question.mediaId).then((m) => alive && setInfo(m ?? null));
    return () => {
      alive = false;
    };
  }, [media, question.mediaId]);

  async function choose(file: File | undefined) {
    if (!file) return;
    const normalized = normalizeMediaFile(kind, file);
    if (!normalized) {
      setError(t.quiz.mediaWrongType(file.name, kind));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const previous = question.mediaId;
      const m = await media.add(normalized);
      try {
        await quizzes.setQuestionMedia(question.id, m.id);
      } finally {
        if (previous) releaseMediaUrl(media, previous);
        await media.removeUnreferenced(); // altes bzw. nicht übernommenes Medium
      }
    } catch (e) {
      setError(String((e as Error).message));
    } finally {
      setBusy(false);
      await onChanged();
    }
  }

  async function remove() {
    const previous = question.mediaId;
    await quizzes.setQuestionMedia(question.id, null);
    if (previous) releaseMediaUrl(media, previous);
    await media.removeUnreferenced();
    await onChanged();
  }

  const picker = (label: string) => (
    <label className={`button button--small${busy ? ' button--disabled' : ''}`}>
      {label}
      <input
        id={fieldId.questionMedia(question.id)}
        className="visually-hidden"
        type="file"
        accept={acceptAttribute(kind)}
        disabled={busy}
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </label>
  );

  return (
    <>
      <fieldset className="options">
        <legend>{t.quiz.mediaTitle[kind]}</legend>
        <small className="field__hint">{t.quiz.mediaHint[kind]}</small>

        {question.mediaId ? (
          <div className="media-row">
            {url &&
              (kind === 'video' ? (
                <video className="media-row__preview" src={url} controls preload="metadata" aria-label={t.quiz.mediaPreview.video} />
              ) : (
                <audio className="media-row__audio" src={url} controls preload="metadata" aria-label={t.quiz.mediaPreview.sound} />
              ))}
            <div className="media-row__info">
              {info && (
                <span data-testid="media-info">
                  {info.originalName} · {formatBytes(info.size)}
                </span>
              )}
              <div className="button-row">
                {picker(t.quiz.mediaReplace)}
                <button className="button button--danger button--small" onClick={remove} disabled={busy}>
                  {t.quiz.mediaRemove}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <p className="muted">{t.quiz.mediaNone[kind]}</p>
            <div>{picker(t.quiz.mediaChoose[kind])}</div>
          </>
        )}

        {info && isLargeFile(info.size) && (
          <p className="warning" role="status">
            {t.quiz.mediaLarge(formatBytes(info.size))}
          </p>
        )}
        {busy && (
          <p className="muted" role="status">
            {t.quiz.mediaSaving}
          </p>
        )}
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
      </fieldset>
      <AutoSaveField
        id={fieldId.questionAnswer(question.id)}
        label={t.quiz.questionAnswer}
        value={question.answer} onSave={(answer) => quizzes.updateQuestion(question.id, { answer })} />
    </>
  );
}
