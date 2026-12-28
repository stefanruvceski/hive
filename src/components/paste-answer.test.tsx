import { render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';

import { ANSWER_MAX_LENGTH } from '@/utils/claude-answer';

import { PasteAnswer } from './paste-answer';

function Screen() {
  const [answer, setAnswer] = useState('');
  return <PasteAnswer id="things" value={answer} onChange={setAnswer} />;
}

describe('PasteAnswer', () => {
  it('takes a long answer whole, and no more than Hive reads', async () => {
    await render(<Screen />);
    const user = userEvent.setup();
    const long = 'x'.repeat(30_000);
    await user.paste(screen.getByLabelText('Answer'), long);
    expect(screen.getByTestId('things-answer')).toHaveDisplayValue(long);
    expect(screen.getByTestId('things-answer')).toHaveProp('maxLength', ANSWER_MAX_LENGTH);
    expect(screen.getByRole('heading', { name: 'Claude’s answer' })).toBeOnTheScreen();
  });
});
