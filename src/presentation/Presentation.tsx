import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { QuizTree } from '../quiz/model';
import { href, navigate } from '../router';
import { getMediaUrl } from '../storage/mediaUrl';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';
import { keyAction } from './keys';
import { slideLabels } from './labels';
import { SlideView } from './SlideView';
import type { MediaControls } from './SlidePlayer';
import { isMediaQuestion } from '../quiz/model';
import { validateQuiz } from '../quiz/validateQuiz';
import { buildSlides, clampStep, jumpTargets } from './slides';
import './presentation.css';

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen?.();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}

export function Presentation({ id, step }: { id: string; step: number }) {
  const { quizzes, media } = useStorage();
  const [tree, setTree] = useState<QuizTree | null | undefined>(undefined);
  const [jumpOpen, setJumpOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const mediaControls = useRef<MediaControls | null>(null);

  useEffect(() => {
    let alive = true;
    quizzes.get(id).then((q) => alive && setTree(q ?? null));
    return () => {
      alive = false;
    };
  }, [quizzes, id]);

  const slides = useMemo(() => (tree ? buildSlides(tree) : []), [tree]);
  const problems = useMemo(() => (tree ? validateQuiz(tree) : []), [tree]);
  const current = clampStep(step, slides.length);

  const go = useCallback(
    (n: number) => navigate({ name: 'present', id, step: clampStep(n, slides.length) }, { replace: true }),
    [id, slides.length],
  );

  // Ungültige Position in der URL korrigieren (z. B. nach Löschen von Fragen)
  useEffect(() => {
    if (slides.length > 0 && current !== step) go(current);
  }, [slides.length, current, step, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = keyAction(e);
      if (!action) return;
      if (jumpOpen) {
        if (action === 'jumpList') {
          e.preventDefault();
          setJumpOpen(false);
        }
        return; // In der Übersicht navigieren Tab/Enter normal
      }
      e.preventDefault();
      const slide = slides[current];
      const hasMedia =
        (slide?.kind === 'question' || slide?.kind === 'answer') &&
        isMediaQuestion(slide.question.type) &&
        !!slide.question.mediaId &&
        !!mediaControls.current;
      if (action === 'toggleMedia') {
        if (hasMedia) mediaControls.current!.toggle();
        else go(current + 1); // Leertaste ohne Medium = weiter
      } else if (action === 'restartMedia') {
        if (hasMedia) mediaControls.current!.restart();
      } else if (action === 'next') go(current + 1);
      else if (action === 'prev') go(current - 1);
      else if (action === 'first') go(0);
      else if (action === 'last') go(slides.length - 1);
      else if (action === 'jumpList') setJumpOpen(true);
      else if (action === 'fullscreen') toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [jumpOpen, current, slides.length, go]);

  // Bilder der nächsten Folie vorladen und dekodieren → kein Aufbauen beim Weiterschalten
  useEffect(() => {
    const next = slides[current + 1];
    if (!next || (next.kind !== 'question' && next.kind !== 'answer')) return;
    // Video/Audio: nur die URL vorbereiten, Laden übernimmt preload="auto" auf der Folie
    if (next.question.mediaId) void getMediaUrl(media, next.question.mediaId).catch(() => {});
    for (const img of next.question.images) {
      void getMediaUrl(media, img.mediaId)
        .then((url) => {
          const el = new Image();
          el.src = url;
          return el.decode?.();
        })
        .catch(() => {});
    }
  }, [slides, current, media]);

  useEffect(() => {
    if (jumpOpen) dialogRef.current?.querySelector<HTMLElement>('[aria-current="step"]')?.focus();
  }, [jumpOpen]);

  if (tree === undefined) return <div className="presentation presentation--message">{t.presentation.loading}</div>;
  if (tree === null)
    return (
      <div className="presentation presentation--message" role="alert">
        <p>{t.quiz.notFound}</p>
        <a href={href({ name: 'home' })}>{t.quiz.back}</a>
      </div>
    );

  // Unvollständige Quiz lassen sich nicht präsentieren (SPEC §5) – auch nicht per direktem Link
  if (problems.length > 0)
    return (
      <div className="presentation presentation--message" role="alert">
        <p>{t.validation.blocked}</p>
        <p>{t.validation.summary(problems.length)}</p>
        <a className="button button--primary" href={href({ name: 'quiz', id })}>
          {t.validation.toEditor}
        </a>
      </div>
    );

  const exit = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    navigate({ name: 'quiz', id });
  };

  return (
    <div className="presentation">
      <div
        className="stage"
        role="region"
        aria-label={t.presentation.stageLabel}
        aria-roledescription="slide"
        data-step={current}
        onClick={() => go(current + 1)}
      >
        <SlideView slide={slides[current]} mediaControls={mediaControls} />
        <div className="stage__progress" aria-hidden="true" style={{ width: `${((current + 1) / slides.length) * 100}%` }} />
      </div>

      {jumpOpen && (
        <div className="jump" role="dialog" aria-modal="true" aria-label={t.presentation.jumpTitle} ref={dialogRef}>
          <div className="jump__panel">
            <div className="jump__header">
              <h2>{t.presentation.jumpTitle}</h2>
              <div className="jump__actions">
                <button className="button" onClick={toggleFullscreen}>
                  {t.presentation.fullscreen}
                </button>
                <button className="button" onClick={exit}>
                  {t.presentation.exit}
                </button>
                <button className="button button--primary" onClick={() => setJumpOpen(false)}>
                  {t.presentation.close}
                </button>
              </div>
            </div>
            <ol className="jump__list">
              {jumpTargets(slides, slideLabels).map((target) => {
                const active = target.index === current || (target.index === current - 1 && slides[current].kind === 'answer');
                return (
                  <li key={target.index} className={`jump__item jump__item--level${target.level}`}>
                    <button
                      aria-current={active ? 'step' : undefined}
                      onClick={() => {
                        go(target.index);
                        setJumpOpen(false);
                      }}
                    >
                      {target.label}
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="jump__help">{t.presentation.help}</p>
          </div>
        </div>
      )}
    </div>
  );
}
