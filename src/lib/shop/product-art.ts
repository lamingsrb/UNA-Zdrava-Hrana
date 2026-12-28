// Ilustracija pakovanja za artikal bez fotografije: iz naziva, jedinice i kategorije bira oblik
// (tegla, kesa, flaša, limenka…), sadržaj, boju i kratak natpis. Čiste funkcije, bez DOM-a,
// pa ista slika nastaje i na serveru i u pregledaču. Crta ih components/shop/ui/ProductArt.tsx.
import { normalizeSearch } from './search'
import type { CategoryTone, Unit } from './types'

export type ArtShape =
  | 'jar' | 'bag' | 'pouch' | 'flour' | 'bottle' | 'dropper' | 'pet' | 'can' | 'tin' | 'carton' | 'box'
  | 'sachet' | 'bar' | 'tube' | 'pills' | 'soap' | 'tub' | 'cone' | 'lolly' | 'party' | 'roll' | 'cake' | 'tool'

export type ArtFill =
  | 'nuts' | 'seeds' | 'beans' | 'leaves' | 'candy' | 'powder' | 'berries' | 'flakes' | 'biscuits'

export interface ProductArt {
  shape: ArtShape
  fill: ArtFill
  /** glavna boja (ukus ili sastojak iz naziva, inače boja kategorije) */
  color: string
  /** natpis na etiketi, najviše tri reda */
  lines: string[]
  /** "500 g", "0,75 l", "60 kom" */
  size: string | null
}

export interface ArtInput {
  name: string
  unit?: Unit | null
  brand?: string | null
  tone?: CategoryTone | null
  icon?: string | null
}

const TONE_COLOR: Record<CategoryTone, readonly string[]> = {
  leaf: ['#2F7D4F', '#4B9A63', '#1F5B3B'],
  honey: ['#D79A2B', '#C27C1C', '#E2B24D'],
  rose: ['#CF5F77', '#B8475F', '#DE8494'],
  amber: ['#D08A2C', '#B87421', '#DDA653'],
  sky: ['#3F8FBF', '#2E759F', '#66A9CF'],
  violet: ['#7C62B0', '#634A97', '#9A82C6'],
  orange: ['#D2702F', '#B95B20', '#E08E54'],
  lime: ['#7F9E37', '#66832A', '#9BB757'],
  teal: ['#2E8F86', '#22736C', '#54A9A1'],
  stone: ['#7F786C', '#665F54', '#9A9386'],
}

/** Ukus ili sastojak koji daje boju, prvi pogodak važi. */
const FLAVOURS: readonly [RegExp, string][] = [
  [/\bbez secera\b.*\bkajsij|\bkajsij|\bbreskv|\bmang/, '#E08A3C'],
  [/\bjagod|\bcrven|\brotkvic|\bparadajz|\bpaprik|\bljut/, '#D0453F'],
  [/\bmalin|\bvisnj|\btresnj|\bnar\b|\bnara\b|\bbrusnic|\bhibiskus|\bsipur|\bcvekl|\bruz/, '#B93358'],
  [/\bborovnic|\baronij|\bgrozdj|\bljubicast|\blavand|\bsljiv|\bribizl|\bkupin/, '#6A4A9C'],
  [/\bpomorandz|\bnarandz|\borange|\bmandarin|\bsargarep|\bbundev|\bkurkum/, '#E07F2B'],
  [/\blimun|\blemon|\bbanan|\bananas|\bsenf|\bkukuruz|\bsafran|\bkari\b/, '#E3B52F'],
  [/\bpistac|\bavokad|\bspirulin|\bmatcha|\bnan[ae]\b|\bment|\bkopriv|\bzelen|\bspanac|\bgras|\boregan|\borigan|\bpersun|\bbosiljk?|\blovor|\bmaslin|\btimijan|\bmajorin/, '#4E8B45'],
  [/\bcokolad|\bkakao|\bcoko|\bchoco|\bcocoa|\bkaf[ae]|\bcoffe|\bcaffe|\bespresso|\bkarob|\brogac/, '#6B4027'],
  [/\blesnik|\borah|\boras|\bbadem|\bkikirik|\bkaramel|\bcimet|\bintegral|\bkestenj|\bsmokv|\burm|\btahan|\btahin|\bsusam/, '#A5713C'],
  [/\bmed\b|\bmeda\b|\bmedom|\bbagrem|\blivadsk|\bpropolis|\bpolen|\bvosk/, '#D9992A'],
  [/\bkamilic|\bvanil|\bsuncokret/, '#DDAF45'],
  [/\bkokos|\bmlek|\bjogurt|\bpavlak|\bsirup od belog|\bbeli\b|\bbela\b|\bbelo\b/, '#7FA7B8'],
  [/\bcrni kim|\bcrnog kima|\bugalj|\bcrn[aiou]\b/, '#3E3A44'],
]

