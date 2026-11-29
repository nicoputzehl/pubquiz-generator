/** Fragetypen. Weitere (MC, Bild, Video, Sound) folgen in späteren Etappen. */
export type QuestionType = 'open';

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

export type Question = {
  id: string;
  roundId: string;
  position: number;
  type: QuestionType;
  text: string;
  answer: string;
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
