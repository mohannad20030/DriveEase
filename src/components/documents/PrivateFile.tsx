import { useEffect, useState } from 'react'
import { getCompanyDocumentFile, getUserDocumentFile } from '../../api/verificationApi'
import { useFetch } from '../../hooks/useFetch'

interface PrivateFileProps {
  documentId: number
  companyId?: number | null
  hasFile: boolean
  name: string
}

// Downloads a private document and shows it. A PDF gets a link to open it.
export default function PrivateFile({ documentId, companyId, hasFile, name }: PrivateFileProps) {
  const file = useFetch(async () => {
    if (!hasFile) return null
    if (companyId) return getCompanyDocumentFile(companyId, documentId)
    return getUserDocumentFile(documentId)
  }, [documentId, companyId, hasFile])

  const [address, setAddress] = useState('')

  useEffect(() => {
    if (!file.data) return
    const newAddress = URL.createObjectURL(file.data)
    setAddress(newAddress)
    return () => {
      URL.revokeObjectURL(newAddress)
      setAddress('')
    }
  }, [file.data])

  if (!hasFile) return <div className="doc-preview">File not available</div>
  if (file.error) return <div className="doc-preview">{file.error}</div>
  if (!file.data || !address) return <div className="doc-preview">Loading…</div>

  const isImage = file.data.type.startsWith('image/')

  return (
    <a className="doc-preview" href={address} target="_blank" rel="noreferrer">
      {isImage ? <img src={address} alt={name} /> : 'Open file'}
    </a>
  )
}
