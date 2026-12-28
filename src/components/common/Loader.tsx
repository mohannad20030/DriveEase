// What we show while something is loading.
export default function Loader({ text = 'Loading', page = false }: { text?: string; page?: boolean }) {
  return (
    <div className={`loader ${page ? 'page' : ''}`} role="status">
      <span className="loader-ring" aria-hidden="true" />
      {text}
    </div>
  )
}