type Rule = readonly [RegExp, ArtShape, string?]

/** Redosled je bitan: prvi pogodak važi. Treći član ograničava pravilo na ikonicu kategorije. */
const PIECE_RULES: readonly Rule[] = [
  [/\bkes[ae]\b|\bfolij|\bpapir\b|\bvrec/, 'roll', 'home'],
  [/\bsvec|\bbalon|\bsalvet|\bfontan/, 'party', 'home'],
  [/./, 'tool', 'home'],
  [/\bmodl|\bkalup|\boklagij|\bmaramic|\bcetkic/, 'tool'],
  [/\bsrebrna voda/, 'bottle'],
  [/\blizal/, 'lolly'],
  [/\bsmes[ae]\b/, 'pouch'],
  [/^tort|\bkroasan|\bkrofn|\bburek|\bpizza|\brol pizz|\bprazne pastet|\bpastet.*\b(krem|visnj|sirom|jabuk|cokol)|\brolnice? sa virsl|\bhleb/, 'cake'],
  [/\bsvec|\bfontan|\bbalon|\bkonfet|\btopper|\btoper|\bukras|\bfiguric|\btanjir|\btacn|\bcase\b|\bcasa\b|\bviljusk|\bsalvet|\bslamk|\bzastav|\bprskalic|\bkorpice|\bpodmetac|\bkarton|\bza tort|\bsrecan rodj/, 'party'],
  [/\bsladoled|\bkornet|\bcone\b|\bpirulo|\bledena\b|\beskim/, 'cone'],
  [/\bstick\b|\bnuii\b|\brodeo\b|\bbeester|\bhit\b|\bfamilij?a\b/, 'cone', 'milk'],
  [/\bstaklen|\btegl/, 'jar'],
  [/\bkesic|\bkonzervans|\bsupa\b|\bsupu\b|\bslag\b|\bpuding|\bvanilin|\bprasak|\b[23]in1|\bcappuccin|\btopla cokolad|\bdirekt\b|\bprotein\b.* [123]\d g\b/, 'sachet'],
  [/\bkokosovo ulje|\bmast\b(?!.*\b(od|za)\b)/, 'jar'],
  [/\betericn|\bkapi\b|\btinktur|\baroma\b|\btecna\b|\bsprej|\bulje?.* (5|10|15|20|30) ml/, 'dropper'],
  [/\bulj[ea]\b|\bsirce|\bsirup|\bsos\b|\bbalzamik|\bkecap|\bpreliv|\bvino\b|\brakij|\bsampon|\bkupk|\btonik|\bmicelarn|\blosion|\bregenerator|\bdeterdz/, 'bottle'],
  [/\bsapun/, 'soap'],
  [/\bkrem[ae]? za\b|\bmast (od|za)\b|\bmelem|\bgel\b|\bpasta za zube|\bbalzam\b/, 'tube', 'sparkles'],
  [/\bglin[ae]\b/, 'tub', 'sparkles'],
  [/\blimenk|\benergy\b|\benergetsk|\bcola\b.* 0 (33|25) l|\bguarana\b.* 0 25 l|\bpivo\b/, 'can', 'cup-soda'],
  [/\bsok\b|\bnektar/, 'carton'],
  [/./, 'pet', 'cup-soda'],
  [/\bsumec|\bkapsul|\btablet|\bomega 3|\bcink\b|\bkolagen|\bprobiotik|\bpastil/, 'pills'],
  [/\bizoton|\bisoton|\bpowerade|\b0 \d+ l\b/, 'pet', 'dumbbell'],
  [/\bpelat|\bkonzerv|\btunjevin|\btuna\b|\bsardin|\bskus|\bgrasak|\bboranij|\bsecerac|\bananas u|\bsarmic|\bkuvan[ao]\b/, 'tin'],
  [/\bzamrz|\bsmrz|\bu prahu\b(?!.*glin)|\bpire\b/, 'pouch'],
  [/\bgrisin|\bkeks|\bgalet|\bkreker|\bkviker|\bperec|\bcips|\bflips|\bsmoki|\bkokic|\bstapic|\bnapolitank|\bvafl|\bbiskvit|\bmusli\b|\bgranol|\bdvopek|\bprepecen|\bpuslic|\bmedenja/, 'pouch'],
  [/\bplocic|\bcokoladic|\bbananic|\bstangl|\bbar\b|\bcokolad|\bzvak|\bguma\b|\bkrem banan|\bmilka\b|\bnugat|\blokum|\bratluk|\bcrunch\b/, 'bar'],
  [/\bdzem|\bmarmelad|\bpekmez|\bslatko od|\bmed\b|\bmedom\b|\btahan|\btahin|\bputer od|\bsusamova pasta|\beurokrem|\bkrem\b|\bajvar|\bpindj|\bkornison|\bkrastav|\btursij|\bmaslin[ae]\b|\bpesto|\bmaticni mlec|\bkasica|\bsenf|\bmajonez|\bpolen/, 'jar'],
  [/\bprotein|\bwhey|\bmsm\b|\bpsilijum/, 'pills'],
  [/\bmlek|\bnapitak od|\bkefir|\bjogurt.* l\b/, 'carton'],
  [/\bjogurt|\bpavlak|\bmargarin|\bhumus|\bnamaz|\bpastet|\bsir\b|\bkajmak|\bmaslac|\btofu/, 'tub'],
  [/\bcaj\b|\bcaja\b/, 'box'],
  [/\bkock[ae]|\bcimet|\bbiber|\borigan|\bzacin|\bkaranfil|\bkurkum|\bkvasac|\bzelatin|\blimuntus|\bvinobran|\bstevij|\bsalicil|\bsoda bikarbon|\blovor|\bpersun|\bbeli luk|\bkimpir|\bnudl|\binstant|\bboja\b/, 'sachet'],
  [/\bbrasn|\bsecer\b|\bgriz\b|\bso\b|\bpalent|\bskrob|\bgustin|\bfruktoz/, 'flour'],
  [/\btort|\bkolac|\bpit[aeu]\b|\bkore\b|\bpeciv|\bbaklav|\bmafin/, 'cake'],
]

