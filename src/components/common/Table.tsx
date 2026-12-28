import type { ReactNode } from 'react'
import Loader from './Loader'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  className?: string
}

interface TableProps<T> {
  columns: Column<T>[]
  rows: T[] | null
  loading?: boolean
  rowKey: (row: T) => string | number
  emptyText?: string
}

// The table that we use on the admin and customer pages.
export default function Table<T>({ columns, rows, loading, rowKey, emptyText = 'Nothing to show yet.' }: TableProps<T>) {
  if (loading && !rows) return <Loader />
  return (
    <div className="table-wrap" aria-busy={loading}>
      <table className="table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody style={{ opacity: loading ? 0.5 : 1 }}>
          {rows && rows.length > 0 ? (
            rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((col) => (
                  <td key={col.key} className={col.className}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="table-empty">
                {emptyText}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
