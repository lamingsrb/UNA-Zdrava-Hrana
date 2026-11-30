'use client'

// Kontrolna tabla — tim: radnice i administratori. Dodavanje (nasumična privremena lozinka od 12 znakova,
// prikazuje se jednom, menja se pri prvoj prijavi), izmena imena i uloge, nova lozinka,
// isključivanje/uključivanje. Zaštite su na serveru (ne sebe, ne poslednjeg administratora).
// API: GET/POST /api/admin/tim, PATCH/POST /api/admin/tim/{id}.
import { motion, useReducedMotion } from 'framer-motion'
import { KeyRound, Pencil, RefreshCw, ShieldCheck, User, UserCheck, UserPlus, UserX, Users } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  Chip,
  EmptyState,
  Field,
  IconButton,
  Modal,
  TextInput,
  useConfirm,
  useToast,
} from '@/components/admin/ui'
import { apiGet, apiPatch, apiPost, errorMessage, fieldErrors, isShopApiError } from '@/lib/shop/api-client'
import type { AdminTeamMember, TeamSecretResult } from '@/lib/shop/admin/ops-admin'
import { formatDate, formatDateTime, timeAgo } from '@/lib/shop/format'
import type { StaffRole } from '@/lib/shop/types'
import { ROLE_HINTS, ROLE_LABELS, initials } from './labels'
import { itemMotion } from './motion'
import { OneTimeSecret } from './OneTimeSecret'

const USERNAME_RE = /^[a-z0-9._-]{3,32}$/
const PASSWORD_RE = /^\S{10,64}$/
const ROLES: StaffRole[] = ['worker', 'admin']
const FOLD: Record<string, string> = {
  č: 'c',
  ć: 'c',
  š: 's',
  ž: 'z',
  đ: 'dj',
  Č: 'c',
  Ć: 'c',
  Š: 's',
  Ž: 'z',
  Đ: 'dj',
}

type FormErrors = Record<string, string>

function sortMembers(list: AdminTeamMember[]): AdminTeamMember[] {
  return list.slice().sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1
    if (a.role !== b.role) return a.role === 'admin' ? -1 : 1
    return a.displayName.localeCompare(b.displayName, 'sr')
  })
}

function upsertMember(list: AdminTeamMember[], member: AdminTeamMember): AdminTeamMember[] {
  let found = false
  const next = list.map((item) => {
    if (item.id !== member.id) return item
    found = true
    return member
  })
  if (!found) next.push(member)
  return sortMembers(next)
}

function suggestUsername(displayName: string): string {
  return displayName
    .replace(/[čćšžđČĆŠŽĐ]/g, (ch) => FOLD[ch] || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+/, '')
    .replace(/[._-]+$/, '')
    .slice(0, 32)
}

// isti oblik kao serverski generateTempPassword: 12 znakova bez lako zamenljivih (0/o, 1/l/i), po 4 u grupi
const TEMP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

function randomTempPassword(): string {
  // odbacuju se bajtovi iznad najvećeg umnoška dužine alfabeta, da svaki znak bude jednako verovatan
  const limit = 256 - (256 % TEMP_ALPHABET.length)
  const bytes = new Uint8Array(64)
  let out = ''
  let count = 0
  while (count < 12) {
    window.crypto.getRandomValues(bytes)
    for (let i = 0; i < bytes.length && count < 12; i++) {
      if (bytes[i] >= limit) continue
      if (count > 0 && count % 4 === 0) out += '-'
      out += TEMP_ALPHABET.charAt(bytes[i] % TEMP_ALPHABET.length)
      count++
    }
  }
  return out
}

