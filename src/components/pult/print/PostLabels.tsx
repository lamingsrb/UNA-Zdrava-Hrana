// Adresnice i spiskovi za kurira. Pošta ne vraća gotov dokument, pa ih štampa pošiljalac po njenom
// obrascu. Bez stanja i pregledača: isti prikaz radi i na serveru.
import { code128 } from '@/lib/shop/code128'
import { formatPhoneDisplay, formatRsd, formatWeight, orderCodeLabel } from '@/lib/shop/format'
import type { LabelSheet, ManualLabel, PostLabel, PostLabelParty, ShippingSettings } from '@/lib/shop/shipping'
import { site } from '@/lib/site'
import './labels.css'

const money = (para: number) => formatRsd(para / 100)
const day = (date: string) => `${date.split('-').reverse().join('.')}.`
const postage = (label: PostLabel) => (label.codPara ? 'Po ugovoru' : money(label.postagePara))
const payer = (label: PostLabel) => (label.payer === 'POF' ? 'Pošiljalac po fakturi' : 'Pošiljalac u gotovini')

interface Bar {
  start: number
  width: number
}

function bars(value: string): { list: Bar[]; length: number } {
  let position = 10 // mirna zona
  const list: Bar[] = []
  code128(value).forEach((width, index) => {
    if (index % 2 === 0) list.push({ start: position, width })
    position += width
  })
  return { list, length: position + 10 }
}

function Barcode({ value, vertical, className }: { value: string; vertical?: boolean; className: string }) {
  const { list, length } = bars(value)
  return (
    <svg className={className} viewBox={vertical ? `0 0 30 ${length}` : `0 0 ${length} 30`} preserveAspectRatio="none" shapeRendering="crispEdges" role="img" aria-label={`Bar-kod ${value}`}>
      {list.map((bar) =>
        vertical ? (
          <rect key={bar.start} x={0} y={bar.start} width={30} height={bar.width} fill="#000" />
        ) : (
          <rect key={bar.start} x={bar.start} y={0} width={bar.width} height={30} fill="#000" />
        ),
      )}
    </svg>
  )
}

function Party({ title, party }: { title: string; party: PostLabelParty }) {
  return (
    <section>
      <h3>{title}</h3>
      <strong>{party.name}</strong>
      <span>{party.street}</span>
      {party.office.toUpperCase().indexOf(party.city.toUpperCase()) < 0 ? <span>{party.city}</span> : null}
      <span>
        <b className="pe-office">{party.office}</b> <span className="pe-nowrap">PAK {party.pak}</span>
      </span>
      <span>{[party.contact, party.phone].filter(Boolean).join(' · ')}</span>
    </section>
  )
}

function PostLabelCard({ label }: { label: PostLabel }) {
  let rows: [string, string][] = [
    ['Usluga', label.service],
    ['Posebne usluge', label.services.join(', ') || '—'],
    ['Vrednost', label.valuePara ? money(label.valuePara) : '—'],
    ['Otkupnina', label.codPara ? money(label.codPara) : '—'],
  ]
  if (label.codPara) {
    rows = rows.concat([
      ['Dokument, šifra plaćanja', `N, ${label.paymentCode}`],
      ['Račun', label.account],
      ['Poziv na broj', `${label.model} ${label.paymentReference}`],
    ])
  }
  rows = rows.concat([
    ['Masa', `${label.weightGrams} g`],
    ['Sadržaj', label.content],
    ['Poštarinu plaća', payer(label)],
    ['Poštarina', postage(label)],
  ])
  return (
    <article className="pe-label" data-number={label.number}>
      <div className="pe-strip">
        <Barcode value={label.number} vertical className="pe-barcode" />
        <b>{label.number}</b>
      </div>
      <header>
        <strong>POST EXPRESS</strong>
        <span>
          www.postexpress.rs
          <br />
          0800/100-808, 011/3-607-607
        </span>
        <span>
          Datum prijema
          <br />
          <b>{day(label.date)}</b>
        </span>
      </header>
      <div className="pe-parties">
        <Party title="Pošiljalac" party={label.sender} />
        <Party title="Primalac" party={label.recipient} />
      </div>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name} className={name === 'Sadržaj' ? 'pe-clamp' : undefined}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <footer>
        {label.reference}
        {label.note ? ` · Napomena: ${label.note}` : ''}
      </footer>
    </article>
  )
}

/** Naziv, adresa i telefon pošiljaoca; dok vlasnik ne upiše podatke za slanje važe podaci radnje. */
export function senderLines(sender: ShippingSettings): { name: string; address: string; phone: string } {
  const street = [sender.senderStreet, sender.senderNumber].filter(Boolean).join(' ')
  const place = [sender.senderPostal, sender.senderCity].filter(Boolean).join(' ')
  return {
    name: sender.senderName || site.name,
    address: street && place ? `${street}, ${place}` : `${site.address.street}, ${site.address.postalCode} ${site.address.city}`,
    phone: formatPhoneDisplay(sender.senderPhone || site.phones.landline.e164),
  }
}

