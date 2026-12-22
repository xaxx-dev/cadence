import { useId, useState, type FormEvent } from 'react'

interface Props {
  /** What the form is for, e.g. "Rename campaign". */
  title: string
  label: string
  initialName?: string
  placeholder?: string
  submitLabel: string
  onSave: (name: string) => void
  onClose: () => void
}

/** A one-field form for naming something. Escape closes it. */
export function NameForm(props: Props) {
  const { title, label, initialName = '', placeholder, submitLabel, onSave, onClose } = props
  const [name, setName] = useState(initialName)
  const id = useId()
  const trimmed = name.trim()

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (trimmed === '') return
    onSave(trimmed)
    onClose()
  }

  return (
    <form
      className="form name-form"
      aria-label={title}
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
      }}
    >
      <label htmlFor={id}>{label}</label>
      <div className="form__row">
        <input
          id={id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          autoFocus
        />
        <button type="submit" className="primary" disabled={trimmed === ''}>
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
