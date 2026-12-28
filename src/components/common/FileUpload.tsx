import { useId, useState } from 'react'

interface FileUploadProps {
  label: string
  file: File | null
  onChange: (file: File | null) => void
  accept?: string
  error?: string
}

// Lets the user choose a file, or drop it in the box.
export default function FileUpload({
  label,
  file,
  onChange,
  accept = 'image/jpeg,image/png,image/webp,application/pdf',
  error,
}: FileUploadProps) {
  const id = useId()
  const [dragging, setDragging] = useState(false)

  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label" id={`${id}-label`}>
        {label}
      </span>
      <div
        className={`file-drop ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          onChange(e.dataTransfer.files[0] ?? null)
        }}
      >
        <input
          type="file"
          accept={accept}
          aria-labelledby={`${id}-label`}
          onChange={(e) => {
            onChange(e.target.files?.[0] ?? null)
            // Clear the native input so picking the same file again still triggers a change.
            e.target.value = ''
          }}
        />
        <strong>{file ? file.name : 'Drop a file or click to browse'}</strong>
        <span>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : 'JPG, PNG, WEBP or PDF · up to 5 MB'}</span>
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}
