import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import Button from './Button'
import ConfirmDialog from './ConfirmDialog'
import ErrorMessage from './ErrorMessage'
import Input from './Input'
import Modal from './Modal'
import SearchBar from './SearchBar'
import Table from './Table'

interface Item {
  id: number
  name: string
  description: string | null
}

interface LookupManagerProps<T extends Item> {
  noun: string
  load: () => Promise<T[]>
  create: (input: { name: string; description: string | null }) => Promise<T>
  update: (id: number, input: { name: string; description: string | null }) => Promise<T>
  remove: (id: number) => Promise<void>
}

/** Add / edit / delete screen for simple name + description lists (categories, features). */
export default function LookupManager<T extends Item>({ noun, load, create, update, remove }: LookupManagerProps<T>) {
  const toast = useToast()
  const items = useLiveFetch(load)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<T | 'new' | null>(null)
  const [form, setForm] = useState({ name: '', description: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<T | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  // Opens the form, empty for a new item or filled for an old one.
  const open = (item: T | 'new') => {
    setEditing(item)
    setForm(item === 'new' ? { name: '', description: '' } : { name: item.name, description: item.description ?? '' })
    setError('')
  }

  // Checks the name, then adds or updates the item.
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) return setError('Enter a name.')
    setSaving(true)
    try {
      const input = { name: form.name.trim(), description: form.description.trim() || null }
      if (editing === 'new') await create(input)
      else if (editing) await update(editing.id, input)
      toast.show(`${noun} saved.`)
      setEditing(null)
      items.reload()
    } catch (err) {
      setError(err instanceof ApiError && err.details?.name ? err.details.name : errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  // Deletes the item after the admin confirms.
  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await remove(deleting.id)
      toast.show(`${noun} deleted.`)
      setDeleting(null)
      items.reload()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const rows = (items.data ?? []).filter((i) => i.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <>
      <div className="toolbar">
        <SearchBar value={search} onChange={setSearch} placeholder={`Search ${noun.toLowerCase()}s…`} />
        <Button onClick={() => open('new')}>+ New {noun.toLowerCase()}</Button>
      </div>
      {items.error ? (
        <ErrorMessage message={items.error} onRetry={items.reload} />
      ) : (
        <Table
          loading={items.loading}
          rows={items.data ? rows : null}
          rowKey={(i) => i.id}
          emptyText={`No ${noun.toLowerCase()}s yet.`}
          columns={[
            { key: 'name', header: 'Name', render: (i) => <span className="strong">{i.name}</span> },
            { key: 'description', header: 'Description', render: (i) => i.description ?? <span className="muted">—</span> },
            {
              key: 'actions',
              header: '',
              render: (i) => (
                <div className="table-actions">
                  <button type="button" className="icon-btn" onClick={() => open(i)}>
                    Edit
                  </button>
                  <button type="button" className="icon-btn danger" onClick={() => setDeleting(i)}>
                    Delete
                  </button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Modal open={editing !== null} title={editing === 'new' ? `New ${noun.toLowerCase()}` : `Edit ${noun.toLowerCase()}`} onClose={() => setEditing(null)}>
        <form onSubmit={save} className="stack" noValidate>
          <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={error} />
          <Input label="Description" multiline value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="form-actions" style={{ marginTop: 6 }}>
            <Button type="submit" loading={saving}>
              Save
            </Button>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${noun.toLowerCase()}?`}
        message={`“${deleting?.name ?? ''}” will be removed. This can’t be undone.`}
        confirmText="Delete"
        danger
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}
