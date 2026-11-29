import { useState } from 'react';
import { acceptAttribute, normalizeMediaFile } from '../quiz/mediaFormats';
import { MAX_IMAGES, optionLetter, type Question, type QuestionImage } from '../quiz/model';
import { releaseMediaUrl, useMediaUrl } from '../storage/mediaUrl';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';
import { AutoSaveField } from './AutoSaveField';
import { DragHandle, SortableList, type DragHandleProps } from './SortableList';
import { fieldId } from '../quiz/fieldIds';

/** Bilder einer Bildfrage: hochladen (1–6), Antwort pro Bild, entfernen. */
export function ImageQuestionEditor({ question, onChanged }: { question: Question; onChanged: () => Promise<void> }) {
  const { quizzes, media } = useStorage();
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { images } = question;
  const free = MAX_IMAGES - images.length;
  const labelled = images.length >= 2; // Beschriftung a, b, … erst ab 2 Bildern (SPEC §4)

  async function onFiles(list: FileList | null) {
    const files = [...(list ?? [])];
    if (files.length === 0) return;
    const problems: string[] = [];
    let accepted: File[] = [];
    for (const f of files) {
      const normalized = normalizeMediaFile('image', f);
      if (normalized) accepted.push(normalized);
      else problems.push(t.quiz.imageWrongType(f.name));
    }
    if (accepted.length > free) {
      problems.push(t.quiz.imageTooMany(MAX_IMAGES));
      accepted = accepted.slice(0, Math.max(0, free));
    }

    setBusy(true);
    try {
      for (const f of accepted) {
        const m = await media.add(f);
        try {
          await quizzes.addImage(question.id, m.id);
        } catch (e) {
          await media.removeUnreferenced();
          problems.push(String((e as Error).message));
        }
      }
    } finally {
      setBusy(false);
      setErrors(problems);
      await onChanged();
    }
  }

  async function remove(image: QuestionImage) {
    await quizzes.deleteImage(image.id);
    releaseMediaUrl(media, image.mediaId);
    await media.removeUnreferenced();
    await onChanged();
  }

  return (
    <fieldset className="options">
      <legend>{t.quiz.images}</legend>
      <small className="field__hint">{t.quiz.imagesHint}</small>
      {images.length === 0 && <p className="muted">{t.quiz.noImages}</p>}
      <div className="image-list">
        <SortableList
          items={images}
          onReorder={async (ids) => {
            await quizzes.reorderImages(question.id, ids);
            await onChanged();
          }}
          itemProps={() => ({ className: 'image-row' })}
        >
          {(img, i, handle) => (
            <ImageRow image={img} letter={labelled ? optionLetter(i) : null} handle={handle} onRemove={() => remove(img)} />
          )}
        </SortableList>
      </div>
      {errors.length > 0 && (
        <ul className="warning" role="alert">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      {busy && <p className="muted" role="status">{t.quiz.uploading}</p>}
      <label className={`button button--small${free <= 0 || busy ? ' button--disabled' : ''}`}>
        {t.quiz.addImages}
        <input
          id={fieldId.questionImages(question.id)}
          className="visually-hidden"
          type="file"
          multiple
          accept={acceptAttribute('image')}
          disabled={free <= 0 || busy}
          onChange={(e) => {
            void onFiles(e.target.files);
            e.target.value = ''; // dieselbe Datei erneut wählbar
          }}
        />
      </label>
    </fieldset>
  );
}

function ImageRow({
  image,
  letter,
  handle,
  onRemove,
}: {
  image: QuestionImage;
  letter: string | null;
  handle: DragHandleProps;
  onRemove: () => void;
}) {
  const { quizzes } = useStorage();
  const url = useMediaUrl(image.mediaId);
  return (
    <>
      <DragHandle label={t.sortable.moveImage(letter)} {...handle} />
      <div className="image-row__thumb">
        {url && <img src={url} alt={t.quiz.imageLabel(letter)} />}
        {letter && <span className="image-row__letter">{letter}</span>}
      </div>
      <AutoSaveField
        id={fieldId.imageAnswer(image.id)}
        label={t.quiz.imageAnswer(letter)}
        value={image.answer}
        onSave={(answer) => quizzes.updateImage(image.id, { answer })}
      />
      <button className="button button--danger button--small" aria-label={t.quiz.deleteImage(letter)} onClick={onRemove}>
        ×
      </button>
    </>
  );
}
