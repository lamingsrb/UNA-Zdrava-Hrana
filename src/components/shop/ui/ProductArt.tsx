// Crtež pakovanja za artikal bez fotografije (oblik, boju i natpis bira lib/shop/product-art.ts).
// Bez hukova i bez id-jeva u SVG-u, pa radi i na serveru i ponovljen desetinama puta na istoj strani.
import type { ReactNode } from 'react'
import { productArt, shade, type ArtFill, type ArtInput, type ArtShape } from '@/lib/shop/product-art'

const PAPER = '#FFFBF0'
const METAL = '#CDD3CF'
const METAL_DARK = '#AEB7B1'
const SERIF = 'var(--font-fraunces), Georgia, serif'
const SANS = 'var(--font-manrope), system-ui, sans-serif'

interface Paint {
  main: string
  deep: string
  dark: string
  soft: string
  pale: string
}

interface Writing {
  lines: string[]
  size: string | null
  brand: string | null
  plain: boolean
}

interface LabelBox {
  x: number
  y: number
  w: number
  h: number
  r?: number
  /** natpis pravo na pakovanju, bez papirne etikete */
  bare?: boolean
  ink: string
}

function paintOf(color: string): Paint {
  return { main: color, deep: shade(color, -0.22), dark: shade(color, -0.5), soft: shade(color, 0.42), pale: shade(color, 0.8) }
}

function Label({ x, y, w, h, r = 6, bare = false, ink, text }: LabelBox & { text: Writing }) {
  const middle = x + w / 2
  const paper = bare ? null : <rect x={x} y={y} width={w} height={h} rx={r} fill={PAPER} />
  if (text.plain || !text.lines.length) {
    const bar = Math.max(3, h * 0.09)
    return (
      <>
        {paper}
        <rect x={middle - w * 0.3} y={y + h * 0.36} width={w * 0.6} height={bar} rx={bar / 2} fill={ink} opacity={0.75} />
        <rect x={middle - w * 0.2} y={y + h * 0.56} width={w * 0.4} height={bar} rx={bar / 2} fill={ink} opacity={0.4} />
      </>
    )
  }
  const longest = text.lines.reduce((most, line) => Math.max(most, line.length), 5)
  const above = text.brand ? 11 : 0
  const below = text.size ? 11 : 0
  const font = Math.min(16, (w - 9) / (longest * 0.6), (h - above - below - 6) / (text.lines.length * 1.1))
  const row = font * 1.1
  // ovalna etiketa je gore uža, pa brend dobija manje mesta
  const brandRoom = r > 20 ? w * 0.62 : w - 9
  const top = y + above + (h - above - below - row * text.lines.length) / 2
  return (
    <>
      {paper}
      {text.brand ? (
        <text x={middle} y={y + 11.5} textAnchor="middle" fontFamily={SANS} fontWeight={800} fill={ink} opacity={0.72}
          fontSize={Math.min(7.4, brandRoom / (text.brand.length * 0.8)).toFixed(1)} letterSpacing={0.5}>
          {text.brand.toUpperCase()}
        </text>
      ) : null}
      {text.lines.map((line, index) => (
        <text key={index} x={middle} y={(top + row * index + font * 0.84).toFixed(1)} textAnchor="middle" fontFamily={SERIF}
          fontWeight={650} fontSize={font.toFixed(1)} fill={ink}>
          {line}
        </text>
      ))}
      {text.size ? (
        <text x={middle} y={y + h - 5} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={7.6} fill={ink} opacity={0.62}>
          {text.size}
        </text>
      ) : null}
    </>
  )
}

// ---------- sadržaj u prozoru kese ----------

const SPOTS: readonly (readonly [number, number, number])[] = [
  [76, 153, 20], [89, 155, -30], [102, 154, 10], [115, 155, 60], [126, 152, -15],
  [71, 143, -50], [83, 144, 35], [96, 144, -10], [109, 145, 25], [121, 143, -40], [130, 141, 15],
  [77, 133, 5], [90, 134, 50], [103, 134, -35], [116, 133, 12],
]
const CANDY = ['#D0453F', '#E3B52F', '#4E8B45', '#6A4A9C', '#E07F2B']

