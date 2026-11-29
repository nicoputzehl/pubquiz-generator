/**
 * Stabile DOM-IDs der Editor-Felder. Die Problemliste der Validierung springt über diese IDs
 * zum betroffenen Feld (SPEC §5).
 */
export const fieldId = {
  addRound: () => 'quiz-add-round',
  round: (roundId: string) => `round-${roundId}`,
  questionText: (questionId: string) => `question-${questionId}-text`,
  questionAnswer: (questionId: string) => `question-${questionId}-answer`,
  questionImages: (questionId: string) => `question-${questionId}-images`,
  questionMedia: (questionId: string) => `question-${questionId}-media`,
  optionText: (optionId: string) => `option-${optionId}-text`,
  optionCorrect: (optionId: string) => `option-${optionId}-correct`,
  imageAnswer: (imageId: string) => `image-${imageId}-answer`,
};
