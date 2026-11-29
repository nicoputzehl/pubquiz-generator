/** Fragetypen. Weitere (Bild, Video, Sound) folgen in späteren Etappen. */
export type QuestionType = 'open' | 'choice';

/** Multiple Choice: 2–6 Optionen, genau eine richtig (SPEC §4). */
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;

export type Quiz = {
  id: string;
  title: string;
  /** Markdown; leer = kein Erklärungs-Screen. */
  intro: string;
  /** Markdown; `null` = Standard-Abschlusstext. */
  outro: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Round = {
  id: string;
  quizId: string;
  position: number;
  title: string;
  /** Markdown; leer = kein Erklärungs-Screen. */
  intro: string;
};

export type ChoiceOption = {
  id: string;
  questionId: string;
  position: number;
  text: string;
  correct: boolean;
};

export type Question = {
  id: string;
  roundId: string;
  position: number;
  type: QuestionType;
  text: string;
  /** Textantwort (offene Frage). Bei Multiple Choice ungenutzt – die richtige Option ist die Antwort. */
  answer: string;
  /** Nur bei Multiple Choice befüllt, in Reihenfolge. */
  options: ChoiceOption[];
};

export type RoundWithQuestions = Round & { questions: Question[] };
export type QuizTree = Quiz & { rounds: RoundWithQuestions[] };

export type QuizSummary = {
  id: string;
  title: string;
  updatedAt: string;
  roundCount: number;
  questionCount: number;
};

export type QuizPatch = Partial<Pick<Quiz, 'title' | 'intro' | 'outro'>>;
export type RoundPatch = Partial<Pick<Round, 'title' | 'intro'>>;
export type QuestionPatch = Partial<Pick<Question, 'text' | 'answer'>>;
export type OptionPatch = Partial<Pick<ChoiceOption, 'text'>>;

/** a, b, c, … für Optionen und Bilder (SPEC §4). */
export const optionLetter = (index: number) => String.fromCharCode(97 + index);
