// Drawings used until a place has a visitor photo. The drawing follows what the place is known for,
// so a list of restaurants does not repeat one picture. a = marigold, b = dark, w = white (see style.css).
const sea = '<path d="M0 66q15-8 30 0t30 0 30 0 30 0v24H0z" class="b"/>';
const palm = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-2 0q4 16 0 34h6q2-18-2-34z" class="w"/><path d="M0 2q-10-12-22-4 10-1 14 6-8 0-10 9 8-7 18-7zM0 2q10-12 22-4-10-1-14 6 8 0 10 9-8-7-18-7z" class="a"/></g>`;
const tree = (x, y, c = 'b') => `<path d="M${x - 2} ${y + 20}h4v20h-4z" class="${c}"/><ellipse cx="${x}" cy="${y + 10}" rx="12" ry="16" class="${c}"/>`;

const drawings = {
  food: '<circle cx="60" cy="46" r="31" class="w"/><circle cx="60" cy="46" r="21" class="b"/><path d="M16 18h3v18h-3zM22 18h3v18h-3zM28 18h3v18h-3zM16 34h15v6h-5v34h-5V40h-5z" class="a"/><path d="M94 18q12 6 10 32h-5v24h-5z" class="a"/>',
  kacchi: '<circle cx="60" cy="96" r="58" class="b"/><path d="M22 50h76a38 30 0 0 1-76 0z" class="a"/><path d="M30 50q6-22 20-15 8-16 22-5 16-4 18 20z" class="w"/><circle cx="50" cy="42" r="4" class="b"/><circle cx="68" cy="38" r="4" class="b"/>',
  handi: '<path d="M0 74h120v16H0z" class="b"/><path d="M18 46h84v7H18z" class="b"/><path d="M27 42h66q8 38-20 38H47q-28 0-20-38z" class="a"/><path d="M26 39q34-26 68 0z" class="w"/><circle cx="60" cy="22" r="4.500" class="w"/>',
  borhani: '<circle cx="50" cy="98" r="56" class="b"/><path d="M12 50h58a29 27 0 0 1-58 0z" class="a"/><path d="M18 50q5-18 16-12 8-14 18-4 12-2 13 16z" class="w"/><circle cx="36" cy="43" r="3.500" class="b"/><path d="M78 22h28l-4 55H82z" class="w"/><path d="M80.500 36h23l-2.700 37H83.300z" class="a"/>',
  polao: '<ellipse cx="60" cy="66" rx="48" ry="14" class="b"/><ellipse cx="60" cy="63" rx="44" ry="11" class="w"/><path d="M26 61q8-24 24-20 10-14 24 0 16-2 20 20z" class="a"/><g transform="rotate(-28 62 38)"><ellipse cx="56" cy="38" rx="17" ry="11" class="b"/><path d="M71 35.500h16v5H71z" class="w"/><circle cx="88" cy="35" r="4" class="w"/><circle cx="88" cy="41" r="4" class="w"/></g>',
  kebab: '<path d="M0 78h120v12H0z" class="b"/>' + [18, 38, 58].map((y) => `<path d="M12 ${y + 5}h98v2.500H12z" class="w"/><rect x="26" y="${y}" width="18" height="13" rx="5" class="a"/><rect x="47" y="${y}" width="9" height="13" rx="3" class="b"/><rect x="59" y="${y}" width="18" height="13" rx="5" class="a"/><rect x="80" y="${y}" width="9" height="13" rx="3" class="w"/>`).join(''),
  fish: '<ellipse cx="60" cy="48" rx="50" ry="32" class="b"/><ellipse cx="60" cy="46" rx="46" ry="28" class="w"/><path d="M26 46q22-22 46-4l16-11q-4 15 0 30l-16-11q-24 18-46-4z" class="a"/><circle cx="38" cy="43" r="2.500" class="b"/><path d="M50 37q6 9 0 18" fill="none" stroke="#fff" stroke-width="2"/>',
  breakfast: '<path d="M0 72h120v18H0z" class="b"/><circle cx="42" cy="48" r="29" class="a"/><g class="b"><circle cx="34" cy="38" r="3"/><circle cx="52" cy="44" r="4"/><circle cx="36" cy="58" r="4"/><circle cx="54" cy="62" r="2.500"/></g><path d="M78 40h26v20q0 13-13 13t-13-13z" class="w"/><path d="M103 45q10 0 8 9t-10 8" fill="none" stroke="#fff" stroke-width="4"/><path d="M86 34q-4-6 0-11t0-11M96 34q-4-6 0-11t0-11" fill="none" stroke="#fff" stroke-width="2.500" stroke-linecap="round"/>',
  beef: '<path d="M6 44h108v8H6z" class="w"/><path d="M18 44h84q0 38-42 38T18 44z" class="b"/><ellipse cx="60" cy="44" rx="42" ry="14" class="w"/><ellipse cx="60" cy="44" rx="37" ry="11" class="a"/><g class="b"><rect x="36" y="38" width="13" height="9" rx="4"/><rect x="56" y="34" width="14" height="9" rx="4"/><rect x="73" y="42" width="12" height="8" rx="4"/><rect x="52" y="46" width="12" height="7" rx="3.500"/></g>',
  burger: '<path d="M0 76h120v14H0z" class="b"/><path d="M28 40q2-24 32-24t32 24z" class="a"/><path d="M24 44h72q0 8-9 8t-9 0-9 0-9 0-9 0-9 0-9 0-9-8z" class="w"/><rect x="26" y="54" width="68" height="10" rx="5" class="b"/><path d="M28 66h64q0 12-10 12H38q-10 0-10-12z" class="a"/>',
  cup: '<path d="M0 76h120v14H0z" class="b"/><path d="M30 38h48v22q0 18-24 18T30 60z" class="w"/><path d="M77 44q16-1 14 11T76 66" fill="none" stroke="#fff" stroke-width="5"/><path d="M36 44h36v5H36z" class="a"/><path d="M44 30q-5-6 0-11t0-11M54 30q-5-6 0-11t0-11M64 30q-5-6 0-11t0-11" fill="none" stroke="#ffbe0b" stroke-width="3" stroke-linecap="round"/>',
  sweets: '<circle cx="60" cy="98" r="54" class="b"/><g class="w"><circle cx="42" cy="42" r="13"/><circle cx="78" cy="42" r="13"/><circle cx="60" cy="34" r="14"/></g><path d="M20 48h80q-4 32-40 32T20 48z" class="a"/>',

  hangout: '<circle cx="84" cy="30" r="17" class="a"/><path d="M0 62q15-9 30 0t30 0 30 0 30 0v28H0z" class="b"/><path d="M26 40h32l-5 34H31z" class="w"/><path d="M28.500 52h27l-3 20H31.500z" class="a"/>',
  bridge: `${sea}<path d="M0 46h120v7H0z" class="w"/><path d="M10 48q50-52 100 0" fill="none" stroke="#fff" stroke-width="5"/><path d="M34 32v16M60 24v24M86 32v16" stroke="#fff" stroke-width="2.500"/><g class="a"><circle cx="34" cy="28" r="5"/><circle cx="60" cy="19" r="5"/><circle cx="86" cy="28" r="5"/><path d="M31 72h6v3h-6zM57 76h6v3h-6zM83 72h6v3h-6z"/></g>`,
  stage: '<path d="M0 74h120v16H0z" class="b"/><path d="M14 70q0-54 46-54t46 54z" class="w"/><path d="M26 70q0-42 34-42t34 42z" class="b"/><path d="M60 28L42 70h36z" class="a"/><circle cx="60" cy="50" r="5" class="w"/><path d="M53 70q0-15 7-15t7 15z" class="w"/>',
  ship: `<circle cx="88" cy="26" r="13" class="a"/><path d="M20 52h74l-10 20H30z" class="w"/><path d="M32 38h14v14H32zM49 42h12v10H49z" class="a"/><path d="M64 34h16v18H64z" class="w"/><path d="M68 39h8v4h-8z" class="b"/>${sea}`,
  boat: `<circle cx="26" cy="24" r="11" class="a"/><path d="M58 12v44H30z" class="w"/><path d="M63 20v36h26z" class="a"/><path d="M24 59h70q-6 16-18 16H42q-12 0-18-16z" class="w"/>${sea}`,
  sunset: '<circle cx="60" cy="52" r="29" class="a"/><path d="M0 52h120v38H0z" class="b"/><path d="M36 58h48v4H36zM42 67h36v4H42zM49 76h22v4H49z" class="a"/><path d="M12 24q5-6 9 0 4-6 9 0M92 18q5-6 9 0 4-6 9 0" fill="none" stroke="#fff" stroke-width="2.500" stroke-linecap="round"/>',

  clothing: '<path d="M0 70h120v20H0z" class="b"/><path d="M46 16l-24 14 8 18 9-4v36h42V44l9 4 8-18-24-14q-14 12-28 0z" class="w"/><path d="M57 22h6v26h-6z" class="a"/>',
  panjabi: '<path d="M0 76h120v14H0z" class="b"/><path d="M48 8L30 18 20 54l10 3 9-26-3 51h48l-3-51 9 26 10-3-10-36L72 8q-12 8-24 0z" class="w"/><path d="M56 12h8v30h-8z" class="a"/><path d="M36.400 76h47.200l.4 6H36z" class="a"/>',
  dress: '<path d="M0 78h120v12H0z" class="b"/><path d="M60 18q0-8 5-8M60 18L36 30h48z" fill="none" stroke="#ffbe0b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 26q14 10 28 0l5 20 14 34H27l14-34z" class="w"/><path d="M41 44h38l1.500 6h-41z" class="a"/>',
  jeans: '<path d="M0 78h120v12H0z" class="b"/><path d="M38 10h44l7 70H67l-7-42-7 42H31z" class="w"/><path d="M37.500 10h45l.8 8H36.700z" class="a"/><path d="M40 24q8 2 10-6M80 24q-8 2-10-6" fill="none" stroke="#ffbe0b" stroke-width="2.500"/>',
  fabric: '<path d="M0 78h120v12H0z" class="b"/><rect x="18" y="60" width="84" height="18" rx="9" class="w"/><rect x="24" y="41" width="72" height="18" rx="9" class="a"/><rect x="18" y="22" width="84" height="18" rx="9" class="b"/><g fill="none" stroke-width="2.500"><circle cx="93" cy="69" r="4" class="b"/><circle cx="87" cy="50" r="4" class="b"/><circle cx="93" cy="31" r="4" class="a"/></g>',

  gadget: '<circle cx="24" cy="78" r="34" class="b"/><rect x="42" y="10" width="38" height="70" rx="6" class="w"/><rect x="47" y="18" width="28" height="48" class="a"/><circle cx="61" cy="73" r="3" class="b"/>',
  laptop: '<path d="M0 76h120v14H0z" class="b"/><rect x="26" y="16" width="68" height="48" rx="5" class="w"/><rect x="32" y="22" width="56" height="36" class="a"/><path d="M14 66h92l-6 10H20z" class="w"/>',
  desktop: '<path d="M0 76h120v14H0z" class="b"/><rect x="12" y="20" width="62" height="42" rx="4" class="w"/><rect x="17" y="25" width="52" height="32" class="a"/><path d="M36 62h14v8h10v6H26v-6h10z" class="w"/><rect x="82" y="16" width="26" height="60" rx="4" class="w"/><circle cx="95" cy="30" r="7" class="b"/><circle cx="95" cy="50" r="7" class="b"/>',
  repair: '<path d="M0 78h120v12H0z" class="b"/><rect x="24" y="12" width="36" height="66" rx="6" class="w"/><path d="M29 20h26v44H29z" class="b"/><path d="M46 20L36 38l9 3-8 23" fill="none" stroke="#fff" stroke-width="2.500"/><path d="M96 12q-16 4-13 19L64 68q4 10 12 6l17-38q14-3 13-18l-10 9-7-4z" class="a"/>',

  tour: '<circle cx="86" cy="26" r="13" class="a"/><path d="M0 72l34-44 24 30 16-18 46 40v10H0z" class="w"/><path d="M0 76q20-10 40 0t40 0 40 0v14H0z" class="b"/>',
  beach: '<circle cx="26" cy="22" r="11" class="a"/><path d="M0 44q15-7 30 0t30 0 30 0 30 0v24H0z" class="b"/><path d="M0 66q60-12 120 4v20H0z" class="w"/><path d="M50 40q22-28 48 2z" class="a"/><path d="M73 28l-7 46h4l7-45z" class="b"/>',
  sunrise: `<circle cx="60" cy="58" r="22" class="a"/><path d="M60 14v14M24 28l10 10M96 28L86 38M10 56h16M94 56h16" stroke="#ffbe0b" stroke-width="5" stroke-linecap="round"/><path d="M0 62q15-8 30 0t30 0 30 0 30 0v28H0z" class="b"/><path d="M0 78q30-8 60 0t60 0v12H0z" class="w"/>`,
  island: `${sea}<path d="M22 70q38-30 78 0z" class="w"/>${palm(58, 20)}${palm(80, 30)}<circle cx="22" cy="22" r="10" class="a"/>`,
  clouds: '<path d="M0 60l30-38 24 28 22-34 44 50v24H0z" class="b"/><circle cx="26" cy="18" r="10" class="a"/><path d="M-6 74q2-14 16-11 7-12 19-3 11-8 18 3 12-8 21 1 10-9 20 0 12-6 18 5 14-2 16 10v14H-6z" class="w"/>',
  swamp: `${tree(20, 14)}${tree(44, 6)}${tree(100, 10)}${tree(76, 16, 'a')}<path d="M0 58h120v32H0z" class="b"/><path d="M28 62h62q-8 13-20 13H48q-12 0-20-13z" class="w"/><path d="M10 80h26v3H10zM80 82h30v3H80z" class="w"/>`,
  stones: '<path d="M0 50l28-32 26 26 22-24 44 34v36H0z" class="b"/><path d="M44 44q26 10 6 24T26 90h72q-6-14-8-24T68 44z" class="w"/><g class="a"><ellipse cx="22" cy="78" rx="14" ry="8"/><ellipse cx="104" cy="74" rx="13" ry="8"/><ellipse cx="62" cy="80" rx="9" ry="5"/><ellipse cx="38" cy="64" rx="7" ry="4"/></g>',
  tea: '<circle cx="94" cy="20" r="10" class="a"/><path d="M0 52q36-34 74-10 26-12 46 4v44H0z" class="b"/><path d="M2 60q34-28 70-8M0 74q38-28 78-8M10 88q40-30 84-6M82 54q20-10 38 2M90 70q14-6 30 2" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="7 4" stroke-linecap="round"/>',
  mangrove: '<path d="M0 66h120v24H0z" class="b"/><g fill="none" stroke-width="3.500" stroke="#fff"><path d="M34 36v18M34 50q-14 4-16 22M34 50q-4 8-5 22M34 50q4 8 5 22M34 50q14 4 16 22M88 40v14M88 50q-14 4-16 22M88 50q-4 8-5 22M88 50q4 8 5 22M88 50q14 4 16 22"/></g><g class="a"><ellipse cx="34" cy="28" rx="27" ry="17"/><ellipse cx="88" cy="33" rx="23" ry="15"/></g>',
  ruins: '<path d="M0 76h120v14H0z" class="b"/><path d="M12 64h96v12H12zM24 51h72v12H24zM37 38h46v12H37z" class="w"/><path d="M48 20h24v17H48z" class="a"/><path d="M55 27h10v10H55zM52 64h16v12H52z" class="b"/>',
  temple: '<path d="M0 78h120v12H0z" class="b"/><path d="M22 48h76v30H22z" class="w"/><path d="M16 48q44-22 88 0z" class="a"/><path d="M50 34q0-20 10-28 10 8 10 28zM24 42q0-14 7-20 7 6 7 16zM96 42q0-14-7-20-7 6-7 16z" class="w"/><path d="M30 78V64q5-9 10 0v14zM54 78V62q6-10 12 0v16zM80 78V64q5-9 10 0v14z" class="b"/>',

  resort: '<circle cx="92" cy="24" r="12" class="a"/><path d="M14 46l34-26 34 26z" class="a"/><path d="M22 46h52v26H22z" class="w"/><path d="M42 54h12v18H42z" class="b"/><path d="M0 72h120v18H0z" class="b"/>',
  golf: '<circle cx="26" cy="22" r="10" class="a"/><path d="M0 60q40-24 120 0v30H0z" class="b"/><ellipse cx="66" cy="68" rx="36" ry="10" class="w"/><path d="M68 12h3v56h-3z" class="w"/><path d="M71 12l28 11-28 11z" class="a"/><circle cx="50" cy="66" r="3.500" class="b"/>',
  hilltop: '<path d="M0 80q18-36 60-36t60 36v10H0z" class="b"/><path d="M38 28h44v22H38z" class="w"/><path d="M32 29l28-19 28 19z" class="a"/><path d="M45 35h8v8h-8zM67 35h8v8h-8zM56 36h8v14h-8z" class="b"/><path d="M8 66h20v14H8zM92 66h20v14H92z" class="w"/><path d="M4 67l14-10 14 10zM88 67l14-10 14 10z" class="a"/>',
  forest: `${tree(18, 12)}${tree(100, 8)}${tree(84, 24)}<path d="M0 74h120v16H0z" class="b"/><path d="M32 46h44v28H32z" class="w"/><path d="M26 47l28-23 28 23z" class="a"/><path d="M48 56h12v18H48z" class="b"/>`,
  pool: '<circle cx="92" cy="20" r="11" class="a"/><path d="M0 36h120v16H0z" class="b"/><path d="M0 52h120v38H0z" class="w"/><path d="M10 60h100l8 30H2z" class="b"/><path d="M22 70q9-5 18 0t18 0 18 0 18 0M16 81q11-5 22 0t22 0 22 0 22 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M12 34q16-22 34 0z" class="a"/><path d="M28 24h3v32h-3z" class="w"/>',
  bungalow: `${sea}<path d="M14 44h48v20H14z" class="w"/><path d="M6 45l32-27 32 27z" class="a"/><path d="M20 64h4v14h-4zM52 64h4v14h-4z" class="w"/><path d="M33 50h10v14H33z" class="b"/>${palm(92, 26)}`,
  hotel: '<path d="M0 78h120v12H0z" class="b"/><path d="M32 14h56v64H32z" class="w"/><path d="M28 10h64v6H28z" class="a"/><g class="b"><path d="M40 24h10v9H40zM55 24h10v9H55zM70 24h10v9H70zM40 40h10v9H40zM55 40h10v9H55zM70 40h10v9H70zM54 58h12v20H54z"/></g><path d="M38 56h12v3H38zM70 56h12v3H70z" class="a"/>',
};

