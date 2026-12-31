import { type BookProblem, problemText } from './problems';

type Added = {
  added: readonly { id: string; title: string }[];
  already: readonly string[];
  refused: readonly { name: string; problem: BookProblem }[];
};

/** One line about files that were taken in: what was refused matters most. Pure; tested. */
export function addedText({ added, already, refused }: Added): string {
  const [problem] = refused;
  const [only] = added;
  const files = added.length + already.length + refused.length;
  if (problem && files === 1) return problemText[problem.problem];
  const parts = [
    added.length === 1 && only ? `${only.title} is on your shelf.` : '',
    added.length > 1 ? `${added.length} files are on your shelf.` : '',
    already.length > 0
      ? files === 1
        ? 'It was on your shelf already.'
        : `${already.length} ${already.length === 1 ? 'was' : 'were'} there already.`
      : '',
    refused.length === 1 && problem ? `${problem.name}: ${problemText[problem.problem]}` : '',
    refused.length > 1 ? `${refused.length} could not be added.` : '',
  ];
  return parts.filter(Boolean).join(' ');
}
