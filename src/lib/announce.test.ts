import { AccessibilityInfo } from 'react-native';

import { announce } from './announce';

const speak = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');

beforeEach(() => speak.mockReset());

describe('announce', () => {
  it('has the screen reader say the message after what it is saying', () => {
    announce('Backed up.');
    expect(speak).toHaveBeenCalledWith('Backed up.', { queue: true });
  });

  it('stays silent for an empty message and never throws', () => {
    announce(' ');
    expect(speak).not.toHaveBeenCalled();
    speak.mockImplementation(() => {
      throw new Error('no native module');
    });
    expect(() => announce('Hi')).not.toThrow();
  });
});