const ICON_SHAPE: Record<string, ArtShape> = {
  candy: 'pouch', wheat: 'pouch', 'wheat-off': 'pouch', nut: 'pouch', coffee: 'pouch', 'cup-soda': 'pet',
  honey: 'jar', droplets: 'bottle', sprout: 'sachet', pill: 'pills', dumbbell: 'bar', sparkles: 'tube',
  baby: 'jar', vegan: 'pouch', milk: 'tub', soup: 'tin', home: 'tool', cake: 'pouch', leaf: 'pouch',
}

const FILL_RULES: readonly [RegExp, ArtFill][] = [
  [/\bkaf[ae]|\bcoff|\bkakao zrn/, 'beans'],
  [/\bmleven|\bbrasn|\bprah|\bsecer|\bso\b|\bgriz|\bpalent|\bskrob|\bkakao|\bsoda|\bslag\b|\bzelatin|\bprasak|\bcimet|\bkurkum/, 'powder'],
  [/\bcaj|\bbosilj|\btimijan|\borigan|\bmajoran|\bruzmarin|\bpersun|\bmirodj|\bvlasac|\bnan[ae]\b|\bkamilic|\bkopriv|\blist|\bcvet|\btrav|\bkoren|\bmaticnjak|\bhajduck|\bkantarion|\bzalfij|\bmajcin/, 'leaves'],
  [/\bbombon|\bzele\b|\bdrazej|\bgumen|\bcokoladn|\bratluk|\bkarame|\bmentol/, 'candy'],
  [/\bpahuljic|\bmusli|\bgranol|\bmekinj|\bljuspic|\bodresc|\bkorn ?fleks|\bcips|\blistic/, 'flakes'],
  [/\bkeks|\bkolac|\bgrisin|\bkviker|\bkreker|\bperec|\bplocic|\bhrono|\bmedenj|\bdvopek|\bpit|\bkifl|\bpuslic|\bnapolit|\bvafl|\bstapic|\bprinces|\boreo\b/, 'biscuits'],
  [/\bsusam|\blan\b|\blanen|\bcij[ae]\b|\bchia|\bsuncokret|\bgolic|\bmak\b|\bkvinoj|\bproso|\bprosa|\bheljd|\bov[as]s|\bovas|\bpirinac|\bpirinc|\bpsenic|\bsociv|\bpasulj|\bkukuruz|\bjecam|\braz\b|\bamarant|\bbulgur|\bkuskus|\bspelt/, 'seeds'],
  [/\bgrozdj|\bsljiv|\bsmokv|\bbrusnic|\burm|\bkajsij|\bvisnj|\bpapaj|\bananas|\bmango|\bgodzi|\bgoji|\bvoc|\bborovnic|\baronij|\bmalin|\bjagod|\bbanan/, 'berries'],
  [/\bora[hs]|\blesnik|\bbadem|\bkikirik|\bindijsk|\bpistac|\bpekan|\bmakadam|\bkesten|\bleblebij/, 'nuts'],
]

