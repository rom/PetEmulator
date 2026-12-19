// Professor Quizzleworth's questions: animal facts, nonsense and the
// occasional trick question. The text is in the language catalogue
// ("questions": [question, right answer, wrong, wrong, wrong]); the answers
// are shuffled when asked.

import { list } from './i18n.js';

export function pickQuestions(r, count) {
  const qs = r.shuffle(list('questions')).slice(0, count);
  return qs.map(([q, right, ...wrong]) => {
    const answers = r.shuffle([right, ...wrong]);
    return { q, answers, correct: answers.indexOf(right) };
  });
}

export const rightLines = () => list('quizRight');
export const wrongLines = () => list('quizWrong');
