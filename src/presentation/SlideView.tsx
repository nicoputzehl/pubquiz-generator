import { Markdown } from '../markdown/Markdown';
import { optionLetter } from '../quiz/model';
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
    case 'answer': {
      const revealed = slide.kind === 'answer' && slide.revealed;
      const { question } = slide;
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
