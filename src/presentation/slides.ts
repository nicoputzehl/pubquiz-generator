import { hasContent } from '../markdown/parse';
import type { Question, QuizTree } from '../quiz/model';

type RoundRef = { roundNumber: number; roundTitle: string };
type QuestionRef = RoundRef & { questionNumber: number; questionCount: number; question: Question };

export type Slide =
  | { kind: 'start'; quizTitle: string }
  | { kind: 'quizIntro'; markdown: string }
  | ({ kind: 'roundTitle' } & RoundRef)
  | ({ kind: 'roundIntro'; markdown: string } & RoundRef)
  | ({ kind: 'question' } & QuestionRef)
  | ({ kind: 'resolutionTitle' } & RoundRef)
  /** Auflösung: jede Frage zweimal – erst ohne (`revealed: false`), dann mit Antwort. */
  | ({ kind: 'answer'; revealed: boolean } & QuestionRef)
  /** `markdown: null` = Standard-Abschlusstext. */
  | { kind: 'end'; markdown: string | null };

/**
 * Ablauf der Präsentation (SPEC §6):
 * Start → (Quiz-Erklärung) → je Runde: Titel → (Erklärung) → Fragen → „Auflösung“ →
 * je Frage ohne/mit Antwort → Abschluss.
 * Runden ohne Fragen bekommen keine Auflösung.
 */
export function buildSlides(quiz: QuizTree): Slide[] {
  const slides: Slide[] = [{ kind: 'start', quizTitle: quiz.title }];
  if (hasContent(quiz.intro)) slides.push({ kind: 'quizIntro', markdown: quiz.intro });

  quiz.rounds.forEach((round, ri) => {
    const ref: RoundRef = { roundNumber: ri + 1, roundTitle: round.title };
    slides.push({ kind: 'roundTitle', ...ref });
    if (hasContent(round.intro)) slides.push({ kind: 'roundIntro', markdown: round.intro, ...ref });

    const refs: QuestionRef[] = round.questions.map((question, qi) => ({
      ...ref,
      questionNumber: qi + 1,
      questionCount: round.questions.length,
      question,
    }));
    for (const q of refs) slides.push({ kind: 'question', ...q });

    if (refs.length > 0) {
      slides.push({ kind: 'resolutionTitle', ...ref });
      for (const q of refs) {
        slides.push({ kind: 'answer', revealed: false, ...q });
        slides.push({ kind: 'answer', revealed: true, ...q });
      }
    }
  });

  slides.push({ kind: 'end', markdown: hasContent(quiz.outro) ? quiz.outro : null });
  return slides;
}

export type JumpTarget = { index: number; label: string; level: 0 | 1 };

/**
 * Einträge der Sprungliste: alle Folien außer dem „Antwort aufgedeckt“-Schritt
 * (man springt auf die Frage, ein Klick deckt dann auf).
 */
export function jumpTargets(slides: Slide[], labels: SlideLabels): JumpTarget[] {
  const out: JumpTarget[] = [];
  slides.forEach((s, index) => {
    if (s.kind === 'answer' && s.revealed) return;
    const level = s.kind === 'question' || s.kind === 'answer' || s.kind === 'roundIntro' ? 1 : 0;
    out.push({ index, label: labels.of(s), level });
  });
  return out;
}

export type SlideLabels = { of(slide: Slide): string };

/** Klammert eine Position in den gültigen Bereich. */
export const clampStep = (step: number, count: number) => Math.min(Math.max(0, Math.trunc(step) || 0), Math.max(0, count - 1));
