import { useTx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { OrderPack } from "./order-pack"
import { RING } from "./order-row"

/* The look shared by the pages of Orders: a very large light title, square grey buttons, one black button, thin lines. */

export const CHIP = `inline-flex min-h-11 items-center justify-center gap-2 bg-muted px-3 text-sm font-semibold hover:opacity-80 disabled:opacity-50 ${RING}`
export const SQUARE = `grid h-14 w-14 shrink-0 place-items-center bg-muted hover:opacity-80 disabled:opacity-50 ${RING}`
export const ACTION = `flex min-h-14 min-w-0 flex-1 items-center justify-center gap-2 px-3 py-2 text-center text-lg font-semibold leading-tight tracking-tight hover:opacity-90 disabled:opacity-50 ${RING}`
export const BLACK = "bg-foreground text-background"
export const LIME = "bg-brand text-brand-foreground"
export const BIG = "font-heading font-normal tracking-[-0.055em]"
export const FLAT_LINK = `inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4 disabled:opacity-50 ${RING}`
export const FIELD = "h-11 border-0 bg-muted text-foreground placeholder:text-muted-foreground"

/** What to know about a line, in a few words. Red is only for what must leave the shelf. */
export function Tag({ tone = "lime", className, ...rest }: { tone?: "lime" | "red" | "black" } & React.ComponentProps<"span">) {
  return <span {...rest} className={cn("px-1.5 py-0.5 text-[13px] font-semibold leading-snug", tone === "red" ? "bg-[var(--tag-critical-bg)] text-[var(--tag-critical-fg)]" : tone === "black" ? BLACK : LIME, className)} />
}

/** The square to tick. */
export function Tick(props: React.ComponentProps<"input">) {
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center bg-muted">
      <input {...props} type="checkbox" className={`peer absolute inset-0 h-full w-full cursor-pointer appearance-none disabled:cursor-default ${RING}`} />
      <span aria-hidden="true" className="pointer-events-none h-[18px] w-[18px] border-2 border-foreground peer-checked:bg-foreground peer-disabled:opacity-50" />
    </span>
  )
}

/** Two grey words and a very large number. */
export function Total({ words, n, id, className }: { words: [string, string]; n: number; id?: string; className?: string }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <span className="text-[17px] leading-tight tracking-tight text-muted-foreground">{words[0]}<br />{words[1]}</span>
      <span data-testid={id} className={cn(BIG, "text-7xl", className, "leading-[0.82]")}>{n}</span>
    </div>
  )
}

/** One figure a line. */
export function Facts({ rows }: { rows: { name: string; value: React.ReactNode; id?: string }[] }) {
  return (
    <dl>
      {rows.map((r) => (
        <div key={r.name} data-testid={r.id} className="flex items-baseline justify-between gap-4 border-b border-border py-3 text-[15px]">
          <dt className="min-w-0 break-words text-muted-foreground">{r.name}</dt>
          <dd className="shrink-0 font-semibold">{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The list on the left, the figures and the one black button on the right. On a phone the right part comes last,
 *  and `quick` stands under the title for what cannot wait until then. */
export function CartPage({ title, titleId, sub, quick, side, children }: { title: string; titleId?: string; sub: React.ReactNode; quick?: React.ReactNode; side: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="@container">
      <div className="grid gap-x-10 gap-y-7 @4xl:grid-cols-[minmax(0,1fr)_18.75rem] @4xl:grid-rows-[auto_1fr]">
        <header className="min-w-0">
          <h2 data-testid={titleId} className={cn(BIG, "-ml-0.5 break-words text-[52px] leading-none sm:text-[64px]")}>{title}</h2>
          <div className="mt-2 text-lg leading-snug tracking-tight text-muted-foreground">{sub}</div>
          {quick && <div className="mt-5 flex flex-wrap gap-1.5 @4xl:hidden">{quick}</div>}
        </header>
        <div className="min-w-0">{children}</div>
        <aside className="@4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1 @4xl:border-l @4xl:border-border @4xl:pl-8">
          <div className="flex flex-col gap-7 @4xl:sticky @4xl:top-6 @4xl:min-h-[34rem]">{side}</div>
        </aside>
      </div>
    </div>
  )
}

/** One product: its pack, what is wrong, the figures, and what to do. Its list is a `PackRows`. */
export function PackRow({ product, children, figures, action, ...rest }: { product: string; figures?: React.ReactNode; action?: React.ReactNode } & React.ComponentProps<"li">) {
  return (
    <li {...rest} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-border py-3.5 @2xl:grid-cols-[5.25rem_minmax(0,1fr)_8.5rem_14.25rem] @2xl:items-center">
      <span className="h-[4.5rem] w-[4.5rem] @2xl:h-[5.25rem] @2xl:w-[5.25rem]"><OrderPack name={product} /></span>
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        <strong className="max-w-full break-words text-[17px] font-medium leading-tight tracking-tight">{product}</strong>
        {children}
      </div>
      {figures && <div className="col-start-2 min-w-0 @2xl:col-start-auto">{figures}</div>}
      {action && <div className="col-start-2 flex min-w-0 items-center justify-between gap-1.5 @2xl:col-start-4 @2xl:justify-end">{action}</div>}
    </li>
  )
}
export const PackRows = ({ className, ...rest }: React.ComponentProps<"ul">) => <ul {...rest} className={cn("@container", className)} />

/** A small grey line over a larger one. */
export const Figure = ({ name, children }: { name: React.ReactNode; children: React.ReactNode }) => (
  <p className="flex flex-col gap-1"><span className="text-sm text-muted-foreground">{name}</span><span className="break-words text-[22px] font-semibold leading-none tracking-tight">{children}</span></p>
)

export function Alert({ id, children }: { id: string; children: React.ReactNode }) {
  return <p role="alert" data-testid={id} className="bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{children}</p>
}

/** A long list shows this many lines, then more on demand. */
export const LINES = 50
export function More({ left, onMore, id }: { left: number; onMore: () => void; id: string }) {
  const tx = useTx()
  return left > 0 ? <button type="button" data-testid={id} onClick={onMore} className={cn(CHIP, "mt-4")}>{tx(`Voir la suite (${left})`, `Show more (${left})`)}</button> : null
}