const ICON_FILL: Record<string, ArtFill> = {
  candy: 'candy', wheat: 'seeds', nut: 'nuts', coffee: 'leaves', sprout: 'powder', cake: 'candy', vegan: 'flakes',
}

/** Mali, stabilan broj iz teksta (isti na serveru i u pregledaču). */
function seedOf(text: string): number {
  let hash = 7
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) % 9973
  return hash
}

const SIZE_RE = /(\d+(?:[.,]\d+)?)\s?(kg|gr|g|ml|dl|l|cm|m|kom|kapsula|tableta)(?=[\s,.)]|$)/i

function labelSize(name: string): string | null {
  const match = SIZE_RE.exec(name)
  if (!match) return null
  const unit = match[2].toLowerCase()
  return `${match[1].replace('.', ',')} ${unit === 'gr' ? 'g' : unit}`
}

const LINE_MAX = 12
const DROP_WORD = /^(od|sa|za|i|u|bez|na|po)$/i
const NOISE_WORD = /^([\d%×x.+-]+|br\.|kom|filter|limenka|kesica|manji|manja|veći|veća)$/i

/** Naziv bez gramaže, zagrada i brenda, prelomljen po rečima u najviše tri kratka reda. */
function labelLines(name: string, brand: string | null): string[] {
  let text = name.replace(/\([^)]*\)/g, ' ').replace(new RegExp(SIZE_RE.source, 'gi'), ' ').replace(/[,;]/g, ' ')
  if (brand) {
    const at = text.toLowerCase().indexOf(brand.toLowerCase())
    const without = at >= 0 ? `${text.slice(0, at)} ${text.slice(at + brand.length)}` : text
    if (/[a-zčćžšđ]{3}/i.test(without)) text = without
  }
  const words = text.split(/\s+/).filter((word) => word.length > 0 && !NOISE_WORD.test(word))
  const lines: string[] = []
  for (let i = 0; i < words.length; i++) {
    const last = lines.length - 1
    if (last >= 0 && `${lines[last]} ${words[i]}`.length <= LINE_MAX) lines[last] = `${lines[last]} ${words[i]}`
    else if (lines.length < 3) lines.push(words[i])
    else break
  }
  while (lines.length > 1) {
    const parts = lines[lines.length - 1].split(' ')
    if (!DROP_WORD.test(parts[parts.length - 1])) break
    parts.pop()
    if (parts.length) lines[lines.length - 1] = parts.join(' ')
    else lines.pop()
  }
  if (!lines.length && brand) return [brand.slice(0, 15)]
  return lines.map((line) => (line.length > 15 ? `${line.slice(0, 14)}…` : line))
}

function pick<T>(text: string, rules: readonly (readonly [RegExp, T, string?])[], icon: string): T | null {
  for (let i = 0; i < rules.length; i++) {
    const [pattern, value, only] = rules[i]
    if ((!only || only === icon) && pattern.test(text)) return value
  }
  return null
}

export function productArt({ name, unit, brand, tone, icon }: ArtInput): ProductArt {
  const text = normalizeSearch(name)
  const loose = unit === 'kg' || /\brinfuz/.test(text)
  const tones = TONE_COLOR[tone || 'leaf'] || TONE_COLOR.leaf
  const key = icon || 'leaf'
  return {
    shape: loose ? 'bag' : pick(text, PIECE_RULES, key) || ICON_SHAPE[key] || 'pouch',
    fill: pick(text, FILL_RULES, key) || ICON_FILL[key] || 'seeds',
    color: pick(text, FLAVOURS, key) || tones[seedOf(text) % tones.length],
    lines: labelLines(name, brand || null),
    size: labelSize(name),
  }
}

/** Boja pomerena ka beloj (amount > 0) ili crnoj (amount < 0), -1 do 1. */
export function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const share = Math.min(1, Math.abs(amount))
  let out = '#'
  for (let i = 1; i < 7; i += 2) {
    const value = parseInt(hex.slice(i, i + 2), 16)
    const next = Math.round(value + (target - value) * share)
    out += (next < 16 ? '0' : '') + next.toString(16)
  }
  return out
}
