import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError, formatDate, pdfUrl, type StudentDocument } from '../api'
import { useAuth } from '../auth'
import PdfViewer from '../components/PdfViewer'
import SignaturePanel from '../components/SignaturePanel'
import Stepper from '../components/Stepper'

export default function DocumentPage() {
  const { id = '' } = useParams()
  const { session } = useAuth()
  const [document, setDocument] = useState<StudentDocument | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setDocument(null)
    setError(null)
    api
      .getDocument(id)
      .then((doc) => !cancelled && setDocument(doc))
      .catch((err) => {
        if (cancelled) return
        setError(
          err instanceof ApiError && (err.status === 404 || err.status === 400)
            ? 'Documentul nu exista.'
            : err instanceof ApiError
              ? err.message
              : 'Documentul nu a putut fi incarcat.',
        )
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (error) {
    return (
      <div className="narrow empty-state card">
        <h1>{error}</h1>
        <Link to="/" className="btn btn-primary">
          Completeaza un formular nou
        </Link>
      </div>
    )
  }

  if (!document) return <p className="loading">Se incarca documentul…</p>

  const { student } = document

  return (
    <>
      <Stepper current={document.signed ? 3 : 2} />

      {document.signed ? (
        <div className="alert alert-success success-banner" role="status">
          <div>
            <strong>Documentul a fost semnat.</strong>
            <span> {formatDate(document.signedAt!)}</span>
          </div>
          <div className="actions">
            <a className="btn btn-primary" href={`/api/documents/${document.id}/pdf`} download>
              Descarca PDF
            </a>
            <Link to="/" className="btn btn-secondary">
              Formular nou
            </Link>
          </div>
        </div>
      ) : (
        <div className="page-heading">
          <h1>Documentul tau</h1>
        </div>
      )}

      <div className={document.signed ? 'document-layout single' : 'document-layout'}>
        <section className="card document-card" aria-label="Document">
          <dl className="summary">
            <div>
              <dt>Student</dt>
              <dd>{student.fullName}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{student.email}</dd>
            </div>
            <div>
              <dt>Curs</dt>
              <dd>{student.course}</dd>
            </div>
            <div>
              <dt>Generat la</dt>
              <dd>{formatDate(document.generatedAt)}</dd>
            </div>
          </dl>
          <PdfViewer key={pdfUrl(document)} src={pdfUrl(document)} title={`Document ${student.fullName}`} />
        </section>

        {!document.signed &&
          (session?.role === 'student' ? (
            <SignaturePanel documentId={document.id} token={session.token} onSigned={setDocument} />
          ) : (
            <section className="card signature-panel">
              <h2>Semnatura</h2>
              <Link to="/" className="btn btn-primary btn-block">
                Conecteaza-te pentru a semna
              </Link>
            </section>
          ))}
      </div>
    </>
  )
}
