import type { MutableRefObject } from 'react';
import { Markdown } from '../markdown/Markdown';
import { SlidePlayer, type MediaControls } from './SlidePlayer';
import { optionLetter } from '../quiz/model';
import { useMediaUrl } from '../storage/mediaUrl';
import { t } from '../strings/de';
import { questionHeader } from './labels';
import type { Slide } from './slides';

function SlideImage({ mediaId, alt }: { mediaId: string; alt: string }) {
  const url = useMediaUrl(mediaId);
  return url ? <img className="image-cell__img" src={url} alt={alt} draggable={false} /> : <div className="image-cell__img" />;
}

/** Rendert eine Folie. Layout und Schriftgrößen kommen aus presentation.css (16:9-Bühne). */
export function SlideView({
  slide,
  mediaControls,
}: {
  slide: Slide;
  /** Steuerung des Players auf Video-/Sound-Folien (Tastatur in der Präsentation). */
  mediaControls?: MutableRefObject<MediaControls | null>;
}) {
  switch (slide.kind) {
    case 'start':
      return (
        <div className="slide slide--center">
          <h1 className="slide__hero">{slide.quizTitle.trim() || t.quiz.untitled}</h1>
        </div>
      );

    case 'quizIntro':
    case 'roundIntro':
      return (
        <div className="slide">
          <p className="slide__kicker">
            {slide.kind === 'roundIntro' ? t.presentation.round(slide.roundNumber) : t.presentation.quizIntro}
          </p>
          <Markdown source={slide.markdown} className="slide__text" />
        </div>
      );

    case 'roundTitle':
      return (
        <div className="slide slide--center">
          <p className="slide__kicker">{t.presentation.round(slide.roundNumber)}</p>
          {slide.roundTitle.trim() && <h1 className="slide__hero">{slide.roundTitle.trim()}</h1>}
        </div>
      );

    case 'resolutionTitle':
      return (
        <div className="slide slide--center">
          <p className="slide__kicker">{t.presentation.resolutionShort}</p>
          <h1 className="slide__hero">{t.presentation.resolution(slide.roundNumber)}</h1>
        </div>
      );

    case 'question':
    case 'answer': {
      const revealed = slide.kind === 'answer' && slide.revealed;
      const { question } = slide;
      if (question.type === 'video' || question.type === 'sound')
        return (
          <div className="slide slide--media">
            <p className="slide__kicker">{questionHeader(slide)}</p>
            {question.text.trim() && <p className="slide__question slide__question--compact">{question.text}</p>}
            {/* key: nie ein Element zwischen zwei Fragen teilen → Wiedergabe stoppt beim Fragenwechsel */}
            <SlidePlayer key={question.id} kind={question.type} mediaId={question.mediaId} controlsRef={mediaControls} />
            {/* Platz immer reserviert → Player springt beim Aufdecken nicht */}
            <div
              className={`slide__answer slide__answer--compact${revealed ? '' : ' slide__answer--hidden'}`}
              data-testid={revealed ? 'answer' : undefined}
              aria-hidden={!revealed}
            >
              <span className="slide__answer-label">{t.presentation.answer}</span>
              <span>{revealed ? question.answer : ' '}</span>
            </div>
          </div>
        );
      if (question.type === 'image') {
        const labelled = question.images.length >= 2; // a, b, … erst ab 2 Bildern (SPEC §4)
        return (
          <div className="slide slide--media">
            <p className="slide__kicker">{questionHeader(slide)}</p>
            {question.text.trim() && <p className="slide__question slide__question--compact">{question.text}</p>}
            <div className={`image-grid image-grid--${Math.min(question.images.length, 6)}`}>
              {question.images.map((img, i) => {
                const letter = labelled ? optionLetter(i) : null;
                return (
                  <figure key={img.id} className="image-cell">
                    <div className="image-cell__frame">
                      <SlideImage mediaId={img.mediaId} alt={t.quiz.imageLabel(letter)} />
                      {letter && <span className="image-cell__letter">{letter}</span>}
                    </div>
                    {/* Platz immer reserviert → Bilder springen beim Aufdecken nicht */}
                    <figcaption
                      className={`image-cell__answer${revealed ? '' : ' image-cell__answer--hidden'}`}
                      data-testid={revealed ? 'image-answer' : undefined}
                      aria-hidden={!revealed}
                    >
                      {revealed ? img.answer : ' '}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </div>
        );
      }
      if (question.type === 'choice')
        return (
          <div className="slide">
            <p className="slide__kicker">{questionHeader(slide)}</p>
            <p className="slide__question slide__question--compact">{question.text}</p>
            <ol className={`choices${question.options.length > 3 ? ' choices--grid' : ''}`}>
              {question.options.map((o, i) => {
                const state = !revealed ? 'neutral' : o.correct ? 'correct' : 'wrong';
                return (
                  <li key={o.id} className={`choice choice--${state}`} data-state={state}>
                    <span className="choice__letter">{optionLetter(i)}</span>
                    <span className="choice__text">{o.text}</span>
                    {state === 'correct' && (
                      <span className="choice__mark" aria-label={t.presentation.correct}>
                        ✓
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        );
      return (
        <div className="slide">
          <p className="slide__kicker">{questionHeader(slide)}</p>
          <p className="slide__question">{question.text}</p>
          {revealed && (
            <div className="slide__answer" data-testid="answer">
              <span className="slide__answer-label">{t.presentation.answer}</span>
              <span>{question.answer}</span>
            </div>
          )}
        </div>
      );
    }

    case 'end':
      return (
        <div className="slide slide--center">
          {slide.markdown ? (
            <Markdown source={slide.markdown} className="slide__text slide__text--center" />
          ) : (
            <h1 className="slide__hero">{t.presentation.defaultOutro}</h1>
          )}
        </div>
      );
  }
}
