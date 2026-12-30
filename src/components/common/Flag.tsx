import type { CountryCode } from '../../utils/phone'

const FLAGS = import.meta.glob<string>('/node_modules/country-flag-icons/3x2/*.svg', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
})

// Shows the flag of a country. We use pictures, because Windows does not show flag emojis.
export default function Flag({ country }: { country: CountryCode }) {
  return <img className="flag" src={FLAGS[`/node_modules/country-flag-icons/3x2/${country}.svg`]} alt="" loading="lazy" />
}
