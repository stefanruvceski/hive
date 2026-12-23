import { readTypedWeight } from './typed-weight';

describe('readTypedWeight', () => {
  it.each([
    ['82.4 kg', 82.4],
    ['82,4kg', 82.4],
    ['Weight 82', 82],
    ['Kilaža 82,4 kg', 82.4],
    ['težina 101', 101],
  ])('reads %s', (text, kg) => expect(readTypedWeight(text)).toBe(kg));

  it.each(['82', '16 kg swing', '5 kg', 'coffee 350', ''])('leaves "%s" alone', (text) =>
    expect(readTypedWeight(text)).toBeNull(),
  );
});
