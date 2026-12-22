// Program logos, fetched once and bundled so the app never contacts anyone to draw a card.
// Metro requires static paths, hence the list. A program without a file shows initials.
// The face draws them about 24 pt wide, 72 pixels on most phones: files under 48 pixels came out
// as a blur, so those programs (Idea, dr.Max, Lilly, H&M…) show initials until there is a better one.

import { type ImageSource } from 'expo-image';

export const cardLogos: Record<string, ImageSource> = {
  SuperKartica: require('../../../../../assets/card-logos/SuperKartica.png'),
  'Lidl Plus': require('../../../../../assets/card-logos/Lidl.png'),
  'Moj Maxi': require('../../../../../assets/card-logos/MojMaxi.png'),
  'DIS Naša kartica': require('../../../../../assets/card-logos/DIS.png'),
  'Metro klub prijatelja': require('../../../../../assets/card-logos/Metro.png'),
  'moj dm': require('../../../../../assets/card-logos/MojDm.png'),
  'Benu Plus': require('../../../../../assets/card-logos/Benu.png'),
  'Galen Pharm': require('../../../../../assets/card-logos/Galen.png'),
  'Apoteka Janković': require('../../../../../assets/card-logos/Jankovic.png'),
  "L'Occitane": require('../../../../../assets/card-logos/LOccitane.png'),
  'Laguna klub čitalaca': require('../../../../../assets/card-logos/Laguna.png'),
  'Ciciban klub': require('../../../../../assets/card-logos/Ciciban.png'),
  'GameS Privilege': require('../../../../../assets/card-logos/Games.png'),
  'Game Centar Klan': require('../../../../../assets/card-logos/GameCentar.png'),
  'Crafter Craftica': require('../../../../../assets/card-logos/Crafter.png'),
  'Tref Sport VIP klub': require('../../../../../assets/card-logos/Tref.png'),
  'Office Shoes': require('../../../../../assets/card-logos/OfficeShoes.png'),
  Shoestar: require('../../../../../assets/card-logos/Shoestar.png'),
  'Peek&Cloppenburg': require('../../../../../assets/card-logos/Peek.png'),
  'Gigatron baš tvoja': require('../../../../../assets/card-logos/Gigatron.png'),
  'IKEA Family': require('../../../../../assets/card-logos/Ikea.png'),
  Simpo: require('../../../../../assets/card-logos/Simpo.png'),
  'Lesnina XXXL': require('../../../../../assets/card-logos/Lesnina.png'),
  'Forma Ideale': require('../../../../../assets/card-logos/FormaIdeale.png'),
  'Sani Optik': require('../../../../../assets/card-logos/SaniOptik.png'),
  'MOL Move': require('../../../../../assets/card-logos/Mol.png'),
  'OMV MyStation': require('../../../../../assets/card-logos/Omv.png'),
  'NIS Sa nama': require('../../../../../assets/card-logos/Nis.png'),
  'Galerija Beograd': require('../../../../../assets/card-logos/Galerija.png'),
  "My McDonald's Rewards": require('../../../../../assets/card-logos/McDonalds.png'),
  'Srbija Voz SRB PLUS': require('../../../../../assets/card-logos/SrbijaVoz.png'),
};