function contents(fill: ArtFill, paint: Paint): ReactNode {
  if (fill === 'powder') {
    return (
      <>
        <path d="M66 156c8-20 22-28 34-28s27 8 34 28c-14 5-54 5-68 0z" fill={paint.soft} />
        <path d="M78 148c6-9 13-13 21-13" fill="none" stroke={PAPER} strokeWidth={3} strokeLinecap="round" opacity={0.7} />
      </>
    )
  }
  return SPOTS.map(([cx, cy, turn], index) => {
    const spin = `rotate(${turn} ${cx} ${cy})`
    const tint = index % 3 === 0 ? paint.deep : index % 3 === 1 ? paint.main : paint.soft
    switch (fill) {
      case 'nuts':
        return <ellipse key={index} cx={cx} cy={cy} rx={8} ry={5.4} transform={spin} fill={tint} stroke={paint.dark} strokeWidth={0.7} />
      case 'beans':
        return (
          <g key={index} transform={spin}>
            <ellipse cx={cx} cy={cy} rx={7.4} ry={5} fill={index % 2 ? paint.main : paint.deep} />
            <path d={`M${cx - 6} ${cy}q6 -3 12 0`} fill="none" stroke={paint.dark} strokeWidth={1.3} />
          </g>
        )
      case 'leaves':
        return <path key={index} transform={spin} d={`M${cx - 9} ${cy}q9 -8 18 0q-9 8 -18 0z`} fill={index % 2 ? '#5E9A55' : index % 3 ? '#86B269' : paint.main} />
      case 'candy':
        return <circle key={index} cx={cx} cy={cy} r={6.2} fill={CANDY[(index * 2 + turn + 60) % 5]} stroke={PAPER} strokeWidth={1.2} />
      case 'berries':
        return (
          <g key={index}>
            <circle cx={cx} cy={cy} r={6.6} fill={index % 2 ? paint.main : paint.deep} />
            <circle cx={cx - 2} cy={cy - 2} r={1.6} fill={PAPER} opacity={0.6} />
          </g>
        )
      case 'flakes':
        return <ellipse key={index} cx={cx} cy={cy} rx={8.4} ry={4.6} transform={spin} fill={index % 2 ? '#E8CB93' : '#D9B271'} stroke="#BE9350" strokeWidth={0.6} />
      case 'biscuits':
        return <rect key={index} x={cx - 6.6} y={cy - 6.6} width={13.2} height={13.2} rx={4} transform={spin} fill={index % 2 ? '#D9A460' : '#C68C46'} stroke="#A06C2E" strokeWidth={0.7} />
      default:
        return <ellipse key={index} cx={cx} cy={cy} rx={6} ry={3.6} transform={spin} fill={tint} />
    }
  })
}

// ---------- oblici (mreža 200 x 200, pakovanje stoji na y = 176) ----------

type Draw = (paint: Paint, text: Writing, fill: ArtFill) => ReactNode

const shine = (d: string, width = 5, opacity = 0.3) => (
  <path d={d} fill="none" stroke="#fff" strokeWidth={width} strokeLinecap="round" opacity={opacity} />
)

