import { merge, rename } from './aliases';
import { brandOf, shopKey, shopName, shopOf, shortCompany, shopTitle } from './shop-brands';

const r = (over: Partial<Parameters<typeof shopKey>[0]> = {}) => ({
  company: 'Pekara Kod Mike',
  shop: '1-Centar',
  tin: '101',
  ...over,
});

describe('shop-brands', () => {
  it('knows chains by company or shop name, in either script', () => {
    expect(brandOf('Delhaize Serbia doo', null)).toBe('Maxi');
    expect(brandOf('Mercator-S doo', '303-Idea Centar')).toBe('Idea');
    expect(brandOf('Друштво Нафтна индустрија Србије', null)).toBe('NIS');
    expect(brandOf('Pekara Kod Mike', 'Centar')).toBeNull();
  });

  it('cleans shop and company names', () => {
    expect(shopName('1037044-Bs Novi Sad 1')).toBe('Bs Novi Sad 1');
    expect(shopName('  ')).toBeNull();
    expect(shortCompany('Dexy Co Kids Doo', null)).toBe('Dexy Co Kids');
    expect(shopTitle({ company: null, shop: null })).toBe('Receipt');
  });

  it('files shops by company tax number, not branch', () => {
    expect(shopKey(r())).toBe('pib:101');
    expect(shopKey(r({ shop: '2-Liman' }))).toBe('pib:101');
    expect(shopKey(r({ company: 'Delhaize Serbia doo', tin: '5' }))).toBe('Maxi');
    expect(shopKey(r({ tin: null }))).toBe('Pekara Kod Mike');
  });

  it('applies hand merges and names on top', () => {
    expect(shopOf(r(), rename([], 'pib:101', 'Kod Mike'))).toEqual(['pib:101', 'Kod Mike']);
    const g = rename(merge([], 'pib:101', 'pib:202'), 'pib:101', 'Mike');
    expect(shopOf(r({ tin: '202' }), g)).toEqual(['pib:101', 'Mike']);
  });
});

describe('one name per company', () => {
  const nis = (shop: string, company = 'Naftna industrija Srbije A.D. Novi Sad') => ({
    company,
    shop,
    tin: '104052135',
  });

  it('names every NIS receipt NIS, whatever the branch or the printed company', () => {
    expect(shopTitle(nis('1206824-BS Ruma 1'))).toBe('NIS');
    expect(shopTitle(nis('1234 - BS BEOGRAD 5', 'Something else d.o.o.'))).toBe('NIS');
    expect(shopTitle({ company: null, shop: null, tin: '104052135' })).toBe('NIS');
  });

  it('falls back to the cleaned company name, not the branch', () => {
    const a = {
      company: 'Pekara Zlatni klas D.O.O. Ruma',
      shop: '1-Pekara Ruma 1',
      tin: '100000001',
    };
    const b = { ...a, shop: '2-Pekara Sabac 2' };
    expect(shopTitle(a)).toBe('Pekara Zlatni klas');
    expect(shopTitle(b)).toBe(shopTitle(a));
  });

  it('uses the branch only when nothing else is known', () => {
    expect(shopTitle({ company: null, shop: '77 - Kiosk Sabac', tin: null })).toBe('Kiosk Sabac');
  });
});

describe('names other firms share', () => {
  it('does not take an unrelated firm for a chain', () => {
    expect(brandOf('EKO PROMET DOO', '1-Eko promet')).toBeNull();
    expect(brandOf('DM INŽENJERING DOO', null)).toBeNull();
    expect(brandOf('METRO GRADNJA PR', null)).toBeNull();
    expect(brandOf('TEMPO TRADE DOO', null)).toBeNull();
    expect(brandOf('VILA LAGUNA DOO', null)).toBeNull();
  });

  it('still knows the chains themselves', () => {
    expect(brandOf('EKO SERBIA A.D. BEOGRAD', null)).toBe('EKO');
    expect(brandOf(null, '12-EKO 105')).toBe('EKO');
    expect(brandOf('dm drogerie markt d.o.o.', null)).toBe('dm');
    expect(brandOf('METRO CASH & CARRY DOO BEOGRAD', null)).toBe('Metro');
    expect(brandOf('MOL SERBIA DOO', null)).toBe('MOL');
    expect(brandOf('CORAL SRB DOO', null)).toBe('Coral');
    expect(brandOf('AMAN DOO', null)).toBe('Aman');
    expect(brandOf('LAGUNA DOO BEOGRAD', null)).toBe('Laguna');
    expect(brandOf('TEMPO', null)).toBe('Tempo');
  });
});
