"use client";
import { X } from "lucide-react";
import Link from "next/link";
import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type ComponentProps, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const VARIANT = {
  primary: "bg-navy text-white hover:bg-[#1a4d78]",
  soft: "bg-powder text-navy hover:bg-[#c9e6f5]",
  outline: "border border-silver bg-white text-navy hover:bg-mist",
  ghost: "text-blue hover:bg-powder/60",
  danger: "bg-danger text-white hover:bg-[#8c2830]",
};
type Variant = keyof typeof VARIANT;
const btn = (v: Variant, small?: boolean) =>
  cx("inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:opacity-50 whitespace-nowrap",
    small ? "min-h-9 px-3.5 text-sm" : "min-h-11 px-5", VARIANT[v]);

export function Button({ variant = "primary", small, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean }) {
  return <button type="button" {...p} className={cx(btn(variant, small), className)} />;
}
export function LinkButton({ variant = "primary", small, className, ...p }: ComponentProps<typeof Link> & { variant?: Variant; small?: boolean }) {
  return <Link {...p} className={cx(btn(variant, small), className)} />;
}
export function IconButton({ label, active, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={active} {...p}
      className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-35 [&_svg]:size-5",
        active ? "bg-navy text-white" : "text-navy hover:bg-powder/70", className)} />
  );
}

export function Card({ className, ...p }: ComponentProps<"section">) {
  return <section {...p} className={cx("rounded-3xl border border-line bg-white p-5 shadow-card sm:p-6", className)} />;
}
export function PageHeader({ title, children, intro, back }: { title: string; intro?: ReactNode; children?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-6">
      {back}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.75rem] sm:text-3xl">{title}</h1>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
      {intro && <p className="mt-2 max-w-prose text-quiet">{intro}</p>}
    </header>
  );
}
export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-silver bg-white/60 px-6 py-10 text-center">
      {icon && <div className="mb-3 text-blue [&_svg]:size-8">{icon}</div>}
      <h2 className="text-lg">{title}</h2>
      {children && <p className="mt-1.5 max-w-sm text-quiet">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const field = "w-full rounded-xl border border-silver bg-white px-3.5 py-2.5 min-h-11 focus:border-blue";
export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-navy">{label}</label>
      {children(id, hint || error ? `${id}-h` : undefined)}
      {(error || hint) && <p id={`${id}-h`} className={cx("mt-1.5 text-sm", error ? "text-danger" : "text-quiet")}>{error || hint}</p>}
    </div>
  );
}
type FieldProps = { label: string; hint?: ReactNode; error?: string };
export function Input({ label, hint, error, className, ...p }: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  return <Field {...{ label, hint, error }}>{(id, d) => <input id={id} aria-describedby={d} aria-invalid={error ? true : undefined} {...p} className={cx(field, className)} />}</Field>;
}
export function Select({ label, hint, error, className, ...p }: SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  return <Field {...{ label, hint, error }}>{(id, d) => <select id={id} aria-describedby={d} {...p} className={cx(field, className)} />}</Field>;
}
/** A lined writing box for shorter notes. */
export function LinedText({ label, hint, error, lines = 3, className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps & { lines?: number }) {
  return (
    <Field {...{ label, hint, error }}>
      {(id, d) => <textarea id={id} aria-describedby={d} rows={lines} {...p} style={{ minHeight: lines * 32 }} className={cx("paper px-1", className)} />}
    </Field>
  );
}
export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div><label htmlFor={id} className="font-medium text-navy">{label}</label>{hint && <p id={`${id}-h`} className="text-sm text-quiet">{hint}</p>}</div>
      <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={hint ? `${id}-h` : undefined} disabled={disabled} onClick={() => onChange(!checked)}
        className={cx("relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50", checked ? "bg-blue" : "bg-[#8ba0af]")}>
        <span className={cx("absolute top-1 left-1 size-5 rounded-full bg-white transition-transform", checked && "translate-x-5")} />
      </button>
    </div>
  );
}
export function Segmented<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cx("flex max-w-full gap-1 overflow-x-auto rounded-full bg-powder/70 p-1", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cx("inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold transition-colors", value === o.value ? "bg-white text-navy shadow-sm" : "text-[#3d5a70] hover:text-navy")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
export function Chip({ active, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return <button type="button" aria-pressed={active} {...p} className={cx("min-h-9 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium transition-colors", active ? "border-navy bg-navy text-white" : "border-silver bg-white text-navy hover:bg-powder/60")} />;
}
export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-2 overflow-hidden rounded-full bg-powder">
      <div className="h-full rounded-full bg-blue transition-[width]" style={{ width: `${max ? (100 * value) / max : 0}%` }} />
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // The contents wait until this dialog is open, so one that opens inside it always lands on top.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    setShown(open);
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); onClose(); }} onClose={(e) => { if (open && e.target === ref.current) onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cx("m-auto max-h-[88dvh] w-[calc(100%-1.5rem)] overflow-hidden rounded-3xl bg-white p-0 shadow-pop max-sm:mb-3", wide ? "max-w-3xl" : "max-w-lg")}>
      {open && shown && (
        <div className="flex max-h-[88dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line py-2.5 pl-6 pr-3">
            <h2 id={id} className="text-lg">{title}</h2>
            <IconButton label="Close" onClick={onClose}><X /></IconButton>
          </div>
          <div className="overflow-y-auto p-6 pt-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

// ------------------------------------------------------------ messages and confirmation

interface Ask { title: string; body: ReactNode; confirm: string; danger?: boolean }
const UiContext = createContext<{ toast: (m: string) => void; ask: (a: Ask) => Promise<boolean> } | null>(null);
export function useUi() {
  const c = useContext(UiContext);
  if (!c) throw new Error("UiProvider is missing");
  return c;
}
export function UiProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState("");
  const [asking, setAsking] = useState<(Ask & { done: (v: boolean) => void }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((m: string) => { setMsg(m); clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(""), 4500); }, []);
  const ask = useCallback((a: Ask) => new Promise<boolean>((done) => setAsking({ ...a, done })), []);
  const [value] = useState({ toast, ask });
  const answer = (v: boolean) => { asking?.done(v); setAsking(null); };
  return (
    <UiContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-8">
        {msg && <p className="rise rounded-full bg-navy px-5 py-2.5 text-center text-sm font-medium text-white shadow-pop">{msg}</p>}
      </div>
      <Modal open={Boolean(asking)} onClose={() => answer(false)} title={asking?.title ?? ""}>
        <div className="text-ink">{asking?.body}</div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => answer(false)}>Cancel</Button>
          <Button variant={asking?.danger ? "danger" : "primary"} onClick={() => answer(true)}>{asking?.confirm}</Button>
        </div>
      </Modal>
    </UiContext.Provider>
  );
}
