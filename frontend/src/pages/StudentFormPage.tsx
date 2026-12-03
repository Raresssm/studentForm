import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, ApiError, type Session, type StudentInput } from '../api'
import { useAuth } from '../auth'
import SignIn from '../components/SignIn'
import Stepper from '../components/Stepper'

type Field = keyof StudentInput
type Errors = Partial<Record<Field, string>>

const NOTES_MAX = 2000
/** "ioana.popescu" → "Ioana Popescu": a starting guess for the name, which the student can edit. */
function nameFromEmail(email: string): string {
  return email
    .split('@')[0]
    .split(/[._-]+/)
    .filter((part) => /^[a-z]+$/i.test(part))
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ')
}

function validate(values: Required<StudentInput>): Errors {
  const errors: Errors = {}
  if (!values.fullName.trim()) errors.fullName = 'Introdu numele complet.'
  else if (values.fullName.trim().length > 150) errors.fullName = 'Numele poate avea cel mult 150 de caractere.'
  if (!values.course.trim()) errors.course = 'Introdu cursul.'
  else if (values.course.trim().length > 150) errors.course = 'Numele cursului poate avea cel mult 150 de caractere.'
  if (values.notes.length > NOTES_MAX) errors.notes = `Observatiile pot avea cel mult ${NOTES_MAX} de caractere.`
  return errors
}

export default function StudentFormPage() {
  const navigate = useNavigate()
  const { session, isStaff, signIn, logout } = useAuth()
  const student = session?.role === 'student' ? session : null
  const [notice, setNotice] = useState<string | null>(null)
  const [values, setValues] = useState<Required<StudentInput>>(() => ({
    fullName: student ? nameFromEmail(student.email) : '',
    course: '',
    notes: '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSignedIn = (result: Session) => {
    signIn(result)
    setNotice(null)
    // One sign-in for everyone: staff go straight to the signed documents.
    if (result.role !== 'student') return navigate('/admin')
    setValues((v) => (v.fullName ? v : { ...v, fullName: nameFromEmail(result.email) }))
  }

  const signOut = (message: string | null = null) => {
    logout()
    setNotice(message)
  }

  const update = (field: Field, value: string) => {
    const next = { ...values, [field]: value }
    setValues(next)
    if (touched[field]) setErrors(validate(next))
  }

  const blur = (field: Field) => {
    setTouched((t) => ({ ...t, [field]: true }))
    setErrors(validate(values))
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!student) return
    const found = validate(values)
    setErrors(found)
    setTouched({ fullName: true, course: true, notes: true })
    if (Object.keys(found).length > 0) {
      const first = (['fullName', 'course', 'notes'] as Field[]).find((f) => found[f])
      if (first) document.getElementById(first)?.focus()
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const created = await api.createStudent(
        {
          fullName: values.fullName.trim(),
          course: values.course.trim(),
          notes: values.notes.trim() || undefined,
        },
        student.token,
      )
      const document = await api.generateDocument(created.id, student.token)
      navigate(`/documents/${document.id}`)
    } catch (err) {
      setSubmitting(false)
      if (err instanceof ApiError && err.status === 401) {
        // The session expired; the typed values stay in state for after signing in again.
        signOut('Verificarea a expirat. Confirma din nou adresa de student, datele completate raman salvate.')
        return
      }
      setSubmitError(err instanceof ApiError ? err.message : 'Documentul nu a putut fi generat. Incearca din nou.')
    }
  }

  const fieldProps = (field: Field) => ({
    id: field,
    name: field,
    value: values[field],
    onBlur: () => blur(field),
    'aria-invalid': touched[field] && errors[field] ? true : undefined,
    'aria-describedby': touched[field] && errors[field] ? `${field}-error` : undefined,
  })

  const fieldError = (field: Field) =>
    touched[field] && errors[field] ? (
      <p id={`${field}-error`} className="field-error">
        {errors[field]}
      </p>
    ) : null

  if (isStaff) return <Navigate to="/admin" replace />

  return (
    <>
      <Stepper current={1} />
      <div className="narrow">
        <div className="page-heading">
          <h1>Formular student</h1>
        </div>

        {!student ? (
          <SignIn
            onSignedIn={onSignedIn}
            notice={notice}
          />
        ) : (
          <form className="card form" onSubmit={onSubmit} noValidate>
            <div className="field">
              <span className="label">Email</span>
              <div className="verified-email">
                <span className="verified-badge" aria-hidden="true">
                  ✓
                </span>
                <span className="verified-address">{student.email}</span>
                <button type="button" className="link-button" onClick={() => signOut()}>
                  Schimba
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="fullName">Nume complet</label>
              <input
                {...fieldProps('fullName')}
                type="text"
                autoComplete="name"
                placeholder="ex. Maria Popescu"
                onChange={(e) => update('fullName', e.target.value)}
              />
              {fieldError('fullName')}
            </div>

            <div className="field">
              <label htmlFor="course">Curs</label>
              <input
                {...fieldProps('course')}
                type="text"
                placeholder="ex. Programare Web"
                onChange={(e) => update('course', e.target.value)}
              />
              {fieldError('course')}
            </div>

            <div className="field">
              <label htmlFor="notes">
                Observatii <span className="optional">(optional)</span>
              </label>
              <textarea {...fieldProps('notes')} rows={4} onChange={(e) => update('notes', e.target.value)} />
              <div className="field-meta">
                {fieldError('notes') ?? <span />}
                <span className={values.notes.length > NOTES_MAX ? 'counter over' : 'counter'}>
                  {values.notes.length}/{NOTES_MAX}
                </span>
              </div>
            </div>

            {submitError && (
              <p className="alert alert-error" role="alert">
                {submitError}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Se genereaza documentul…' : 'Genereaza documentul'}
            </button>
          </form>
        )}
      </div>
    </>
  )
}
