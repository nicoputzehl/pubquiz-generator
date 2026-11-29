import { t } from '../strings/de';
import { fieldId } from './fieldIds';
import { optionLetter, type Question, type QuizTree } from './model';

export type Problem = {
  /** Eindeutig, stabil – für React-Keys. */
  key: string;
  /** „Runde 2 · Frage 3“ */
  where: string;
  message: string;
  /** DOM-ID des Feldes, zu dem gesprungen wird. */
  target: string;
};

const blank = (s: string | null | undefined) => !s || !s.trim();

/**
 * Prüft, ob ein Quiz präsentiert werden kann (SPEC §5). Leere Liste = alles in Ordnung.
 * Entwürfe dürfen unvollständig sein – nur das Präsentieren wird gesperrt.
 */
export function validateQuiz(quiz: QuizTree): Problem[] {
  const problems: Problem[] = [];
  const v = t.validation;

  if (quiz.rounds.length === 0) {
    problems.push({ key: 'quiz-no-rounds', where: v.whereQuiz, message: v.noRounds, target: fieldId.addRound() });
  }

  quiz.rounds.forEach((round, ri) => {
    const roundWhere = v.whereRound(ri + 1);
    if (round.questions.length === 0) {
      problems.push({ key: `round-${round.id}-empty`, where: roundWhere, message: v.roundEmpty, target: fieldId.round(round.id) });
    }
    round.questions.forEach((q, qi) => {
      const where = v.whereQuestion(ri + 1, qi + 1);
      const add = (suffix: string, message: string, target: string) => problems.push({ key: `${q.id}-${suffix}`, where, message, target });
      validateQuestion(q, add);
    });
  });

  return problems;
}

function validateQuestion(q: Question, add: (suffix: string, message: string, target: string) => void) {
  const v = t.validation;
  if (blank(q.text)) add('text', v.questionText, fieldId.questionText(q.id));

  switch (q.type) {
    case 'open':
      if (blank(q.answer)) add('answer', v.answer, fieldId.questionAnswer(q.id));
      break;

    case 'choice':
      q.options.forEach((o, i) => {
        if (blank(o.text)) add(`option-${o.id}`, v.optionEmpty(optionLetter(i)), fieldId.optionText(o.id));
      });
      if (q.options.length > 0 && !q.options.some((o) => o.correct)) {
        add('correct', v.noCorrect, fieldId.optionCorrect(q.options[0].id));
      }
      break;

    case 'image': {
      if (q.images.length === 0) add('images', v.noImages, fieldId.questionImages(q.id));
      const labelled = q.images.length >= 2;
      q.images.forEach((img, i) => {
        if (blank(img.answer)) add(`image-${img.id}`, v.imageAnswer(labelled ? optionLetter(i) : null), fieldId.imageAnswer(img.id));
      });
      break;
    }

    case 'video':
    case 'sound':
      if (!q.mediaId) add('media', v.noMedia[q.type], fieldId.questionMedia(q.id));
      if (blank(q.answer)) add('answer', v.answer, fieldId.questionAnswer(q.id));
      break;
  }
}
