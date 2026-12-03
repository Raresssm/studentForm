import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError, formatDate, type StudentDocument } from '../api'
import { useAuth } from '../auth'

/** Admin files need the Authorization header, so they are fetched as blobs instead of linked directly. */
function useAdminFetch() {
  const { session, logout } = useAuth()
  return useCallback(
    async (path: string) => {
      try {
        return await api.admin(path, session?.token ?? '')
      } catch (err) {
        // Expired or invalid token: drop the session, which sends the admin back to the login page.
        if (err instanceof ApiError && err.status === 401) logout()
        throw err
      }
    },
    [session, logout],
  )
}

function filenameFrom(response: Response, fallback: string) {
  const match = /filename="?([^";]+)"?/i.exec(response.headers.get('Content-Disposition') ?? '')
  return match?.[1] ?? fallback
}

function SignatureThumb({ documentId, name }: { documentId: string; name: string }) {
  const adminFetch = useAdminFetch()
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let url: string | null = null
    let cancelled = false
    adminFetch(`/documents/${documentId}/signature`)
      .then((res) => res.blob())
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [adminFetch, documentId])

  if (failed) return <span className="muted small">Indisponibila</span>
  if (!src) return <span className="signature-thumb skeleton" aria-hidden="true" />
  return <img className="signature-thumb" src={src} alt={`Semnatura lui ${name}`} />
}

function PreviewDialog({ document, onClose }: { document: StudentDocument; onClose: () => void }) {
  const adminFetch = useAdminFetch()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  useEffect(() => {
    let url: string | null = null
    let cancelled = false
    adminFetch(`/documents/${document.id}/download`)
      .then((res) => res.blob())
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
        setSrc(url)
      })
      .catch(() => !cancelled && setError('Documentul nu a putut fi incarcat.'))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [adminFetch, document.id])

  return (
    <dialog ref={dialogRef} className="dialog" onClose={onClose} aria-labelledby="preview-title">
      <header className="dialog-header">
        <div>
          <h2 id="preview-title">{document.student.fullName}</h2>
          <p className="muted small">
            {document.student.course} · {document.student.email}
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialogRef.current?.close()}>
          Inchide
        </button>
      </header>
      <dl className="summary">
        <div>
          <dt>Generat la</dt>
          <dd>{formatDate(document.generatedAt)}</dd>
        </div>
        <div>
          <dt>Semnat la</dt>
          <dd>{formatDate(document.signedAt!)}</dd>
        </div>
        <div>
          <dt>Semnatura</dt>
          <dd>{document.signatureSource === 'drawn' ? 'Desenata pe site' : 'Imagine incarcata'}</dd>
        </div>
        {document.student.notes && (
          <div className="summary-wide">
            <dt>Observatii</dt>
            <dd>{document.student.notes}</dd>
          </div>
        )}
      </dl>
      <div className="pdf-viewer">
        {error ? (
          <p className="alert alert-error">{error}</p>
        ) : src ? (
          <iframe src={src} title={`Document ${document.student.fullName}`} />
        ) : (
          <p className="loading">Se incarca documentul…</p>
        )}
      </div>
    </dialog>
  )
}

export default function AdminDocumentsPage() {
  const adminFetch = useAdminFetch()
  const [documents, setDocuments] = useState<StudentDocument[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [preview, setPreview] = useState<StudentDocument | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setDocuments(await (await adminFetch('/documents')).json())
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Lista de documente nu a putut fi incarcata.')
    }
  }, [adminFetch])

  useEffect(() => {
    void load()
  }, [load])

  const download = async (document: StudentDocument) => {
    setDownloading(document.id)
    try {
      const response = await adminFetch(`/documents/${document.id}/download`)
      const url = URL.createObjectURL(await response.blob())
      const link = window.document.createElement('a')
      link.href = url
      link.download = filenameFrom(response, `document-${document.id}.pdf`)
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Descarcarea a esuat.')
    } finally {
      setDownloading(null)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ro')
    if (!documents || !q) return documents
    return documents.filter((d) =>
      [d.student.fullName, d.student.email, d.student.course].some((v) => v.toLocaleLowerCase('ro').includes(q)),
    )
  }, [documents, query])

  return (
    <>
      <div className="admin-heading">
        <div>
          <h1>Documente semnate</h1>
          {documents && (
            <p className="muted">
              {documents.length} {documents.length === 1 ? 'document' : 'documente'}
            </p>
          )}
        </div>
        <div className="admin-tools">
          <input
            type="search"
            placeholder="Cauta dupa nume, email sau curs"
            aria-label="Cauta documente"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="btn btn-secondary" onClick={() => void load()}>
            Reincarca
          </button>
        </div>
      </div>

      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}

      {!filtered ? (
        !error && <p className="loading">Se incarca documentele…</p>
      ) : filtered.length === 0 ? (
        <div className="card empty-state">
          <p>{documents?.length ? 'Niciun document nu corespunde cautarii.' : 'Nu exista inca documente semnate.'}</p>
        </div>
      ) : (
        <div className="card table-card">
          <table className="documents-table">
            <thead>
              <tr>
                <th scope="col">Student</th>
                <th scope="col">Curs</th>
                <th scope="col">Generat la</th>
                <th scope="col">Semnat la</th>
                <th scope="col">Semnatura</th>
                <th scope="col">
                  <span className="sr-only">Actiuni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((doc) => (
                <tr key={doc.id}>
                  <td data-label="Student">
                    <div className="student-cell">
                      <strong>{doc.student.fullName}</strong>
                      <span className="muted small">{doc.student.email}</span>
                    </div>
                  </td>
                  <td data-label="Curs">{doc.student.course}</td>
                  <td data-label="Generat la">{formatDate(doc.generatedAt)}</td>
                  <td data-label="Semnat la">{formatDate(doc.signedAt!)}</td>
                  <td data-label="Semnatura">
                    <SignatureThumb documentId={doc.id} name={doc.student.fullName} />
                  </td>
                  <td className="row-actions">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPreview(doc)}>
                      Vizualizeaza
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => void download(doc)}
                      disabled={downloading === doc.id}
                    >
                      {downloading === doc.id ? 'Se descarca…' : 'Descarca'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {preview && <PreviewDialog document={preview} onClose={() => setPreview(null)} />}
    </>
  )
}