const DRAW: Record<ArtShape, Draw> = {
  jar: (c, text) => (
    <>
      <path d="M62 54h76c8 6 14 12 14 26v80c0 10-6 16-16 16H64c-10 0-16-6-16-16V80c0-14 6-20 14-26z" fill={c.main} />
      <path d="M48 96V80c0-14 6-20 14-26h76c8 6 14 12 14 26v16z" fill={c.soft} opacity={0.55} />
      <rect x={56} y={32} width={88} height={23} rx={7} fill={c.dark} />
      <rect x={56} y={46} width={88} height={4} fill="#fff" opacity={0.16} />
      {shine('M57 88v70')}
      <Label x={64} y={90} w={72} h={64} ink={c.dark} text={text} />
    </>
  ),
  bag: (c, text, fill) => (
    <>
      <path d="M55 48h90l7 120c.4 6-3 8-8 8H56c-5 0-8.4-2-8-8z" fill="#D3AF80" />
      <path d="M145 48l7 120c.4 6-3 8-8 8h-12l-3-128z" fill="#A87B47" opacity={0.28} />
      <path d="M57 28h86l3 22H54z" fill="#B98F5C" />
      <path d="M60 40h80" stroke={PAPER} strokeWidth={1.6} strokeDasharray="4 3" opacity={0.7} />
      <rect x={60} y={122} width={80} height={44} rx={13} fill={c.pale} />
      {contents(fill, c)}
      <rect x={60} y={122} width={80} height={44} rx={13} fill="none" stroke="#9A7040" strokeWidth={3.4} />
      <Label x={60} y={58} w={80} h={56} ink={c.dark} text={text} />
    </>
  ),
  pouch: (c, text) => (
    <>
      <path d="M53 34c18 4 76 4 94 0l6 124c.4 10-6 16-16 17-22 3-52 3-74 0-10-1-16.4-7-16-17z" fill={c.main} />
      <path d="M53 34c18 4 76 4 94 0l.8 16c-18 4-77.6 4-95.6 0z" fill={c.deep} />
      <path d="M48.6 146c22 7 80.8 7 102.8 0l.6 14c0 9-6 14-15 15-22 3-52 3-74 0-9-1-15-6-15-15z" fill={c.deep} opacity={0.55} />
      {shine('M61 62l-4 76', 6, 0.22)}
      <Label x={64} y={62} w={72} h={76} r={14} ink={c.dark} text={text} />
    </>
  ),
  flour: (c, text) => (
    <>
      <path d="M55 56h90v114c0 4-2 6-6 6H61c-4 0-6-2-6-6z" fill="#F8EFDC" />
      <path d="M145 56v114c0 4-2 6-6 6h-13V56z" fill={c.dark} opacity={0.09} />
      <path d="M61 30h78l6 28H55z" fill={c.main} />
      <path d="M55 56h90v9H55z" fill={c.deep} />
      <path d="M55 148h90v16H55z" fill={c.main} opacity={0.9} />
      <Label x={58} y={68} w={84} h={76} bare ink={c.dark} text={text} />
    </>
  ),
  bottle: (c, text) => (
    <>
      <path d="M90 36h20v18c0 17 27 18 27 45v61c0 10-6 16-15 16H78c-9 0-15-6-15-16V99c0-27 27-28 27-45z" fill={c.main} />
      <rect x={87} y={18} width={26} height={21} rx={5} fill={c.dark} />
      <rect x={87} y={32} width={26} height={3.5} fill="#fff" opacity={0.18} />
      {shine('M71 100v62')}
      {shine('M96 44v12', 3.4)}
      <Label x={68} y={98} w={64} h={62} ink={c.dark} text={text} />
    </>
  ),
  dropper: (c, text) => (
    <>
      <path d="M91 44V30c0-13 18-13 18 0v14z" fill="#2C2722" />
      <path d="M88 60h24c15 2 25 10 25 25v75c0 10-6 16-16 16H79c-10 0-16-6-16-16V85c0-15 10-23 25-25z" fill="#8A4F22" />
      <rect x={82} y={42} width={36} height={20} rx={5} fill="#3B342C" />
      <path d="M90 46v12M96.7 46v12M103.3 46v12M110 46v12" stroke="#fff" strokeWidth={1.4} opacity={0.2} />
      <rect x={63} y={92} width={74} height={68} fill={PAPER} />
      <rect x={63} y={92} width={74} height={6} fill={c.main} />
      <rect x={63} y={154} width={74} height={6} fill={c.main} />
      {shine('M70 82c1-6 5-10 11-12', 4)}
      <Label x={65} y={98} w={70} h={56} bare ink={c.dark} text={text} />
    </>
  ),
  pet: (c, text) => (
    <>
      <path d="M90 32h20c2 17 22 19 22 40v22c0 4-3 5-3 9s3 5 3 9v50c0 9-5 14-13 14H81c-8 0-13-5-13-14v-50c0-4 3-5 3-9s-3-5-3-9V72c0-21 20-23 22-40z" fill={c.soft} />
      <path d="M69 68c10 5 52-6 62 0l1 6v88c0 9-5 14-13 14H81c-8 0-13-5-13-14V74z" fill={c.main} opacity={0.5} />
      <rect x={86} y={18} width={28} height={16} rx={4} fill={c.deep} />
      <rect x={67} y={80} width={66} height={58} rx={3} fill={c.main} />
      {shine('M75 148v16', 4)}
      {shine('M94 44c-2 8-8 11-12 15', 3.4, 0.45)}
      <Label x={68} y={80} w={64} h={58} bare ink={PAPER} text={text} />
    </>
  ),
  can: (c, text) => (
    <>
      <path d="M70 34h60l9 13v114l-9 15H70l-9-15V47z" fill={c.main} />
      <path d="M61 47l9-13h60l9 13z" fill={METAL} />
      <ellipse cx={100} cy={35} rx={30} ry={5} fill={METAL_DARK} />
      <path d="M61 161h78l-9 15H70z" fill={METAL} />
      <path d="M61 128l78-28v26l-78 28z" fill="#fff" opacity={0.16} />
      {shine('M69 60v90', 6, 0.24)}
      <Label x={64} y={56} w={72} h={76} bare ink={PAPER} text={text} />
    </>
  ),
  tin: (c, text) => (
    <>
      <path d="M48 62h104v104c0 13-104 13-104 0z" fill={METAL} />
      <path d="M48 72h104v88c0 12-104 12-104 0z" fill={c.main} />
      <ellipse cx={100} cy={62} rx={52} ry={11} fill="#E4E9E5" />
      <ellipse cx={100} cy={61} rx={43} ry={7.5} fill={METAL_DARK} opacity={0.65} />
      {shine('M56 84v72', 6, 0.24)}
      <Label x={62} y={84} w={76} h={70} ink={c.dark} text={text} />
    </>
  ),
  carton: (c, text) => (
    <>
      <path d="M56 66h70v110H56z" fill={PAPER} />
      <path d="M126 66l20 9v94l-20 7z" fill="#E6DAC2" />
      <path d="M56 66l9-29h70l-9 29z" fill={c.main} />
      <path d="M135 37l11 38-20-9z" fill={c.deep} />
      <rect x={65} y={25} width={70} height={13} rx={2} fill={c.dark} />
      <path d="M56 146c22-13 44 10 70-3v33H56z" fill={c.main} />
      <path d="M126 143c8-4 14-2 20-6v32l-20 7z" fill={c.deep} />
      <Label x={58} y={70} w={66} h={70} bare ink={c.dark} text={text} />
    </>
  ),
  box: (c, text) => (
    <>
      <path d="M42 56h90v120H42z" fill={c.main} />
      <path d="M132 56l24 11v100l-24 9z" fill={c.deep} />
      <path d="M42 56l20-15h94v26l-24-11z" fill={c.soft} />
      <path d="M42 150h90v10H42z" fill={c.deep} opacity={0.6} />
      <path d="M134 150c10 8 16 4 21 11" fill="none" stroke={PAPER} strokeWidth={1.8} />
      <rect x={149} y={158} width={14} height={17} rx={2} fill={PAPER} stroke={c.deep} strokeWidth={1.4} />
      <Label x={50} y={68} w={74} h={76} ink={c.dark} text={text} />
    </>
  ),
  sachet: (c, text) => (
    <>
      <path d="M58 36l5-6 5 6 5-6 5 6 5-6 6 6 5-6 6 6 5-6 5 6 6-6 5 6 5-6 5 6 6-6 5 6v134l-5 6-6-6-5 6-5-6-5 6-6-6-5 6-5-6-6 6-5-6-6 6-5-6-5 6-5-6-5 6-5-6z" fill={c.main} />
      <path d="M58 36h84v13H58zM58 157h84v13H58z" fill={c.deep} opacity={0.75} />
      {shine('M65 60v86', 5, 0.24)}
      <Label x={67} y={60} w={66} h={86} r={33} ink={c.dark} text={text} />
    </>
  ),
  bar: (c, text) => (
    <g transform="rotate(-13 100 108)">
      <path d="M40 70h120v76H40z" fill={c.main} />
      <path d="M40 70l-10 6 6 7-6 7 6 7-6 7 6 7-6 7 6 7-6 7 6 7 4 7zM160 70l10 6-6 7 6 7-6 7 6 7-6 7 6 7-6 7 6 7-6 7-4 7z" fill={c.deep} />
      <path d="M40 126h120v20H40z" fill={c.deep} opacity={0.5} />
      {shine('M50 80h72', 4, 0.26)}
      <Label x={44} y={74} w={112} h={56} bare ink={PAPER} text={text} />
    </g>
  ),
  tube: (c, text) => (
    <>
      <path d="M58 34h84l-12 108H70z" fill={c.main} />
      <path d="M57 24h86l-1 14H58z" fill={c.deep} />
      <path d="M71 142h58l-3 28c-.6 4-3 6-6 6H80c-3 0-5.4-2-6-6z" fill={c.dark} />
      {shine('M68 48l7 82', 5, 0.26)}
      <Label x={70} y={46} w={60} h={84} bare ink={PAPER} text={text} />
    </>
  ),
  pills: (c, text) => (
    <>
      <rect x={54} y={56} width={92} height={120} rx={17} fill={c.main} />
      <rect x={64} y={28} width={72} height={31} rx={7} fill={PAPER} />
      <path d="M74 34v19M83 34v19M92 34v19M101 34v19M110 34v19M119 34v19M127 34v19" stroke="#DCCFB2" strokeWidth={2} />
      <rect x={54} y={82} width={92} height={70} fill={PAPER} />
      <rect x={54} y={82} width={92} height={6} fill={c.deep} />
      {shine('M62 70v6', 5)}
      <Label x={58} y={88} w={84} h={64} bare ink={c.dark} text={text} />
    </>
  ),
  soap: (c, text) => (
    <>
      <rect x={30} y={86} width={140} height={84} rx={26} fill={c.soft} />
      <rect x={38} y={94} width={124} height={68} rx={20} fill="none" stroke="#fff" strokeWidth={3} opacity={0.55} />
      <rect x={62} y={82} width={76} height={92} rx={4} fill={c.main} />
      <circle cx={52} cy={66} r={11} fill={c.pale} stroke={c.soft} strokeWidth={2} />
      <circle cx={74} cy={50} r={7} fill={c.pale} stroke={c.soft} strokeWidth={2} />
      <circle cx={148} cy={60} r={9} fill={c.pale} stroke={c.soft} strokeWidth={2} />
      <Label x={64} y={86} w={72} h={84} bare ink={PAPER} text={text} />
    </>
  ),
  tub: (c, text) => (
    <>
      <path d="M46 78h108l-9 84c-1 9-7 14-15 14H70c-8 0-14-5-15-14z" fill={c.main} />
      <rect x={40} y={62} width={120} height={19} rx={8} fill={c.dark} />
      <rect x={46} y={67} width={108} height={4} rx={2} fill="#fff" opacity={0.2} />
      {shine('M58 92l6 66', 5, 0.24)}
      <Label x={62} y={90} w={76} h={68} r={12} ink={c.dark} text={text} />
    </>
  ),
  cone: (c) => (
    <>
      <path d="M70 100h60l-30 78z" fill="#DBA75F" />
      <path d="M78 100l32 52M94 100l24 34M122 100l-32 52M106 100l-24 34" stroke="#B9823B" strokeWidth={2.4} />
      <circle cx={80} cy={86} r={25} fill={c.main} />
      <circle cx={121} cy={86} r={25} fill={c.pale} />
      <circle cx={100} cy={56} r={27} fill={c.soft} />
      <path d="M58 97c3 9 10 9 13 2 3 9 12 9 15 1 3 8 11 8 14-1" fill={c.main} />
      {shine('M84 46c3-6 9-9 15-9', 5, 0.55)}
    </>
  ),
  lolly: (c) => (
    <>
      <rect x={95.5} y={104} width={9} height={74} rx={4.5} fill="#EADBBE" />
      <circle cx={100} cy={72} r={49} fill={c.main} />
      <path d="M100 72c0-9 13-9 13 2 0 15-27 15-27-3 0-24 42-24 42 5 0 32-58 32-58-5 0-20 12-34 29-38" fill="none" stroke={PAPER} strokeWidth={6} strokeLinecap="round" opacity={0.75} />
      <path d="M100 124l-20-10v20zM100 124l20-10v20z" fill={c.deep} />
      <circle cx={100} cy={124} r={5} fill={c.dark} />
    </>
  ),
  party: (c) => (
    <>
      <path d="M44 128h112v40c0 5-3 8-8 8H52c-5 0-8-3-8-8z" fill={c.main} />
      <path d="M44 128c0-9 5-13 13-13h86c8 0 13 4 13 13 0 12-14 12-16 2-3 12-18 12-20 0-3 12-18 12-20 0-3 12-18 12-20 0-3 12-18 12-20 0-3 10-16 10-16-2z" fill={PAPER} />
      <rect x={67} y={72} width={11} height={44} rx={3} fill={c.soft} />
      <rect x={94.5} y={62} width={11} height={54} rx={3} fill={c.deep} />
      <rect x={122} y={72} width={11} height={44} rx={3} fill={c.soft} />
      <path d="M72.5 48c8 10 7 20 0 20s-8-10 0-20zM100 38c8 10 7 20 0 20s-8-10 0-20zM127.5 48c8 10 7 20 0 20s-8-10 0-20z" fill="#E9B23C" />
      <circle cx={46} cy={64} r={4} fill="#D0453F" />
      <circle cx={154} cy={58} r={4} fill="#3F8FBF" />
      <path d="M50 92l7-5M150 90l-7-7M60 38l3 8M142 34l-4 7" stroke={c.main} strokeWidth={4} strokeLinecap="round" />
    </>
  ),
  roll: (c) => (
    <>
      <path d="M58 74v92c24 12 46-10 78 2V74z" fill={PAPER} />
      <path d="M66 100h60M66 116h60M66 132h60" stroke={c.soft} strokeWidth={3} strokeLinecap="round" opacity={0.6} />
      <rect x={40} y={40} width={112} height={42} rx={21} fill={c.main} />
      <ellipse cx={146} cy={61} rx={13} ry={21} fill={c.soft} />
      <ellipse cx={146} cy={61} rx={5} ry={8} fill={c.dark} />
      {shine('M58 50h70', 5, 0.3)}
    </>
  ),
  cake: (c) => (
    <>
      <ellipse cx={100} cy={166} rx={74} ry={11} fill={PAPER} />
      <path d="M38 112l94-42c16 8 26 20 28 36v52H38z" fill="#E7BE82" />
      <path d="M38 124h122v11H38zM38 144h122v9H38z" fill={PAPER} />
      <path d="M38 112l94-42c16 8 26 20 28 36v10c-8 8-14-2-22 4-9 7-14-4-23 2-10 6-15-4-24 1-9 6-14-4-23 1-9 5-14-1-30 0z" fill={c.main} />
      <circle cx={122} cy={66} r={13} fill="#C8374A" />
      <path d="M122 54c2-8 8-11 13-11" fill="none" stroke="#4E8B45" strokeWidth={3} strokeLinecap="round" />
      {shine('M66 106l44-20', 5, 0.35)}
    </>
  ),
  tool: (c) => (
    <>
      <g transform="rotate(-24 100 100)">
        <rect x={93} y={74} width={13} height={104} rx={6.5} fill="#C08A4E" />
        <ellipse cx={99.5} cy={52} rx={25} ry={32} fill="#D6A466" />
        <ellipse cx={99.5} cy={54} rx={16} ry={22} fill="#B9823F" opacity={0.55} />
      </g>
      <g transform="rotate(24 100 100)">
        <rect x={94} y={104} width={13} height={72} rx={6.5} fill={c.main} />
        <path d="M100.5 108c-32-24-26-74 0-78 26 4 32 54 0 78zM100.5 108c-12-24-12-74 0-78M100.5 108c12-24 12-74 0-78" fill="none" stroke={METAL_DARK} strokeWidth={4} />
      </g>
    </>
  ),
}

export interface ProductArtProps extends ArtInput {
  className?: string
  /** za sličice: isti crtež bez slova na etiketi */
  plain?: boolean
}

export function ProductArt({ className = '', plain = false, ...input }: ProductArtProps) {
  const art = productArt(input)
  const text: Writing = { lines: art.lines, size: art.size, brand: input.brand && input.brand !== art.lines[0] ? input.brand : null, plain }
  return (
    <svg viewBox="24 10 152 176" className={className} aria-hidden="true" focusable="false">
      <ellipse cx={100} cy={176} rx={62} ry={7} fill="#101B14" opacity={0.13} />
      {DRAW[art.shape](paintOf(art.color), text, art.fill)}
    </svg>
  )
}
