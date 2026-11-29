import { describe, expect, it } from 'vitest';
import type { Question, QuizTree, RoundWithQuestions } from '../quiz/model';
import { slideLabels } from './labels';
import { buildSlides, clampStep, jumpTargets, type Slide } from './slides';

const q = (id: string, text = `Frage ${id}`, answer = `Antwort ${id}`): Question => ({
  id,
  roundId: 'r',
  position: 0,
  type: 'open',
  text,
  answer,
  options: [],
  images: [],
  mediaId: null,
});
const round = (id: string, title: string, questions: Question[], intro = ''): RoundWithQuestions => ({
  id,
  quizId: 'quiz',
  position: 0,
  title,
  intro,
  questions,
});
const quiz = (rounds: RoundWithQuestions[], extra: Partial<QuizTree> = {}): QuizTree => ({
  id: 'quiz',
  title: 'Kneipenquiz',
  intro: '',
  outro: null,
  createdAt: '',
  updatedAt: '',
  rounds,
  ...extra,
});

/** Kompakte Darstellung der Folienfolge für lesbare Tests. */
const shape = (slides: Slide[]) =>
  slides.map((s) => {
    switch (s.kind) {
      case 'question':
        return `F${s.roundNumber}.${s.questionNumber}/${s.questionCount}`;
      case 'answer':
        return `A${s.roundNumber}.${s.questionNumber}${s.revealed ? '+' : '-'}`;
      case 'roundTitle':
      case 'roundIntro':
      case 'resolutionTitle':
        return `${s.kind}${s.roundNumber}`;
      default:
        return s.kind;
    }
  });

describe('buildSlides', () => {
  it('folgt dem Ablauf aus der Spec, Auflösung je Runde mit verdeckter und aufgedeckter Antwort', () => {
    const slides = buildSlides(
      quiz([round('r1', 'Geografie', [q('a'), q('b')]), round('r2', 'Musik', [q('c')])], { intro: 'Regeln' }),
    );
    expect(shape(slides)).toEqual([
      'start',
      'quizIntro',
      'roundTitle1',
      'F1.1/2',
      'F1.2/2',
      'resolutionTitle1',
      'A1.1-',
      'A1.1+',
      'A1.2-',
      'A1.2+',
      'roundTitle2',
      'F2.1/1',
      'resolutionTitle2',
      'A2.1-',
      'A2.1+',
      'end',
    ]);
  });

  it('zeigt Erklärungs-Screens nur, wenn Text vorhanden ist', () => {
    const withIntro = buildSlides(quiz([round('r1', 'A', [q('a')], '**Achtung**')], { intro: '  \n' }));
    expect(shape(withIntro).slice(0, 3)).toEqual(['start', 'roundTitle1', 'roundIntro1']);
  });

  it('überspringt die Auflösung für Runden ohne Fragen', () => {
    expect(shape(buildSlides(quiz([round('r1', 'Leer', [])])))).toEqual(['start', 'roundTitle1', 'end']);
  });

  it('nutzt den Standard-Abschluss, wenn kein eigener Text gesetzt ist', () => {
    expect(buildSlides(quiz([])).at(-1)).toEqual({ kind: 'end', markdown: null });
    expect(buildSlides(quiz([], { outro: 'Bis bald!' })).at(-1)).toEqual({ kind: 'end', markdown: 'Bis bald!' });
    expect(buildSlides(quiz([], { outro: '   ' })).at(-1)).toEqual({ kind: 'end', markdown: null });
  });

  it('transportiert Frage und Antwort in die Folien', () => {
    const slides = buildSlides(quiz([round('r1', 'A', [q('a', 'Hauptstadt?', 'Paris')])]));
    const answer = slides.find((s) => s.kind === 'answer' && s.revealed);
    expect(answer).toMatchObject({ question: { text: 'Hauptstadt?', answer: 'Paris' }, roundTitle: 'A' });
  });
});

describe('jumpTargets', () => {
  it('listet alle Folien außer dem Aufdeck-Schritt, mit Beschriftung', () => {
    const slides = buildSlides(quiz([round('r1', 'Geografie', [q('a'), q('b')])]));
    const targets = jumpTargets(slides, slideLabels);
    expect(targets.map((x) => [x.index, x.label, x.level])).toEqual([
      [0, 'Kneipenquiz', 0],
      [1, 'Runde 1: Geografie', 0],
      [2, 'Frage 1/2', 1],
      [3, 'Frage 2/2', 1],
      [4, 'Auflösung Runde 1', 0],
      [5, 'Auflösung Frage 1/2', 1],
      [7, 'Auflösung Frage 2/2', 1],
      [9, 'Abschluss', 0],
    ]);
  });

  it('benennt unbenannte Quiz und Runden sinnvoll', () => {
    const slides = buildSlides(quiz([round('r1', '  ', [])], { title: '' }));
    expect(jumpTargets(slides, slideLabels).map((x) => x.label)).toEqual(['Unbenanntes Quiz', 'Runde 1', 'Abschluss']);
  });
});

describe('clampStep', () => {
  it.each([
    [-1, 5, 0],
    [2, 5, 2],
    [99, 5, 4],
    [Number.NaN, 5, 0],
    [3, 0, 0],
  ])('clampStep(%s, %s) = %s', (step, count, expected) => {
    expect(clampStep(step, count)).toBe(expected);
  });
});
