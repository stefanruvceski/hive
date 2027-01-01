// The cases that come with Hive, in Serbian: they are for the people at the user's table (ADR 0017).
// `{1}` is the murderer; how a case is built is in mystery.ts.
//
// To keep every sentence right for any name and anyone: a name stands only where it does something
// ("{1} ulazi"), and it does so in the present tense. Each witness can say what they saw only by giving
// away a little of what they hide, and no clue is enough without them.
import type { MysteryCase } from './mystery';

export const mysteryCases = {
  mile: {
    title: 'Ko je ubio ujaka Mileta?',
    teaser: 'Porodični ručak, nestanak struje i jedna čašica previše.',
    story: [
      'Subota, porodični ručak na vikendici. Ujak Mile ima sedamdeset godina, dva stana, jednu vikendicu i nijednu lepu reč.',
      'U 21:30 kucne kašikom o čašu: „Sutra idem kod notara. Da vidite kome ostavljam vikendicu.“',
      'U 22:00 nestaje struja. Deset minuta mraka. Kad se svetlo vrati, Mile sedi u fotelji i ćuti. Svi misle da spava.',
      'U 22:30 tetka Rada ga drmne za rame. Mile ne spava. Pored njega je prazna čašica, a ubica je za ovim stolom.',
    ],
    roles: [
      {
        hides:
          'Mile vikendicu ostavlja lovačkom društvu, a ti je već dve godine krečiš o svom trošku. U 21:10 uzimaš otrov za krtice iz šupe. U mraku mu podmećeš čašicu.',
        knows: [
          'Pre toga, oko 21:00, mesiš pogaču. Nadaš se da to niko ne pamti.',
          'I {2} celo veče ima bele prste, od uštipaka.',
        ],
        says: 'Reci da za vreme mraka držiš sveću u hodniku.',
      },
      {
        hides:
          'Duguješ Miletu 300 evra. Priznanicu tražiš po njegovom sakou, a u mraku je guraš u peć.',
        knows: [
          '21:20, dok u hodniku pretresaš sako: {1} ulazi iz dvorišta. Napolju pljušti, cipele su pune blata.',
          'Celo veče jedeš uštipke sa šećerom u prahu. Prsti su ti beli.',
        ],
        says: 'Reci da za vreme mraka stojiš kraj prozora i gledaš oluju.',
      },
      {
        hides:
          'Pišeš notaru anonimna pisma: Mile nije pri sebi i ne sme ništa da potpiše. Zato ti treba njegova lična karta.',
        knows: [
          '21:00, dok u kuhinji preturaš po fiokama: {1} mesi pogaču. Ruke su bele do lakata.',
          'Za vreme mraka {4} stoji pored tebe i psuje elektrodistribuciju.',
        ],
        says: 'Reci da u 21:00 zoveš taksi iz sobe.',
      },
      {
        hides: 'Preko oglasa prodaješ Miletove lovačke puške. On to ne zna.',
        knows: [
          '21:10, dok u dnevnoj sobi slikaš pušku iznad kamina: {2} jede uštipke. Šećer u prahu je svuda.',
          'Za vreme mraka {3} stoji pored tebe i zvecka nečim po džepovima.',
        ],
        says: 'Reci da celo veče gledaš utakmicu na telefonu.',
      },
      {
        hides: 'Potajno vodiš blagajnu lovačkog društva. Znaš da vikendica ide njima.',
        knows: [
          'Dve osobe se nadaju vikendici: {1} i {3}. Obe greše.',
          '20:45, kad u šupi ostavljaš lovačku zastavu: ključ je čist, a otrov za krtice je na polici.',
        ],
        says: 'Reci da za vreme mraka tražiš baterijsku lampu.',
      },
      {
        hides: 'U mraku iz frižidera jedeš tortu za sutra. Celu.',
        knows: [
          '22:02, dok stojiš kod frižidera: čuješ kako se otvaraju vrata od peći. Neko nešto pali.',
          'U mraku niko ne traži lampu. {5} šapuće na telefon: „Naša je, sutra potpisuje.“',
        ],
        says: 'Reci da za vreme mraka sediš za stolom i čekaš svetlo.',
      },
    ],
    clues: [
      'Mile celo veče pije samo šljivu, a prazna čašica miriše na dunju. U njoj je i otrov za krtice. Otrov stoji u šupi, a šupa se zaključava.',
      'Ključ od šupe visi u hodniku, na svom mestu. Na njemu je beo prah.',
      'Tetka Rada liže prst i proba prah sa ključa. Nije sladak.',
    ],
    solution: [
      'Oko 21:00 {1} mesi pogaču. Sa rukama punim brašna otključava šupu, uzima otrov za krtice i vraća se po kiši. U mraku je dovoljna jedna čašica.',
      'Šećer sa uštipaka bi bio sladak. Brašno nije.',
      'Razlog: Mile vikendicu ostavlja lovačkom društvu, a {1} je kreči već dve godine.',
    ],
  },
  svadba: {
    title: 'Tišina na svadbi',
    teaser: 'Harmonikaš svira četvrti sat bez pauze. Onda muzika prestane.',
    story: [
      'Svadba pod šatorom, trista zvanica. Harmonikaš Gagi svira četvrti sat bez pauze i odbija sve molbe. Naročito onu da stane.',
      'U 23:10 muzika prestaje. Prvo se svi obraduju.',
      'U 23:20 konobar nalazi Gagija iza šatora. Ima čvorugu veličine dunje i nema puls. Harmonika je dobro.',
      'U 23:10 nekoliko ljudi nije pod šatorom. Svi oni sede za ovim stolom.',
    ],
    roles: [
      {
        hides:
          'Pet puta moliš Gagija za jednu pesmu za svoju babu. Pet puta svira Moravac. U 23:10 ga iza šatora udaraš poslužavnikom od torte.',
        knows: [
          'Cipele te žuljaju, pa ih u 22:20 ostavljaš pod stolom. Na palcu leve noge imaš flaster.',
          'I {2} igra bez cipela. To može da ti koristi.',
        ],
        says: 'Reci da u 23:10 stojiš u redu za toalet.',
      },
      {
        hides: 'Mladina cipela je u tvojoj torbi. Za otkup tražiš 200 evra.',
        knows: [
          '22:30, dok se pod stolom šunjaš ka mladinoj cipeli: tamo već stoji jedan par, tačno ispod stolice na kojoj sedi {1}.',
          'Svoje cipele skidaš da te niko ne čuje. Posle igraš bez njih.',
        ],
        says: 'Reci da u 23:10 tražiš svoju jaknu.',
      },
      {
        hides: 'Iz kutije za koverte uzimaš tri. Samo pozajmljuješ.',
        knows: [
          '22:15, dok kod šanka otvaraš prvu kovertu: {1} traži od konobara flaster.',
          '23:10, dok stojiš kod kutije: {4} prolazi pored tebe i vuče punu kofu vode.',
        ],
        says: 'Reci da u 23:10 pišeš čestitku.',
      },
      {
        hides:
          'Mladin otac ti plaća da vino razblažuješ vodom. Posle 22:00 je više voda nego vino.',
        knows: [
          '22:40, dok sipaš vodu u bokale: {2} igra kolo bez cipela.',
          '23:10, dok nosiš novu kofu: {3} stoji pored kutije za koverte. Malo predugo.',
        ],
        says: 'Reci da u 23:10 pomažeš konobarima oko leda.',
      },
      {
        hides: 'Niko te nije pozvao. Ti si stara ljubav jednog od mladenaca.',
        knows: [
          '22:50, dok se kriješ iza bine: Gagi se žali da mu neko pet puta traži istu pesmu za babu.',
          'Gagija te večeri popreko gledaju {1} i {4}.',
        ],
        says: 'Reci da te je pozvala druga strana, koja god da je.',
      },
      {
        hides: 'U kombiju jedeš svadbeno prase pre mladenaca. Fali mu cela plećka.',
        knows: [
          '23:15, iz kombija: neko na česmi pere nešto veliko i okruglo. Onda trči, a stopala šljapkaju po blatu.',
          'Pitaš tri tetke ko je {5}. Nijedna ne zna.',
        ],
        says: 'Reci da u 23:10 spavaš u kolima.',
      },
    ],
    clues: [
      'Gagi u kosi ima šlag. Poslužavnika od svadbene torte nema nigde.',
      'Poslužavnik je nađen pored česme iza šatora. Opran je. U blatu oko česme su otisci bosih nogu.',
      'Najbolji otisak je od leve noge. Na palcu se lepo vidi flaster.',
    ],
    solution: [
      'U 22:15 {1} dobija flaster od konobara i ostavlja cipele pod stolom. U 23:10 udara Gagija poslužavnikom, a onda ga pere na česmi i ostavlja otiske u blatu.',
      'Bez cipela igra i {2}, ali bez flastera.',
      'Razlog: pet puta ista molba za babinu pesmu, pet puta Moravac.',
    ],
  },
  lift: {
    title: 'Lift ne radi',
    teaser: 'Predsednik zgrade diže cenu lifta. Lift ima drugi plan.',
    story: [
      'Zgrada od šest spratova, osamdeset stanara i jedan predsednik: Radiša. Radiša ima pečat, registrator i mišljenje o svemu.',
      'Danas u podne lepi obaveštenje: lift poskupljuje, mačke idu napolje, a od ponedeljka se plaća i svetlo u hodniku.',
      'U 20:00 lift staje između trećeg i četvrtog sprata. Kad ga otvore, Radiša leži na podu. Kosa mu se dimi, a prst mu je još na dugmetu.',
      'Neko je na dugme doveo struju. Ta osoba živi u ovoj zgradi i sedi za ovim stolom.',
    ],
    roles: [
      {
        hides:
          'Radiša hoće da izbaci mačke sa stepeništa, a Žućko ti je najbolji prijatelj. U 19:25 skidaš tuđe lampice iz hodnika, u podrumu sečeš kabl i vezuješ ga za dugme lifta.',
        knows: [
          'Žućko ti stalno spava na jakni. Narandžaste dlake su svuda.',
          'I {4} krije mačku. Crnu, ali to ne moraš da kažeš.',
        ],
        says: 'Reci da od 19:00 do 20:00 gledaš seriju.',
      },
      {
        hides: 'Lampice u hodniku su tvoje. Već godinu dana za njih kradeš struju od zgrade.',
        knows: [
          '19:30: lampice se gase. Izlaziš u hodnik, a njih nema.',
          'U istom trenutku {1} silazi ka podrumu sa punom kesom.',
        ],
        says: 'Reci da lampice rade na baterije.',
      },
      {
        hides:
          'Ti pišeš anonimne poruke na oglasnoj tabli. Radiša od juče upoređuje rukopise svih stanara.',
        knows: [
          '18:50, dok na stepeništu lepiš novu poruku: {1} hrani veliku narandžastu mačku.',
          'Od 19:15 do 20:00 {4} sedi kod tebe na kafi i ogovara Radišu.',
        ],
        says: 'Reci da tablu nikad ne čitaš.',
      },
      {
        hides: 'Stan bez prijave izdaješ turistima, na dan. U njemu kriješ i crnu mačku.',
        knows: [
          '19:10, dok unosiš tuđe kofere: lampice u hodniku još svetle. {2} ih stalno popravlja.',
          'Od 19:15 do 20:00 {3} ti kuva kafu i pita koliko primaš po noći.',
        ],
        says: 'Reci da su ljudi sa koferima tvoja rodbina.',
      },
      {
        hides: 'Ti bušiš zidove nedeljom u sedam ujutru.',
        knows: [
          '19:40, dok u podrumu kriješ bušilicu: na podu su makaze i iskidane lampice. Nema nikoga.',
          '{2} ima iste takve makaze.',
        ],
        says: 'Reci da nemaš bušilicu.',
      },
      {
        hides: 'Smeće noću bacaš kroz prozor, sa petog sprata.',
        knows: [
          '19:35, dok proveravaš gde je kesa pala: narandžasta mačka sedi pred vratima podruma i mjauče, kao da nekoga čeka.',
          '19:45: {5} izlazi iz podruma i nešto krije pod jaknom.',
        ],
        says: 'Reci da kesa pod prozorom nije tvoja.',
      },
    ],
    clues: [
      'Za dugme lifta je vezan kabl od novogodišnjih lampica, onih iz hodnika.',
      'Kabl je isečen u podrumu, između 19:30 i 19:40.',
      'Pod izolir-trakom je zalepljena dlaka. Mačja, narandžasta.',
    ],
    solution: [
      'U 19:25 {1} skida lampice iz hodnika, u 19:30 silazi u podrum i seče kabl. Do 20:00 dugme lifta je pod strujom, a Radiša uvek vozi lift jer ga, kako kaže, plaća.',
      '{2} ima lampice, {4} ima mačku. Ali narandžasta mačka spava samo na jednoj jakni.',
      'Razlog: Radiša hoće da izbaci mačke, a Žućko nema drugu kuću.',
    ],
  },
} satisfies Record<string, MysteryCase>;

export type MysteryCaseId = keyof typeof mysteryCases;
export const mysteryCaseIds = Object.keys(mysteryCases) as MysteryCaseId[];
