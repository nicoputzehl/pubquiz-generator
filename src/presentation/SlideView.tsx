import { Markdown } from '../markdown/Markdown';
import { t } from '../strings/de';
import { questionHeader } from './labels';
import type { Slide } from './slides';

/** Rendert eine Folie. Layout und Schriftgrößen kommen aus presentation.css (16:9-Bühne). */
export function SlideView({ slide }: { slide: Slide }) {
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
    case 'answer':
      return (
        <div className="slide">
          <p className="slide__kicker">{questionHeader(slide)}</p>
          <p className="slide__question">{slide.question.text}</p>
          {slide.kind === 'answer' && slide.revealed && (
            <div className="slide__answer" data-testid="answer">
              <span className="slide__answer-label">{t.presentation.answer}</span>
              <span>{slide.question.answer}</span>
            </div>
          )}
        </div>
      );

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
