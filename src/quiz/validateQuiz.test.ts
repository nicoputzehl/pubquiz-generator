import { describe, expect, it } from 'vitest';
import type { ChoiceOption, Question, QuestionImage, QuizTree, RoundWithQuestions } from './model';
import { validateQuiz } from './validateQuiz';

let n = 0;
const id = (p: string) => `${p}${++n}`;

const question = (over: Partial<Question> = {}): Question => ({
  id: id('q'),
  roundId: 'r',
  position: 0,
  type: 'open',
  text: 'Frage?',
  answer: 'Antwort',
  mediaId: null,
  options: [],
  images: [],
  ...over,
});
const option = (text: string, correct = false): ChoiceOption => ({ id: id('o'), questionId: 'q', position: 0, text, correct });
const image = (answer: string): QuestionImage => ({ id: id('i'), questionId: 'q', position: 0, mediaId: 'm', answer });
const round = (questions: Question[]): RoundWithQuestions => ({ id: id('r'), quizId: 'z', position: 0, title: '', intro: '', questions });
const quiz = (rounds: RoundWithQuestions[]): QuizTree => ({
  id: 'z',
  title: 'Q',
  intro: '',
  outro: null,
  createdAt: '',
  updatedAt: '',
  rounds,
});

const messages = (qz: QuizTree) => validateQuiz(qz).map((p) => `${p.where}: ${p.message}`);

describe('validateQuiz', () => {
  it('ein vollständiges Quiz mit allen Fragetypen hat keine Probleme', () => {
    const qz = quiz([
      round([
        question(),
        question({ type: 'choice', answer: '', options: [option('a'), option('b', true)] }),
        question({ type: 'image', answer: '', images: [image('x'), image('y')] }),
        question({ type: 'video', mediaId: 'v' }),
        question({ type: 'sound', mediaId: 's' }),
      ]),
    ]);
    expect(validateQuiz(qz)).toEqual([]);
  });

  it('Quiz ohne Runden und Runde ohne Fragen', () => {
    expect(messages(quiz([]))).toEqual(['Quiz: Das Quiz hat noch keine Runden.']);
    expect(messages(quiz([round([question()]), round([])]))).toEqual(['Runde 2: Die Runde hat noch keine Fragen.']);
  });

  it('offene Frage: Fragetext und Antwort (nur Leerzeichen zählt als leer)', () => {
    expect(messages(quiz([round([question({ text: '  ', answer: '' })])]))).toEqual([
      'Runde 1 · Frage 1: Fragetext fehlt.',
      'Runde 1 · Frage 1: Antwort fehlt.',
    ]);
  });

  it('Multiple Choice: leere Optionen und fehlende richtige Option; keine Textantwort nötig', () => {
    const q = question({ type: 'choice', answer: '', options: [option(''), option('Paris')] });
    expect(messages(quiz([round([q])]))).toEqual([
      'Runde 1 · Frage 1: Option a ist leer.',
      'Runde 1 · Frage 1: Keine richtige Option markiert.',
    ]);
  });

  it('Bildfrage: keine Bilder bzw. fehlende Antwort pro Bild', () => {
    expect(messages(quiz([round([question({ type: 'image', answer: '' })])]))).toEqual(['Runde 1 · Frage 1: Noch keine Bilder.']);
    expect(messages(quiz([round([question({ type: 'image', answer: '', images: [image('ok'), image(' ')] })])]))).toEqual([
      'Runde 1 · Frage 1: Antwort zu Bild b fehlt.',
    ]);
    expect(messages(quiz([round([question({ type: 'image', answer: '', images: [image('')] })])]))).toEqual([
      'Runde 1 · Frage 1: Antwort zum Bild fehlt.',
    ]);
  });

  it('Video/Sound: fehlende Datei und Antwort', () => {
    expect(messages(quiz([round([question({ type: 'video', answer: '' }), question({ type: 'sound' })])]))).toEqual([
      'Runde 1 · Frage 1: Video fehlt.',
      'Runde 1 · Frage 1: Antwort fehlt.',
      'Runde 1 · Frage 2: Audiodatei fehlt.',
    ]);
  });

  it('verweist auf das passende Feld', () => {
    const q = question({ type: 'choice', answer: '', options: [option('a'), option('b')] });
    const [problem] = validateQuiz(quiz([round([q])]));
    expect(problem.target).toBe(`option-${q.options[0].id}-correct`);
    expect(validateQuiz(quiz([]))[0].target).toBe('quiz-add-round');
  });

  it('Schlüssel sind eindeutig', () => {
    const qz = quiz([round([question({ text: '', answer: '' }), question({ type: 'choice', text: '', options: [option(''), option('')] })])]);
    const keys = validateQuiz(qz).map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
