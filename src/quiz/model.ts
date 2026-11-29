/** Fragetypen (SPEC §4). */
export type QuestionType = 'open' | 'choice' | 'image' | 'video' | 'sound';

/** Fragetypen mit genau einem Medium (`Question.mediaId`). */
export const isMediaQuestion = (type: QuestionType): type is 'video' | 'sound' => type === 'video' || type === 'sound';

/** Multiple Choice: 2–6 Optionen, genau eine richtig (SPEC §4). */
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;

/** Bildfrage: 1–6 Bilder (SPEC §4). */
export const MAX_IMAGES = 6;

export type QuestionImage = {
  id: string;
  questionId: string;
  position: number;
  mediaId: string;
  /** Pflicht-Antwort zu diesem Bild (SPEC §4). */
  answer: string;
};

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
  /** Textantwort (offene Frage, Video, Sound). Bei Multiple Choice ungenutzt – die richtige Option ist die Antwort. */
  answer: string;
  /** Video- bzw. Audiodatei bei Video-/Soundfragen, sonst `null`. */
  mediaId: string | null;
  /** Nur bei Multiple Choice befüllt, in Reihenfolge. */
  options: ChoiceOption[];
  /** Nur bei Bildfragen befüllt, in Reihenfolge. */
  images: QuestionImage[];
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
export type ImagePatch = Partial<Pick<QuestionImage, 'answer'>>;

/** a, b, c, … für Optionen und Bilder (SPEC §4). */
export const optionLetter = (index: number) => String.fromCharCode(97 + index);

/**
 * Inhalt eines Quiz ohne IDs und Positionen (Reihenfolge = Array-Reihenfolge).
 * Grundlage für Export/Import: beim Anlegen entstehen immer neue IDs (SPEC §2).
 */
export type QuizContent = {
  title: string;
  intro: string;
  outro: string | null;
  rounds: {
    title: string;
    intro: string;
    questions: {
      type: QuestionType;
      text: string;
      answer: string;
      mediaId: string | null;
      options: { text: string; correct: boolean }[];
      images: { mediaId: string; answer: string }[];
    }[];
  }[];
};

export const toQuizContent = (tree: QuizTree): QuizContent => ({
  title: tree.title,
  intro: tree.intro,
  outro: tree.outro,
  rounds: tree.rounds.map((r) => ({
    title: r.title,
    intro: r.intro,
    questions: r.questions.map((q) => ({
      type: q.type,
      text: q.text,
      answer: q.answer,
      mediaId: q.mediaId,
      options: q.options.map((o) => ({ text: o.text, correct: o.correct })),
      images: q.images.map((i) => ({ mediaId: i.mediaId, answer: i.answer })),
    })),
  })),
});
