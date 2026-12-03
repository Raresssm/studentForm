import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import SignatureCanvas from 'react-signature-canvas'
import { api, ApiError, type StudentDocument } from '../api'

type Mode = 'drawn' | 'upload'

const MAX_BYTES = 2 * 1024 * 1024
const ACCEPTED_TYPES = ['image/png', 'image/jpeg']

/** Crops a canvas to the drawn strokes (plus padding) so the signature fills its box in the PDF. */
function trimCanvas(source: HTMLCanvasElement, padding = 12): HTMLCanvasElement {
  const ctx = source.getContext('2d')!
  const { width, height } = source
  const pixels = ctx.getImageData(0, 0, width, height).data
  let top = height
  let left = width
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] > 0) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
    }
  }
  if (right < 0) return source
  left = Math.max(0, left - padding)
  top = Math.max(0, top - padding)
  right = Math.min(width - 1, right + padding)
  bottom = Math.min(height - 1, bottom + padding)

  const trimmed = document.createElement('canvas')
  trimmed.width = right - left + 1
  trimmed.height = bottom - top + 1
  trimmed.getContext('2d')!.drawImage(source, left, top, trimmed.width, trimmed.height, 0, 0, trimmed.width, trimmed.height)
  return trimmed
}

const canvasToBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png'),
  )

interface Props {
  documentId: string
  /** The signed-in student's session token; only the document's owner can sign it. */
  token: string
  onSigned: (document: StudentDocument) => void
}

export default function SignaturePanel({ documentId, token, onSigned }: Props) {
  const [mode, setMode] = useState<Mode>('drawn')
  const [hasDrawing, setHasDrawing] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const padRef = useRef<SignatureCanvas>(null)

  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    // The canvas unmounts when switching tabs, so any drawing is discarded.
    setHasDrawing(false)
  }

  const clearDrawing = () => {
    padRef.current?.clear()
    setHasDrawing(false)
  }

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null
    setError(null)
    if (selected && !ACCEPTED_TYPES.includes(selected.type)) {
      setError('Incarca o imagine PNG sau JPEG.')
      event.target.value = ''
      return setFile(null)
    }
    if (selected && selected.size > MAX_BYTES) {
      setError('Imaginea poate avea cel mult 2 MB.')
      event.target.value = ''
      return setFile(null)
    }
    setFile(selected)
  }

  const canSubmit = mode === 'drawn' ? hasDrawing : file !== null

  const submit = async () => {
    setError(null)
    setSubmitting(true)
    try {
      let image: Blob
      if (mode === 'drawn') {
        const pad = padRef.current
        if (!pad || pad.isEmpty()) throw new ApiError(0, 'Deseneaza semnatura inainte de a trimite.')
        image = await canvasToBlob(trimCanvas(pad.getCanvas()))
      } else {
        if (!file) throw new ApiError(0, 'Alege o imagine cu semnatura.')
        image = file
      }
      onSigned(await api.signDocument(documentId, image, mode, token))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Semnatura nu a putut fi trimisa. Incearca din nou.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card signature-panel" aria-labelledby="signature-title">
      <h2 id="signature-title">Adauga semnatura</h2>

      <div className="tabs" role="tablist" aria-label="Metoda de semnare">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'drawn'}
          className={mode === 'drawn' ? 'tab active' : 'tab'}
          onClick={() => switchMode('drawn')}
        >
          Semneaza pe ecran
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'upload'}
          className={mode === 'upload' ? 'tab active' : 'tab'}
          onClick={() => switchMode('upload')}
        >
          Incarca imagine
        </button>
      </div>

      {mode === 'drawn' ? (
        <div className="draw-area">
          <SignatureCanvas
            ref={padRef}
            penColor="#1e2a5a"
            minWidth={0.8}
            maxWidth={2.6}
            canvasProps={{ className: 'signature-canvas', 'aria-label': 'Zona de semnatura' }}
            onEnd={() => setHasDrawing(!padRef.current?.isEmpty())}
          />
          <div className="draw-footer">
            <span />
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearDrawing} disabled={!hasDrawing}>
              Sterge
            </button>
          </div>
        </div>
      ) : (
        <div className="upload-area">
          <label className="dropzone">
            <input type="file" accept="image/png,image/jpeg" onChange={onFileChange} />
            {preview ? (
              <img src={preview} alt="Previzualizare semnatura" />
            ) : (
              <span>
                <strong>Alege o imagine</strong>
                <span className="muted small">PNG sau JPEG, maximum 2 MB</span>
              </span>
            )}
          </label>
          {file && <p className="muted small file-name">{file.name}</p>}
        </div>
      )}

      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}

      <button type="button" className="btn btn-primary btn-block" onClick={submit} disabled={!canSubmit || submitting}>
        {submitting ? 'Se semneaza…' : 'Semneaza documentul'}
      </button>
    </section>
  )
}
