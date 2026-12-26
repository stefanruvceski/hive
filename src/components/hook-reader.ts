import type { ReactNode } from 'react';

type ReaderProps<Input, Result> = { input: Input; render: (result: Result) => ReactNode };

const readers = new WeakMap<object, unknown>();

/**
 * A component that calls one hook of an app and hands its result to `render`, made once per hook.
 * The screen itself then calls no hook it was given, which React Compiler can't compile. Use it with
 * `createElement`: the lint can't see that the same hook always gets the same component back.
 */
export function readerFor<Input, Result>(
  useHook: (input: Input) => Result,
): (props: ReaderProps<Input, Result>) => ReactNode {
  const known = readers.get(useHook);
  if (known) return known as (props: ReaderProps<Input, Result>) => ReactNode;
  const HookReader = ({ input, render }: ReaderProps<Input, Result>) => render(useHook(input));
  readers.set(useHook, HookReader);
  return HookReader;
}