// The first match wins. Bangla words are here too, because members may describe places in Bangla.
const rules = {
  food: [
    [/borhani|বোরহানি/i, 'borhani'], [/polao|pulao|chicken|morog|পোলাও|মোরগ|মুরগি/i, 'polao'], [/kacchi|কাচ্চি/i, 'kacchi'],
    [/biri?y?ani|tehari|বিরিয়ানি|তেহারি/i, 'handi'], [/kebab|kabab|grill|bbq|naan|কাবাব|গ্রিল/i, 'kebab'],
    [/breakfast|paratha|nasta|নাস্তা|পরোটা/i, 'breakfast'], [/beef|mezban|bhuna|curry|গরু|মেজবান|ভুনা/i, 'beef'],
    [/burger|pizza|fast food|sandwich|বার্গার|পিৎজা/i, 'burger'], [/coffee|cafe|café|\btea\b|কফি|ক্যাফে|চা(?=\s|$)/i, 'cup'],
    [/sweet|misti|mishti|dessert|cake|doi|মিষ্টি|দই|কেক/i, 'sweets'], [/fish|bhorta|\brice\b|seafood|মাছ|ভর্তা|ভাত/i, 'fish'],
  ],
  hangout: [
    [/stage|মঞ্চ/i, 'stage'], [/ship|জাহাজ/i, 'ship'], [/boat|নৌকা/i, 'boat'], [/coffee|cafe|café|\btea\b|adda|কফি|ক্যাফে|চা(?=\s|$)/i, 'cup'],
    [/sunset|sunrise|river|সূর্যাস্ত|নদী/i, 'sunset'], [/lake|light|bridge|লেক|সেতু/i, 'bridge'],
  ],
  clothing: [
    [/panjabi|punjabi|পাঞ্জাবি/i, 'panjabi'], [/fabric|saree|sari|কাপড়|শাড়ি/i, 'fabric'], [/denim|jeans|pant|জিন্স|প্যান্ট/i, 'jeans'],
    [/ethnic|dress|kameez|women|কামিজ/i, 'dress'],
  ],
  gadget: [[/repair|servicing|মেরামত/i, 'repair'], [/\bpc\b|desktop|gaming|কম্পিউটার/i, 'desktop'], [/laptop|computer|ল্যাপটপ/i, 'laptop']],
  tour: [
    [/temple|mandir|mosque|মন্দির|মসজিদ/i, 'temple'], [/ruin|monaster|vihara|palace|\bfort\b|museum|বিহার|দুর্গ/i, 'ruins'],
    [/mangrove|সুন্দরবন/i, 'mangrove'], [/swamp|forest|জঙ্গল/i, 'swamp'], [/\btea\b|চা বাগান/i, 'tea'], [/cloud|মেঘ/i, 'clouds'],
    [/island|coral|দ্বীপ/i, 'island'], [/sunrise|sunset|সূর্যোদয়/i, 'sunrise'], [/beach|সৈকত/i, 'beach'], [/stone|river|fall|পাথর|নদী|ঝর্ণা/i, 'stones'],
  ],
  resort: [
    [/golf|গলফ/i, 'golf'], [/hill|পাহাড়/i, 'hilltop'], [/forest|জঙ্গল/i, 'forest'], [/rooms|hotel|হোটেল/i, 'hotel'],
    [/bungalow|cottage|বাংলো|কটেজ/i, 'bungalow'], [/pool|পুল/i, 'pool'],
  ],
};
// NFC on both sides: some Bangla letters can be typed in two ways that look the same.
for (const list of Object.values(rules)) for (const rule of list) rule[0] = new RegExp(rule[0].source.normalize('NFC'), 'i');

export function artKind({ category, known_for: knownFor = '', name = '' }) {
  for (const source of [knownFor, name]) {
    const hit = rules[category]?.find(([words]) => words.test(source.normalize('NFC')));
    if (hit) return hit[1];
  }
  return category;
}
export const art = (place) =>
  `<svg class="art" viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${drawings[artKind(place)] || drawings.food}</svg>`;
export const drawingNames = Object.keys(drawings);
