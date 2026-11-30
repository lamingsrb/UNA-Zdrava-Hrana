'use client'

// Kategorije kataloga: redosled (gore/dole), ikonica i boja, uključivanje/isključivanje, izmena,
// nova kategorija i brisanje prazne. Server vraća ceo novi spisak posle svake izmene.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp, Info, Pencil, Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  Chip,
  EmptyState,
  Field,
  IconButton,
  Modal,
  TextArea,
  TextInput,
  Toggle,
  useConfirm,
  useToast,
} from '@/components/admin/ui'
import { CategoryIcon } from '@/components/shop/ui/CategoryIcon'
import { apiDelete, apiPatch, apiPost, errorMessage, fieldErrors } from '@/lib/shop/api-client'
import { formatNumber, plural } from '@/lib/shop/format'
import type { CategoryTone } from '@/lib/shop/types'
import {
  ADMIN_TONES,
  CATEGORIES_API,
  CATEGORY_ICON_KEYS,
  CATEGORY_ICON_LABELS,
  CATEGORY_LIMITS,
  CATEGORY_TONE_KEYS,
  PRODUCTS_PATH,
  TONE_LABELS,
  adminTone,
  categoryApiPath,
  isCategoryIconKey,
  type AdminCategory,
  type AdminCategoryListResult,
  type CategoryIconKey,
  type CategoryMutationResult,
  type CategoryPayload,
} from './shared'

interface EditorState {
  id: number | null
  name: string
  description: string
  icon: CategoryIconKey
  tone: CategoryTone
  active: boolean
}

const EMPTY_EDITOR: EditorState = { id: null, name: '', description: '', icon: 'leaf', tone: 'leaf', active: true }

function editorFor(category: AdminCategory): EditorState {
  return {
    id: category.id,
    name: category.name,
    description: category.description || '',
    icon: isCategoryIconKey(category.icon) ? category.icon : 'leaf',
    tone: category.tone,
    active: category.active,
  }
}

