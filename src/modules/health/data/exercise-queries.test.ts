import { QueryClient } from '@tanstack/react-query';

import { exerciseQuery } from './exercise-queries';

describe('exerciseQuery', () => {
  const read = (id: string) => new QueryClient().fetchQuery(exerciseQuery(id));

  it('brings the steps and the baked movement together', async () => {
    const swing = await read('kb-swing');
    expect(swing?.steps.length).toBeGreaterThan(2);
    expect(swing?.tracks).toBeDefined();
  });

  it('knows nothing about an exercise that does not exist', async () => {
    expect(await read('nope')).toBeNull();
  });
});
