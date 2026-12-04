export interface Student {
  id: string
  fullName: string
  email: string
  course: string
  notes: string | null
  createdAt: string
}

export interface StudentDocument {
  id: string
  generatedAt: string
  signedAt: string | null
  signed: boolean
  signatureSource: 'upload' | 'drawn' | null
  student: Student
}

/** The form fields. The email is not sent: the server takes it from the student's session. */
export interface StudentInput {
  fullName: string
  course: string
  notes?: string
}

export type Role = 'student' | 'admin' | 'superadmin'

/** A signed-in person, from /auth/confirm-code. */
export interface Session {
  email: string
  role: Role
  token: string
  expiresAt: string
}

export type StaffRole = 'admin' | 'superadmin'

/** A staff account, as the Users page lists it. */
export interface StaffUser {
  id: string
  email: string
  role: StaffRole
  active: boolean
  /** Created by the app itself (the default super-admin). */
  builtIn: boolean
  /** The default super-admin. */
  isDefault: boolean
  /** False until an invited admin sets a password through the emailed link. */
  hasPassword: boolean
  createdAt: string
  createdBy: string | null
  lastLoginAt: string | null
}

/** Public settings from /auth/config. */
export interface AppConfig {
  studentDomain: string
  accountsResetMinutes: number
  dataResetMinutes: number
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  let message = `A aparut o eroare (${response.status}).`
  try {
    const body = await response.json()
    if (Array.isArray(body.message)) message = body.message.join(' ')
    else if (typeof body.message === 'string') message = body.message
  } catch {
    // Not JSON; keep the generic message.
  }
  return new ApiError(response.status, message)
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, init)
  } catch {
    throw new ApiError(0, 'Serverul nu poate fi contactat. Verifica conexiunea si incearca din nou.')
  }
  if (!response.ok) throw await toApiError(response)
  return response
}

const json = (body: unknown, headers: Record<string, string> = {}, method = 'POST'): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

export const pdfUrl = (doc: StudentDocument) =>
  // The version parameter makes the browser fetch the signed PDF instead of a cached unsigned one.
  `/api/documents/${doc.id}/pdf?v=${doc.signedAt ? 'signed' : 'draft'}`

export const api = {
  async getConfig(): Promise<AppConfig> {
    return (await request('/auth/config')).json()
  },

  async staffLogin(email: string, password: string): Promise<Session> {
    return (await request('/auth/staff-login', json({ email, password }))).json()
  },

  async forgotPassword(email: string): Promise<void> {
    await request('/auth/forgot-password', json({ email }))
  },

  /** The email an invitation or reset link belongs to; fails if the link expired. */
  async checkPasswordLink(token: string): Promise<{ email: string }> {
    return (await request('/auth/password-link', json({ token }))).json()
  },

  async setPassword(token: string, password: string): Promise<Session> {
    return (await request('/auth/set-password', json({ token, password }))).json()
  },

  async requestCode(email: string): Promise<{ email: string; expiresAt: string; resendAfterSeconds: number }> {
    return (await request('/auth/request-code', json({ email }))).json()
  },

  async confirmCode(email: string, code: string): Promise<Session> {
    return (await request('/auth/confirm-code', json({ email, code }))).json()
  },

  async createStudent(input: StudentInput, token: string): Promise<Student> {
    return (await request('/students', json(input, { Authorization: `Bearer ${token}` }))).json()
  },

  async generateDocument(studentId: string, token: string): Promise<StudentDocument> {
    return (await request('/documents', json({ studentId }, { Authorization: `Bearer ${token}` }))).json()
  },

  async getDocument(id: string): Promise<StudentDocument> {
    return (await request(`/documents/${id}`)).json()
  },

  async signDocument(id: string, image: Blob, source: 'upload' | 'drawn', token: string): Promise<StudentDocument> {
    const form = new FormData()
    form.append('source', source)
    form.append('signature', image, source === 'drawn' ? 'signature.png' : 'signature')
    const init = { method: 'POST', body: form, headers: { Authorization: `Bearer ${token}` } }
    return (await request(`/documents/${id}/signature`, init)).json()
  },

  /** Authenticated admin request; returns the raw response (JSON, PDF or image). */
  admin(path: string, token: string): Promise<Response> {
    return request(`/admin${path}`, { headers: { Authorization: `Bearer ${token}` } })
  },

  async listUsers(token: string): Promise<StaffUser[]> {
    return (await api.admin('/users', token)).json()
  },

  async createUser(token: string, email: string, role: StaffRole): Promise<StaffUser> {
    return (await request('/admin/users', json({ email, role }, { Authorization: `Bearer ${token}` }))).json()
  },

  async updateUser(token: string, id: string, changes: { role?: StaffRole; active?: boolean }): Promise<StaffUser> {
    const init = json(changes, { Authorization: `Bearer ${token}` }, 'PATCH')
    return (await request(`/admin/users/${id}`, init)).json()
  },

  async resendInvite(token: string, id: string): Promise<void> {
    await request(`/admin/users/${id}/invite`, json({}, { Authorization: `Bearer ${token}` }))
  },

  async deleteUser(token: string, id: string): Promise<void> {
    await request(`/admin/users/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
  },
}

export const formatDate = (value: string) =>
  new Intl.DateTimeFormat('ro-RO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