export function CategoriesScreen({ initial }: { initial: AdminCategoryListResult }) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const confirm = useConfirm()
  const [categories, setCategories] = useState<AdminCategory[]>(initial.categories)
  const [uncategorized] = useState(initial.uncategorized)
  const [busy, setBusy] = useState<number | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [editorErrors, setEditorErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  async function mutate(id: number, run: () => Promise<CategoryMutationResult>, success?: string) {
    if (busy !== null) return
    setBusy(id)
    try {
      const result = await run()
      setCategories(result.categories)
      if (success) toast.success(success)
    } catch (err) {
      toast.error('Nije sačuvano', errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  function move(category: AdminCategory, direction: 'up' | 'down') {
    void mutate(category.id, () => apiPatch<CategoryMutationResult>(categoryApiPath(category.id), { move: direction }))
  }

  function toggleActive(category: AdminCategory, active: boolean) {
    void mutate(
      category.id,
      () => apiPatch<CategoryMutationResult>(categoryApiPath(category.id), { active }),
      active ? `„${category.name}” je vidljiva u prodavnici` : `„${category.name}” je sakrivena iz prodavnice`,
    )
  }

  async function remove(category: AdminCategory) {
    const yes = await confirm({
      title: `Obrisati kategoriju „${category.name}”?`,
      description: 'Kategorija je prazna. Brisanje ne može da se poništi.',
      confirmLabel: 'Obriši',
      cancelLabel: 'Odustani',
      tone: 'danger',
    })
    if (!yes) return
    void mutate(category.id, () => apiDelete<CategoryMutationResult>(categoryApiPath(category.id)), 'Kategorija je obrisana')
  }

  async function saveEditor() {
    if (!editor || saving) return
    const name = editor.name.trim()
    const errors: Record<string, string> = {}
    if (name.length < CATEGORY_LIMITS.nameMin) errors.name = 'Naziv mora imati bar 2 znaka.'
    if (editor.description.length > CATEGORY_LIMITS.descriptionMax) errors.description = 'Opis je predugačak.'
    setEditorErrors(errors)
    if (Object.keys(errors).length > 0) return
    const payload: CategoryPayload = {
      name,
      description: editor.description.trim() || null,
      icon: editor.icon,
      tone: editor.tone,
      active: editor.active,
    }
    setSaving(true)
    try {
      const result =
        editor.id === null
          ? await apiPost<CategoryMutationResult>(CATEGORIES_API, payload)
          : await apiPatch<CategoryMutationResult>(categoryApiPath(editor.id), payload)
      setCategories(result.categories)
      toast.success(editor.id === null ? 'Kategorija je dodata' : 'Kategorija je sačuvana', name)
      setEditor(null)
    } catch (err) {
      setEditorErrors({ ...fieldErrors(err), form: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <AdminPageHeader
        eyebrow="Katalog"
        title="Kategorije"
        description="Redosled ovde je redosled u prodavnici. Prazne i sakrivene kategorije kupci ne vide."
        actions={
          <Button
            onClick={() => {
              setEditorErrors({})
              setEditor({ ...EMPTY_EDITOR })
            }}
            icon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            Nova kategorija
          </Button>
        }
      />

      {uncategorized > 0 ? (
        <p className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl bg-honey-400/10 px-4 py-3 text-sm text-honey-100 ring-1 ring-inset ring-honey-400/25">
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
          {formatNumber(uncategorized)} {plural(uncategorized, 'proizvod nema', 'proizvoda nemaju', 'proizvoda nema')} kategoriju.
          <Link href={`${PRODUCTS_PATH}?kategorija=bez`} className={ADMIN.link}>
            Prikaži ih
          </Link>
        </p>
      ) : null}

      {categories.length === 0 ? (
        <EmptyState title="Još nema kategorija" description="Dodajte prvu kategoriju dugmetom „Nova kategorija”." />
      ) : (
        <ol data-testid="admin-categories-list" className="space-y-2.5">
          <AnimatePresence initial={false}>
            {categories.map((category, i) => {
              const tone = adminTone(category.tone)
              const isBusy = busy === category.id
              return (
                <motion.li
                  key={category.id}
                  layout={reduce ? false : 'position'}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, x: -16 }}
                  transition={{ duration: reduce ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
                  data-testid="admin-category-row"
                  data-category-id={category.id}
                  className={`${ADMIN.card} flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap sm:gap-4 sm:p-4 ${
                    category.active ? '' : 'opacity-70'
                  }`}
                >
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset ${tone.tile}`}
                    aria-hidden="true"
                  >
                    <CategoryIcon icon={category.icon} className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className={`${ADMIN.title} text-lg font-semibold leading-tight`}>{category.name}</span>
                      {!category.active ? <Chip tone="gray">Sakrivena</Chip> : null}
                    </p>
                    <p className={`mt-0.5 text-sm ${ADMIN.muted}`}>
                      <Link href={`${PRODUCTS_PATH}?kategorija=${category.id}`} className="hover:text-cream-50 hover:underline">
                        {formatNumber(category.activeProductCount)} aktivnih od {formatNumber(category.productCount)}{' '}
                        {plural(category.productCount, 'proizvoda', 'proizvoda', 'proizvoda')}
                      </Link>
                      {category.description ? <span className="hidden md:inline"> · {category.description}</span> : null}
                    </p>
                  </div>
                  <div className="flex w-full items-center justify-end gap-1 sm:w-auto">
                    <IconButton
                      label={`Pomeri „${category.name}” gore`}
                      icon={<ArrowUp className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => move(category, 'up')}
                      disabled={i === 0 || busy !== null}
                    />
                    <IconButton
                      label={`Pomeri „${category.name}” dole`}
                      icon={<ArrowDown className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => move(category, 'down')}
                      disabled={i === categories.length - 1 || busy !== null}
                    />
                    <Toggle
                      checked={category.active}
                      onChange={(v) => toggleActive(category, v)}
                      ariaLabel={`Vidljiva u prodavnici: ${category.name}`}
                      disabled={busy !== null}
                      className="mx-1"
                    />
                    <IconButton
                      label={`Izmeni „${category.name}”`}
                      icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => {
                        setEditorErrors({})
                        setEditor(editorFor(category))
                      }}
                      disabled={isBusy}
                    />
                    <IconButton
                      label={
                        category.productCount > 0
                          ? `„${category.name}” ne može da se obriše dok ima proizvoda`
                          : `Obriši „${category.name}”`
                      }
                      icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => void remove(category)}
                      disabled={category.productCount > 0 || busy !== null}
                      variant="ghost"
                    />
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ol>
      )}

      <Modal
        open={editor !== null}
        onClose={() => (saving ? undefined : setEditor(null))}
        title={editor && editor.id !== null ? 'Izmena kategorije' : 'Nova kategorija'}
        size="lg"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setEditor(null)} disabled={saving}>
              Odustani
            </Button>
            <Button onClick={() => void saveEditor()} loading={saving}>
              Sačuvaj
            </Button>
          </div>
        }
      >
        {editor ? (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <span
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset ${ADMIN_TONES[editor.tone].tile}`}
                aria-hidden="true"
              >
                <CategoryIcon icon={editor.icon} className="h-7 w-7" />
              </span>
              <p className={`${ADMIN.title} min-w-0 truncate text-xl font-semibold`}>{editor.name.trim() || 'Naziv kategorije'}</p>
            </div>
            <Field label="Naziv" htmlFor="cat-name" required error={editorErrors.name}>
              <TextInput
                id="cat-name"
                value={editor.name}
                maxLength={CATEGORY_LIMITS.nameMax}
                onChange={(e) => setEditor({ ...editor, name: e.target.value })}
                invalid={!!editorErrors.name}
                data-autofocus=""
              />
            </Field>
            <Field
              label="Opis"
              htmlFor="cat-description"
              error={editorErrors.description}
              aside={`${editor.description.length}/${CATEGORY_LIMITS.descriptionMax}`}
            >
              <TextArea
                id="cat-description"
                rows={2}
                value={editor.description}
                maxLength={CATEGORY_LIMITS.descriptionMax}
                onChange={(e) => setEditor({ ...editor, description: e.target.value })}
              />
            </Field>
            <fieldset>
              <legend className={ADMIN.label}>Ikonica</legend>
              <div className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-10">
                {CATEGORY_ICON_KEYS.map((key) => {
                  const on = editor.icon === key
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      aria-label={CATEGORY_ICON_LABELS[key]}
                      title={CATEGORY_ICON_LABELS[key]}
                      onClick={() => setEditor({ ...editor, icon: key })}
                      className={`flex h-11 items-center justify-center rounded-xl ring-1 ring-inset transition ${ADMIN.focus} ${
                        on ? 'bg-leaf-400/20 text-leaf-100 ring-leaf-400/60' : 'bg-forest-950/50 text-cream-200/70 ring-cream-100/10 hover:text-cream-50'
                      }`}
                    >
                      <CategoryIcon icon={key} className="h-5 w-5" />
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend className={ADMIN.label}>Boja</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {CATEGORY_TONE_KEYS.map((key) => {
                  const on = editor.tone === key
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setEditor({ ...editor, tone: key })}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-3 text-sm font-semibold ring-1 ring-inset transition ${ADMIN.focus} ${
                        on ? 'bg-cream-100/15 text-cream-50 ring-cream-100/40' : 'bg-forest-950/50 text-cream-200/70 ring-cream-100/10 hover:text-cream-50'
                      }`}
                    >
                      <span className={`h-4 w-4 rounded-full ${ADMIN_TONES[key].swatch}`} aria-hidden="true" />
                      {TONE_LABELS[key]}
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <Toggle
              checked={editor.active}
              onChange={(v) => setEditor({ ...editor, active: v })}
              label="Vidljiva u prodavnici"
              description="Sakrivena kategorija se ne prikazuje kupcima (proizvodi ostaju u njoj)."
            />
            {editorErrors.form ? (
              <p role="alert" className={ADMIN.error}>
                {editorErrors.form}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  )
}
