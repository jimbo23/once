import { useLayoutEffect, useRef, type ReactNode } from "react";
import { FiX } from "react-icons/fi";

export function Sheet({ title, onClose, children, className = "" }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-label={title} onCancel={onClose}
      className={`m-auto max-h-[94dvh] max-w-[calc(100%-1.5rem)] overscroll-contain rounded-2xl bg-[var(--paper)] text-[var(--ink)] shadow-2xl backdrop:bg-black/65 ${className}`}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div>
        <header className="flex items-center justify-between gap-3 border-b border-[var(--line)] py-2 pr-2 pl-5 sm:pl-7">
          <h2 className="font-display text-[2rem] leading-none tracking-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-black/5">
            <FiX size={24} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
