import { matchOpenHabits, readTypedTodo } from './typed';

describe('readTypedTodo', () => {
  it('takes what follows "todo"', () => {
    expect(readTypedTodo('todo pozovi mamu ')).toBe('pozovi mamu');
    expect(readTypedTodo('To-do: buy milk')).toBe('buy milk');
  });
  it('wants a title, and the word itself', () => {
    expect(readTypedTodo('todo')).toBeNull();
    expect(readTypedTodo('todos for work')).toBeNull();
    expect(readTypedTodo('buy todo app')).toBeNull();
  });
});

describe('matchOpenHabits', () => {
  const habits = [
    { name: 'Istezanje ujutru' },
    { name: 'Čitanje' },
    { name: 'Pušenje', quit: true },
    { name: 'Čaša vode', target: 8 },
  ];
  const names = (text: string) => matchOpenHabits(text, habits).map(({ name }) => name);

  it('finds a habit by the start of its words, without diacritics', () => {
    expect(names('cit')).toEqual(['Čitanje']);
    expect(names('ujutru iste')).toEqual(['Istezanje ujutru']);
  });
  it('waits for three letters', () => expect(names('is')).toEqual([]));
  it('leaves out what one tap cannot finish', () => {
    expect(names('pusenje')).toEqual([]);
    expect(names('casa')).toEqual([]);
  });
});