function cleanName(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function TeamView({
  initialMembers,
  currentStaffId,
}: {
  initialMembers: AdminTeamMember[]
  currentStaffId: string
}) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const confirm = useConfirm()

  const [members, setMembers] = useState<AdminTeamMember[]>(() => sortMembers(initialMembers))
  const [rowBusy, setRowBusy] = useState<string | null>(null)
  const [reloading, setReloading] = useState(false)
  const [now] = useState(() => Date.now())

  // dodavanje člana
  const [addOpen, setAddOpen] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [usernameTouched, setUsernameTouched] = useState(false)
  const [role, setRole] = useState<StaffRole>('worker')
  const [password, setPassword] = useState('')
  const [addErrors, setAddErrors] = useState<FormErrors>({})
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<TeamSecretResult | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  // izmena člana
  const [editing, setEditing] = useState<AdminTeamMember | null>(null)
  const [editName, setEditName] = useState('')
  const [editRole, setEditRole] = useState<StaffRole>('worker')
  const [editErrors, setEditErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const editNameRef = useRef<HTMLInputElement>(null)

  // nova lozinka postojećem članu
  const [resetResult, setResetResult] = useState<TeamSecretResult | null>(null)

  const activeAdmins = members.filter((member) => member.active && member.role === 'admin').length

  const reloadMembers = async () => {
    setReloading(true)
    try {
      const res = await apiGet<{ members: AdminTeamMember[] }>('/api/admin/tim')
      setMembers(sortMembers(res.members))
    } catch (err) {
      toast.error('Lista tima nije osvežena', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
    } finally {
      setReloading(false)
    }
  }

  const openAdd = () => {
    setDisplayName('')
    setUsername('')
    setUsernameTouched(false)
    setRole('worker')
    setPassword(randomTempPassword())
    setAddErrors({})
    setCreated(null)
    setAddOpen(true)
  }

  const closeAdd = () => {
    if (creating) return
    setAddOpen(false)
    setCreated(null)
  }

  const onDisplayNameChange = (value: string) => {
    setDisplayName(value)
    if (!usernameTouched) setUsername(suggestUsername(value))
    if (addErrors.displayName) setAddErrors((prev) => ({ ...prev, displayName: '' }))
  }

  const validateAdd = (): FormErrors => {
    const errors: FormErrors = {}
    const name = cleanName(displayName)
    if (!name) errors.displayName = 'Upišite ime i prezime.'
    else if (name.length > 80) errors.displayName = 'Ime može imati najviše 80 znakova.'
    if (!USERNAME_RE.test(username.trim().toLowerCase())) {
      errors.username = 'Korisničko ime: 3–32 znaka — mala slova, cifre, tačka, crtica ili donja crta.'
    }
    if (password && !PASSWORD_RE.test(password)) errors.password = 'Lozinka: 10–64 znaka, bez razmaka.'
    if (!password) errors.password = 'Upišite privremenu lozinku ili napravite novu.'
    return errors
  }

  const submitAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (creating) return
    const errors = validateAdd()
    if (Object.keys(errors).length > 0) {
      setAddErrors(errors)
      return
    }
    setCreating(true)
    try {
      const result = await apiPost<TeamSecretResult>('/api/admin/tim', {
        username: username.trim().toLowerCase(),
        displayName: cleanName(displayName),
        role,
        password,
      })
      setMembers((prev) => upsertMember(prev, result.member))
      setCreated(result)
      toast.success('Član tima je dodat', result.member.displayName)
    } catch (err) {
      const fields = fieldErrors(err)
      if (Object.keys(fields).length > 0) setAddErrors(fields)
      toast.error('Član tima nije dodat', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
    } finally {
      setCreating(false)
    }
  }

  const openEdit = (member: AdminTeamMember) => {
    setEditing(member)
    setEditName(member.displayName)
    setEditRole(member.role)
    setEditErrors({})
  }

  const closeEdit = () => {
    if (saving) return
    setEditing(null)
  }

  const submitEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editing || saving) return
    const name = cleanName(editName)
    if (!name) {
      setEditErrors({ displayName: 'Upišite ime i prezime.' })
      return
    }
    if (name.length > 80) {
      setEditErrors({ displayName: 'Ime može imati najviše 80 znakova.' })
      return
    }
    const patch: { displayName?: string; role?: StaffRole } = {}
    if (name !== editing.displayName) patch.displayName = name
    if (editRole !== editing.role) patch.role = editRole
    if (!patch.displayName && !patch.role) {
      setEditing(null)
      return
    }
    setSaving(true)
    try {
      const res = await apiPatch<{ member: AdminTeamMember }>(`/api/admin/tim/${editing.id}`, patch)
      setMembers((prev) => upsertMember(prev, res.member))
      setEditing(null)
      toast.success('Izmene su sačuvane', res.member.displayName)
    } catch (err) {
      const fields = fieldErrors(err)
      if (Object.keys(fields).length > 0) setEditErrors(fields)
      toast.error('Izmene nisu sačuvane', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
      if (isShopApiError(err) && err.status === 409) void reloadMembers()
    } finally {
      setSaving(false)
    }
  }

  const resetPassword = async (member: AdminTeamMember) => {
    if (rowBusy) return
    const proceed = await confirm({
      title: `Nova lozinka za ${member.displayName}?`,
      description:
        'Stara lozinka odmah prestaje da važi i sve prijave ovog naloga se prekidaju. Pri sledećoj prijavi mora se postaviti nova lozinka.',
      confirmLabel: 'Napravi lozinku',
      tone: 'honey',
    })
    if (!proceed) return
    setRowBusy(`reset:${member.id}`)
    try {
      const result = await apiPost<TeamSecretResult>(`/api/admin/tim/${member.id}`, { action: 'reset_password' })
      setMembers((prev) => upsertMember(prev, result.member))
      setResetResult(result)
    } catch (err) {
      toast.error('Lozinka nije promenjena', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
    } finally {
      setRowBusy(null)
    }
  }

  const toggleActive = async (member: AdminTeamMember) => {
    if (rowBusy) return
    const deactivating = member.active
    const proceed = await confirm(
      deactivating
        ? {
            title: `Isključiti nalog — ${member.displayName}?`,
            description:
              'Prijave ovog naloga se odmah prekidaju i više ne može da se prijavi u Pult ni u Kontrolnu tablu. Istorija rada ostaje sačuvana.',
            confirmLabel: 'Isključi nalog',
            tone: 'danger',
          }
        : {
            title: `Uključiti nalog — ${member.displayName}?`,
            description: 'Nalog će ponovo moći da se prijavi postojećom lozinkom.',
            confirmLabel: 'Uključi nalog',
            tone: 'primary',
          },
    )
    if (!proceed) return
    setRowBusy(`active:${member.id}`)
    try {
      const res = await apiPatch<{ member: AdminTeamMember }>(`/api/admin/tim/${member.id}`, { active: !deactivating })
      setMembers((prev) => upsertMember(prev, res.member))
      toast.success(deactivating ? 'Nalog je isključen' : 'Nalog je uključen', res.member.displayName)
    } catch (err) {
      toast.error('Izmena nije sačuvana', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
      if (isShopApiError(err) && err.status === 409) void reloadMembers()
    } finally {
      setRowBusy(null)
    }
  }

  const activeCount = members.filter((member) => member.active).length
  const editingSelf = editing !== null && editing.id === currentStaffId
  const editingLastAdmin =
    editing !== null && editing.role === 'admin' && editing.active && activeAdmins <= 1

  return (
    <>
      <AdminPageHeader
        eyebrow="Podešavanja"
        title="Tim"
        description="Radnice rade u Pultu, administratori i u Kontrolnoj tabli. Svako ima svoj nalog i lozinku."
        actions={
          <>
            <IconButton
              label="Osveži listu tima"
              variant="secondary"
              onClick={() => void reloadMembers()}
              disabled={reloading}
              icon={<RefreshCw className={`h-4 w-4 ${reloading ? 'animate-spin' : ''}`} aria-hidden="true" />}
            />
            <Button
              onClick={openAdd}
              icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
              data-testid="admin-team-add"
            >
              Dodaj člana
            </Button>
          </>
        }
      />

      {members.length === 0 ? (
        <div className={ADMIN.card}>
          <EmptyState
            icon={<Users className="h-6 w-6" aria-hidden="true" />}
            title="Tim još nema članova"
            description="Dodajte radnicu da bi mogla da pakuje porudžbine u Pultu."
            action={
              <Button onClick={openAdd} icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}>
                Dodaj člana
              </Button>
            }
          />
        </div>
      ) : (
        <section aria-label="Članovi tima" className={`${ADMIN.card} overflow-hidden`}>
          <p className={`border-b border-cream-100/[0.06] px-4 py-3 text-xs sm:px-5 ${ADMIN.subtle}`}>
            Aktivnih: {activeCount} od {members.length}
          </p>
          <ul data-testid="admin-team-table" className="divide-y divide-cream-100/[0.06]">
            {members.map((member, index) => {
              const self = member.id === currentStaffId
              const lastAdmin = member.role === 'admin' && member.active && activeAdmins <= 1
              const lockActive = self || (member.active && lastAdmin)
              return (
                <motion.li
                  key={member.id}
                  {...itemMotion(reduce, index)}
                  data-testid="admin-team-row"
                  data-username={member.username}
                  className={`px-4 py-4 sm:px-5 ${member.active ? '' : 'bg-cream-100/[0.015]'}`}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold ring-1 ${
                          !member.active
                            ? 'bg-cream-100/[0.05] text-cream-200/45 ring-cream-100/10'
                            : member.role === 'admin'
                              ? 'bg-honey-400/15 text-honey-200 ring-honey-300/25'
                              : 'bg-leaf-400/15 text-leaf-200 ring-leaf-300/20'
                        }`}
                      >
                        {initials(member.displayName)}
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span
                            className={`truncate text-[15px] font-semibold ${member.active ? 'text-cream-50' : 'text-cream-200/55'}`}
                          >
                            {member.displayName}
                          </span>
                          {self ? <Chip tone="sky">Vi</Chip> : null}
                        </p>
                        <p className={`truncate font-mono text-xs ${ADMIN.muted}`}>@{member.username}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Chip
                            tone={member.role === 'admin' ? 'honey' : 'leaf'}
                            icon={member.role === 'admin' ? <ShieldCheck aria-hidden="true" /> : <User aria-hidden="true" />}
                          >
                            {ROLE_LABELS[member.role]}
                          </Chip>
                          {member.active ? (
                            <Chip tone="leaf">aktivan nalog</Chip>
                          ) : (
                            <Chip tone="rose">isključen</Chip>
                          )}
                          {member.mustChangePassword && member.active ? (
                            <Chip tone="honey" icon={<KeyRound aria-hidden="true" />}>
                              menja lozinku pri prijavi
                            </Chip>
                          ) : null}
                          <span className={`text-[11px] ${ADMIN.subtle}`}>
                            {member.lastLoginAt ? (
                              <>
                                prijava{' '}
                                <time
                                  dateTime={member.lastLoginAt}
                                  title={formatDateTime(member.lastLoginAt)}
                                  suppressHydrationWarning
                                >
                                  {timeAgo(member.lastLoginAt, now)}
                                </time>
                              </>
                            ) : (
                              <>bez prijave · nalog od {formatDate(member.createdAt)}</>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 lg:shrink-0 lg:justify-end">
                      <Button
                        variant="ghost"
                        onClick={() => openEdit(member)}
                        disabled={rowBusy !== null}
                        icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                        aria-label={`Izmeni — ${member.displayName}`}
                      >
                        Izmeni
                      </Button>
                      {member.active ? (
                        <Button
                          variant="ghost"
                          onClick={() => void resetPassword(member)}
                          loading={rowBusy === `reset:${member.id}`}
                          disabled={rowBusy !== null && rowBusy !== `reset:${member.id}`}
                          icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                          aria-label={`Nova lozinka — ${member.displayName}`}
                        >
                          Nova lozinka
                        </Button>
                      ) : null}
                      <Button
                        variant={member.active ? 'ghost' : 'secondary'}
                        onClick={() => void toggleActive(member)}
                        loading={rowBusy === `active:${member.id}`}
                        disabled={lockActive || (rowBusy !== null && rowBusy !== `active:${member.id}`)}
                        title={
                          self
                            ? 'Svoj nalog ne možete isključiti.'
                            : lockActive
                              ? 'Ovo je jedini aktivni administrator — prvo dodajte ili uključite drugog.'
                              : undefined
                        }
                        icon={
                          member.active ? (
                            <UserX className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <UserCheck className="h-4 w-4" aria-hidden="true" />
                          )
                        }
                        aria-label={`${member.active ? 'Isključi' : 'Uključi'} — ${member.displayName}`}
                      >
                        {member.active ? 'Isključi' : 'Uključi'}
                      </Button>
                    </div>
                  </div>
                  {lockActive && member.active ? (
                    <p className={`mt-2 text-[11px] lg:text-right ${ADMIN.subtle}`}>
                      {self
                        ? 'Ovo ste vi — svoj nalog ne možete isključiti.'
                        : 'Jedini aktivni administrator ne može se isključiti.'}
                    </p>
                  ) : null}
                </motion.li>
              )
            })}
          </ul>
        </section>
      )}

      <Modal
        open={addOpen}
        onClose={closeAdd}
        title={created ? 'Član tima je dodat' : 'Novi član tima'}
        description={
          created
            ? undefined
            : 'Privremena lozinka se prikazuje samo jednom. Pri prvoj prijavi član tima postavlja svoju lozinku.'
        }
        size="md"
        initialFocusRef={created ? undefined : nameRef}
        footer={
          created ? (
            <Button onClick={closeAdd} data-testid="admin-team-done">
              Gotovo
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={closeAdd} disabled={creating}>
                Odustani
              </Button>
              <Button type="submit" form="team-add-form" loading={creating} data-testid="admin-team-create">
                Dodaj člana
              </Button>
            </>
          )
        }
      >
        {created ? (
          <OneTimeSecret
            secret={created.temporaryPassword}
            testId="admin-team-temp-password"
            instruction={
              <>
                Predajte lozinku lično ili je kažite telefonom. {created.member.displayName} se prijavljuje korisničkim
                imenom i ovom lozinkom, a zatim postavlja svoju lozinku.
              </>
            }
            extra={
              <p className="text-sm text-cream-100">
                Korisničko ime: <span className="select-all font-mono font-semibold">{created.member.username}</span>
              </p>
            }
          />
        ) : (
          <form id="team-add-form" onSubmit={submitAdd} noValidate className="space-y-4">
            <Field label="Ime i prezime" htmlFor="team-display-name" required error={addErrors.displayName || null}>
              <TextInput
                ref={nameRef}
                id="team-display-name"
                value={displayName}
                maxLength={80}
                autoComplete="off"
                invalid={Boolean(addErrors.displayName)}
                onChange={(event) => onDisplayNameChange(event.target.value)}
              />
            </Field>
            <Field
              label="Korisničko ime"
              htmlFor="team-username"
              required
              hint="Za prijavu: mala slova, cifre, tačka, crtica ili donja crta (3–32)."
              error={addErrors.username || null}
            >
              <TextInput
                id="team-username"
                value={username}
                maxLength={32}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                invalid={Boolean(addErrors.username)}
                className="font-mono"
                onChange={(event) => {
                  setUsername(event.target.value.toLowerCase().replace(/\s+/g, ''))
                  setUsernameTouched(true)
                  if (addErrors.username) setAddErrors((prev) => ({ ...prev, username: '' }))
                }}
              />
            </Field>
            <fieldset>
              <legend className={ADMIN.label}>Uloga</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {ROLES.map((value) => (
                  <RoleOption
                    key={value}
                    name="team-add-role"
                    value={value}
                    checked={role === value}
                    onSelect={setRole}
                  />
                ))}
              </div>
              {addErrors.role ? <p className={`mt-1 ${ADMIN.error}`}>{addErrors.role}</p> : null}
            </fieldset>
            <Field
              label="Privremena lozinka"
              htmlFor="team-password"
              required
              hint="Napravljena je automatski (12 nasumičnih znakova). Ako je menjate: najmanje 10 znakova, bez razmaka."
              error={addErrors.password || null}
            >
              <div className="flex gap-2">
                <TextInput
                  id="team-password"
                  value={password}
                  maxLength={64}
                  autoComplete="off"
                  spellCheck={false}
                  invalid={Boolean(addErrors.password)}
                  className="font-mono"
                  onChange={(event) => {
                    setPassword(event.target.value)
                    if (addErrors.password) setAddErrors((prev) => ({ ...prev, password: '' }))
                  }}
                />
                <IconButton
                  label="Napravi novu privremenu lozinku"
                  variant="secondary"
                  onClick={() => {
                    setPassword(randomTempPassword())
                    setAddErrors((prev) => ({ ...prev, password: '' }))
                  }}
                  icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                />
              </div>
            </Field>
          </form>
        )}
      </Modal>

      <Modal
        open={editing !== null}
        onClose={closeEdit}
        title={editing ? `Izmena — ${editing.displayName}` : 'Izmena'}
        description={editing ? `Korisničko ime @${editing.username} se ne menja.` : undefined}
        size="md"
        initialFocusRef={editNameRef}
        footer={
          <>
            <Button variant="ghost" onClick={closeEdit} disabled={saving}>
              Odustani
            </Button>
            <Button type="submit" form="team-edit-form" loading={saving} data-testid="admin-team-save">
              Sačuvaj
            </Button>
          </>
        }
      >
        {editing ? (
          <form id="team-edit-form" onSubmit={submitEdit} noValidate className="space-y-4">
            <Field label="Ime i prezime" htmlFor="team-edit-name" required error={editErrors.displayName || null}>
              <TextInput
                ref={editNameRef}
                id="team-edit-name"
                value={editName}
                maxLength={80}
                autoComplete="off"
                invalid={Boolean(editErrors.displayName)}
                onChange={(event) => {
                  setEditName(event.target.value)
                  if (editErrors.displayName) setEditErrors((prev) => ({ ...prev, displayName: '' }))
                }}
              />
            </Field>
            <fieldset disabled={editingSelf || editingLastAdmin}>
              <legend className={ADMIN.label}>Uloga</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {ROLES.map((value) => (
                  <RoleOption
                    key={value}
                    name="team-edit-role"
                    value={value}
                    checked={editRole === value}
                    onSelect={setEditRole}
                    disabled={editingSelf || editingLastAdmin}
                  />
                ))}
              </div>
              {editingSelf ? (
                <p className={`mt-2 ${ADMIN.hint}`}>Svoju ulogu ne možete da promenite.</p>
              ) : editingLastAdmin ? (
                <p className={`mt-2 ${ADMIN.hint}`}>Ovo je jedini aktivni administrator — uloga ostaje ista.</p>
              ) : null}
              {editErrors.role ? <p className={`mt-1 ${ADMIN.error}`}>{editErrors.role}</p> : null}
            </fieldset>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={resetResult !== null}
        onClose={() => setResetResult(null)}
        title="Nova privremena lozinka"
        size="md"
        footer={
          <Button onClick={() => setResetResult(null)} data-testid="admin-team-reset-done">
            Gotovo
          </Button>
        }
      >
        {resetResult ? (
          <OneTimeSecret
            secret={resetResult.temporaryPassword}
            testId="admin-team-reset-password"
            instruction={
              <>
                Predajte lozinku lično ili je kažite telefonom. {resetResult.member.displayName} pri sledećoj prijavi
                postavlja svoju lozinku.
              </>
            }
            extra={
              <p className="text-sm text-cream-100">
                Korisničko ime: <span className="select-all font-mono font-semibold">{resetResult.member.username}</span>
              </p>
            }
          />
        ) : null}
      </Modal>
    </>
  )
}

function RoleOption({
  name,
  value,
  checked,
  onSelect,
  disabled = false,
}: {
  name: string
  value: StaffRole
  checked: boolean
  onSelect: (value: StaffRole) => void
  disabled?: boolean
}) {
  return (
    <label
      className={`relative flex min-h-[44px] cursor-pointer gap-3 rounded-2xl p-3.5 ring-1 transition ${
        checked
          ? 'bg-leaf-400/10 ring-leaf-400/60'
          : 'bg-cream-100/[0.03] ring-cream-100/10 hover:bg-cream-100/[0.06]'
      } ${disabled ? 'cursor-not-allowed opacity-60' : ''} focus-within:ring-2 focus-within:ring-leaf-300`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onSelect(value)}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2 ${
          checked ? 'ring-leaf-400' : 'ring-cream-100/25'
        }`}
      >
        {checked ? <span className="h-2.5 w-2.5 rounded-full bg-leaf-400" /> : null}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-cream-50">
          {value === 'admin' ? (
            <ShieldCheck className="h-4 w-4 text-honey-300" aria-hidden="true" />
          ) : (
            <User className="h-4 w-4 text-leaf-300" aria-hidden="true" />
          )}
          {ROLE_LABELS[value]}
        </span>
        <span className={`mt-0.5 block text-xs leading-relaxed ${ADMIN.muted}`}>{ROLE_HINTS[value]}</span>
      </span>
    </label>
  )
}
