import { saveErrorText, SplitInputError } from './errors';

describe('saveErrorText', () => {
  it('shows our own reasons and hides anything else', () => {
    expect(saveErrorText(new SplitInputError('Name the group.'))).toBe('Name the group.');
    expect(saveErrorText(new Error('SQLITE_CONSTRAINT: FOREIGN KEY constraint failed'))).toBe(
      'Could not save. Try again.',
    );
    expect(saveErrorText('nope')).toBe('Could not save. Try again.');
  });
});
