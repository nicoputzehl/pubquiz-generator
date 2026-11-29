import { t } from '../strings/de';
import type { Slide, SlideLabels } from './slides';

const roundName = (n: number, title: string) => (title.trim() ? `${t.presentation.round(n)}: ${title.trim()}` : t.presentation.round(n));

/** Beschriftung einer Folie für Sprungliste und Kopfzeile. */
export const slideLabels: SlideLabels = {
  of(s: Slide): string {
    switch (s.kind) {
      case 'start':
        return s.quizTitle.trim() || t.quiz.untitled;
      case 'quizIntro':
        return t.presentation.quizIntro;
      case 'roundTitle':
        return roundName(s.roundNumber, s.roundTitle);
      case 'roundIntro':
        return t.presentation.roundIntro;
      case 'question':
        return t.presentation.questionOf(s.questionNumber, s.questionCount);
      case 'resolutionTitle':
        return t.presentation.resolution(s.roundNumber);
      case 'answer':
        return `${t.presentation.resolutionShort} ${t.presentation.questionOf(s.questionNumber, s.questionCount)}`;
      case 'end':
        return t.presentation.end;
    }
  },
};

/** „Runde 2 · Frage 3/10“ – Kopfzeile auf Frage- und Auflösungs-Screens (SPEC §6). */
export const questionHeader = (s: Extract<Slide, { kind: 'question' | 'answer' }>) =>
  `${t.presentation.round(s.roundNumber)} · ${t.presentation.questionOf(s.questionNumber, s.questionCount)}`;
