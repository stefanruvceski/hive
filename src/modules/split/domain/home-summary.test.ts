import { splitHomeSummary } from './home-summary';

describe('splitHomeSummary', () => {
  it('nudges when nothing is shared yet', () => {
    expect(splitHomeSummary(null, 0)).toMatchObject({ headline: 'Nothing shared yet' });
  });

  it('leads with what I am owed and adds what I owe', () => {
    const summary = splitHomeSummary(
      { owed: new Map([['RSD', 50_000]]), owe: new Map([['EUR', 1250]]) },
      2,
    );
    expect(summary).toMatchObject({ headline: 'You are owed 500 RSD', body: 'You owe 12.50 EUR' });
  });

  it('says when everything is settled', () => {
    expect(splitHomeSummary({ owed: new Map(), owe: new Map() }, 1)).toMatchObject({
      headline: 'All settled up',
      body: 'In 1 group',
    });
  });
});
