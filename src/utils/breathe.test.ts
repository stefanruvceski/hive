import { breathe } from './breathe';

it('lets other work through, and stops when asked', async () => {
  const order: string[] = [];
  setTimeout(() => order.push('other'), 0);
  await breathe();
  order.push('after');
  expect(order).toEqual(['other', 'after']);
  const stop = new AbortController();
  stop.abort();
  await expect(breathe(stop.signal)).rejects.toMatchObject({ name: 'AbortError' });
});
