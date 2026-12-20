// What a fuel line on a Serbian receipt is called, shared by Wallet (fuel stats) and Money
// (fuel category for imported receipts). Pure; tested in fuel.test.ts.

/** Fuel product names as printed (Latin; run Cyrillic through a transliteration first). */
export const FUEL_ITEM =
  /\b(DIZEL|DIESEL|BENZIN|BMB|TNG|LPG|AUTO ?GAS|CNG|GORIVO|EVRO ?(DIZEL|PREMI\w+|\d{2,3})|EURO ?(DIESEL|\d{2,3})|G-DRIVE|Q ?MAX|MAXXMOTION|ULTIMATE|V-POWER)\b/i;

export const isFuelName = (name: string) => FUEL_ITEM.test(name);
