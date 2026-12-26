import { useEffect, useRef, type ReactNode } from 'react'

/** Diálogo nativo: foco preso, Esc e devolução do foco vêm do navegador. */
export function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="m-auto max-h-[92vh] max-w-[92vw] overflow-visible bg-transparent text-foreground backdrop:bg-black/85"
    >
      {children}
    </dialog>
  )
}
