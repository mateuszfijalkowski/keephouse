// Keephouse: which shop department a product belongs to, so the shopping list reads in the order you walk through a shop.
// Guessed from the name: a few phrases first ("pasta do zębów", "w puszce"), then the first word that matches a stem
// (Polish names lead with the noun: "sok pomidorowy" is a juice), the longest stem winning ("serwetki" over "ser").
// "=word" matches only that exact word. Unknown products go to "Inne", at the end.
'use strict';

const AISLES = [
  ['Warzywa i owoce', `pomidor ogor ogork ziemniak ziemniaczk marchew marchewk cebul czosn papryk salat kapust brokul kalafior
    cukini baklazan =por =pory seler pietruszk koper koperek szczypior rzodkiew burak buraczk dyni dynia fasolk szparag szpinak
    rukol roszpunk jarmuz awokad jablk jablek jablko grusz banan pomarancz mandaryn klementyn cytryn limonk grejpfrut winogron
    truskaw malin borowk jagod sliwk brzoskwin nektaryn =kiwi ananas =mango arbuz melon imbir pieczark grzyb natk kielk rabarbar
    botwin porzeczk wisni czeresn agrest =figi warzyw owoc bazyli mieta kolendr rzezuch`],
  ['Pieczywo', `chleb chlebek bulk bulecz bagiet rogal rogalik croissant chalk bajgl tortill =pita =pity grahamk kajzerk pieczyw
    drozdzowk paczk paczek ciabatt focacci tost`],
  ['Nabiał i jajka', `mlek mleczk jaj =ser =sery =sera serek serki twarog twarozek jogurt kefir maslank smietan mascarpon mozzarel
    =feta =fety parmezan gouda edam cheddar camembert brie ricott halloumi masl margaryn skyr`],
  ['Mięso, ryby, garmażerka', `mies mielon kurczak kurcz indyk indycz wolow wieprzow schab karkowk boczek boczku szynk kielbas parow
    salami kabanos pasztet filet udk udzik skrzydel skrzydelk poledwic losos dorsz tunczyk sledz makrel krewetk ryb golonk zeberk
    watrobk kaszank salceson piers mortadel kacz gesi =gulasz baranin cielecin mintaj pstrag kalmar pierog uszk krokiet nalesnik
    kopytk pyz hummus salatk`],
  ['Mrożonki', 'mrozon =lody =lod frytk pizz nugget'],
  ['Spiżarnia: makaron, ryż, przyprawy', `makaron spaghetti penne fusilli tagliatell lasagn =ryz ryzu kasz kuskus bulgur quinoa =maka
    =maki =mąka cukier cukru =sol =soli pieprz przypraw oregano cynamon kurkum curry kmin majeranek tymianek rozmaryn laurow ziele
    wanili olej oliw ocet octu =sos =sosy =sosu ketchup majonez musztard koncentrat passat przecier fasol ciecierzyc soczewic groch
    kukurydz konserw puszk bulion rosol kostk drozdz budyn galaretk zelatyn otreb sezam siemie chia slonecznik panierk`],
  ['Śniadanie, kawa, herbata', `=kawa =kawy =kawe kawow herbat platk musli granol owsian dzem dzemu =miod =miodu nutell kakao konfitur
    syrop =yerba cappuccino espresso`],
  ['Słodycze i przekąski', `czekolad ciastk ciasto ciasta wafel wafl wafelk baton cukierk zelk chips chrupk paluszk krakers orzech
    orzeszk migdal rodzynk bakali popcorn lizak herbatnik pianki sezamk prazynk nachos draze praliny delicje michalki ptasie`],
  ['Napoje', `=woda =wody =wode wodk sok soki sokow napoj =cola coca pepsi fanta sprite piw =wino =wina lemoniad kompot energetyk tonik
    =nektar izoton whisky prosecco szampan =gin =rum likier oranzad mineraln kombucha`],
  ['Chemia i dom', `papier recznik plyn proszek kapsulk tabletk work worek foli gabk sciereczk scierk zmywak domestos ajax odplamiacz
    plukank zarowk bateri swieczk serwetk wybielacz odswiezacz =mop rekawiczk zapalk zapalniczk filtr`],
  ['Higiena i kosmetyki', `szampon mydl mydel dezodorant antyperspirant krem balsam odzywk maszynk golark wacik patyczk podpask tampon
    wkladk pieluch pampers plastr chusteczk pomadk perfum szczoteczk`],
];
const OTHER = 'Inne';

const PHRASES = [
  ['pasta do zebow', 'Higiena i kosmetyki'], ['zel pod prysznic', 'Higiena i kosmetyki'], ['zel do', 'Higiena i kosmetyki'],
  ['nic dentystyczn', 'Higiena i kosmetyki'], ['plyn do plukania ust', 'Higiena i kosmetyki'], ['plyn micelarn', 'Higiena i kosmetyki'],
  ['bulka tarta', 'Spiżarnia: makaron, ryż, przyprawy'], ['w puszce', 'Spiżarnia: makaron, ryż, przyprawy'],
  ['kiszon', 'Spiżarnia: makaron, ryż, przyprawy'], ['konserwow', 'Spiżarnia: makaron, ryż, przyprawy'],
  ['proszek do pieczenia', 'Spiżarnia: makaron, ryż, przyprawy'], ['suszon', 'Spiżarnia: makaron, ryż, przyprawy'],
  ['papryka slodka', 'Spiżarnia: makaron, ryż, przyprawy'], ['papryka ostra', 'Spiżarnia: makaron, ryż, przyprawy'],
  ['papryka wedzona', 'Spiżarnia: makaron, ryż, przyprawy'], ['mleko kokosowe', 'Spiżarnia: makaron, ryż, przyprawy'],
  ['mleczko kokosowe', 'Spiżarnia: makaron, ryż, przyprawy'],
  ['maslo orzechowe', 'Śniadanie, kawa, herbata'], ['krem czekoladowy', 'Śniadanie, kawa, herbata'], ['krem orzechowy', 'Śniadanie, kawa, herbata'],
  ['na patelni', 'Mrożonki'],
];

const foldPl = (s) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
const STEMS = AISLES.flatMap(([name, words]) => words.split(/\s+/).filter(Boolean)
  .map((w) => (w.startsWith('=') ? { exact: true, stem: foldPl(w.slice(1)), name } : { exact: false, stem: foldPl(w), name })));

function aisleOf(product) {
  const n = foldPl(product);
  const phrase = PHRASES.find(([p]) => n.includes(p));
  if (phrase) return phrase[1];
  for (const word of n.split(/[^a-z]+/).filter(Boolean)) {
    let best = null;
    for (const s of STEMS) {
      if ((s.exact ? word === s.stem : word.startsWith(s.stem)) && (!best || s.stem.length > best.stem.length)) best = s;
    }
    if (best) return best.name;
  }
  return OTHER;
}

/** [[department, items]] in walking order, items keeping their order; `nameOf` reads a product's name from an item. */
function groupByAisle(items, nameOf) {
  const order = [...AISLES.map(([name]) => name), OTHER];
  const groups = new Map();
  for (const item of items) {
    const a = aisleOf(nameOf(item));
    (groups.get(a) || groups.set(a, []).get(a)).push(item);
  }
  return [...groups].sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
}