function ManualLabelCard({ label, sender, part }: { label: ManualLabel; sender: ShippingSettings; part: number }) {
  const from = senderLines(sender)
  const code = orderCodeLabel(label.code)
  return (
    <article className="una-label">
      <header>
        <span>
          Šalje
          <strong>{from.name}</strong>
          {from.address}
          <br />
          {from.phone}
        </span>
        <span style={{ textAlign: 'right' }}>
          Porudžbina
          <strong>{code}</strong>
          {label.parcels > 1 ? `paket ${part} od ${label.parcels}` : formatWeight(label.weightG)}
        </span>
      </header>
      <div className="una-to">
        <b>{label.name}</b>
        <span>{label.address || 'Adresa nije upisana'}</span>
        <span className="una-place">{[label.postalCode, label.city].filter(Boolean).join(' ')}</span>
        <span>{[formatPhoneDisplay(label.phone), label.phone2 ? formatPhoneDisplay(label.phone2) : null].filter(Boolean).join(', ')}</span>
        {label.note ? <span style={{ fontSize: '10pt' }}>Napomena: {label.note}</span> : null}
      </div>
      <div className="una-foot">
        <span>
          {part === 1 && label.codAmount > 0 ? (
            <>
              Otkupnina
              <br />
              <strong>{formatRsd(label.codAmount)}</strong>
            </>
          ) : part > 1 && label.codAmount > 0 ? (
            'Otkupnina je na prvom paketu'
          ) : (
            'Bez otkupnine'
          )}
        </span>
        <span style={{ textAlign: 'center' }}>
          <Barcode value={label.trackingNumber && /^[\x20-\x7e]+$/.test(label.trackingNumber) ? label.trackingNumber : code} className="una-code" />
          <br />
          {label.trackingNumber || code}
        </span>
      </div>
    </article>
  )
}

export function Labels({ sheet }: { sheet: LabelSheet }) {
  const cards: { key: string; node: JSX.Element }[] = sheet.post.map((label) => ({
    key: label.number,
    node: <PostLabelCard key={label.number} label={label} />,
  }))
  sheet.manual.forEach((label) => {
    for (let part = 1; part <= label.parcels; part++) {
      const key = `${label.code}-${part}`
      cards.push({ key, node: <ManualLabelCard key={key} label={label} sender={sheet.sender} part={part} /> })
    }
  })
  const pages: (typeof cards)[] = []
  for (let i = 0; i < cards.length; i += 4) pages.push(cards.slice(i, i + 4))
  return (
    <>
      {pages.map((page) => (
        <div className="pe-label-page" key={page[0].key}>
          {page.map((card) => card.node)}
        </div>
      ))}
    </>
  )
}

/** Prijemna knjiga po Poštinom obrascu: potpisuju je radnica i kurir. */
export function PostBook({ labels, printedAt }: { labels: PostLabel[]; printedAt: string }) {
  const sender = labels[0].sender
  const services: Record<string, number> = {}
  labels.forEach((label) => {
    services[label.service] = (services[label.service] || 0) + 1
  })
  const heads = ['R. br.', 'Prijemni broj', 'Usluga / plaćanje', 'Primalac', 'Adresa / PAK', 'Pošta', 'Telefon', 'Vrednost', 'Otkupnina', 'Masa (g)', 'Sadržaj', 'Poštarina', 'Napomena']
  return (
    <article className="pe-book">
      <header>
        <div>
          <strong>PRIJEMNA KNJIGA — POST EXPRESS</strong>
          <span>
            {sender.name}, {sender.street}, {sender.office} · {sender.phone}
          </span>
        </div>
        <span>Odštampano {printedAt}</span>
      </header>
      <table>
        <thead>
          <tr>
            {heads.map((head) => (
              <th scope="col" key={head}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, index) => (
            <tr key={label.number}>
              <td>{index + 1}</td>
              <td>{label.number}</td>
              <td>
                {label.service}, {payer(label)}
              </td>
              <td>{label.recipient.name}</td>
              <td>
                {label.recipient.street}, PAK {label.recipient.pak}
              </td>
              <td>{label.recipient.office}</td>
              <td className="pe-nowrap">{label.recipient.phone}</td>
              <td>{label.valuePara ? money(label.valuePara) : '—'}</td>
              <td>{label.codPara ? money(label.codPara) : '—'}</td>
              <td>{label.weightGrams}</td>
              <td>{label.content}</td>
              <td>{postage(label)}</td>
              <td>{[label.reference, label.note].filter(Boolean).join(' · ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {Object.keys(services)
          .map((service) => `${service}: ${services[service]}`)
          .join(' · ')}
      </p>
      <p>
        <strong>UKUPNO KOMADA: {labels.length}</strong> · Otkupnina ukupno {money(labels.reduce((sum, label) => sum + label.codPara, 0))}
      </p>
      <footer>
        <span>Predao: ______________________</span>
        <span>Primio: ______________________</span>
        <span>Datum i vreme: ______________________</span>
      </footer>
    </article>
  )
}
