/**
 * Placeholder shapes shown while data loads. They mirror the cards and rows
 * they stand in for, so the page does not jump when the data arrives.
 */

/**
 * One grey block. Size and shape come from `className`; `onGrey` darkens it
 * for use inside the grey (`bg-slate-50`) panels of the detail modals.
 */
export function Skeleton({
  className = "",
  onGrey = false,
}: {
  className?: string;
  onGrey?: boolean;
}) {
  // A shape given in `className` replaces the default corners, rather than
  // competing with them in the stylesheet.
  const corners = /(^|\s)rounded-/.test(className) ? "" : "rounded-lg";
  return (
    <span
      aria-hidden
      className={`block animate-pulse ${corners} ${onGrey ? "bg-slate-200/70" : "bg-slate-100"} ${className}`}
    />
  );
}

/** Wraps a skeleton region so screen readers hear "Loading" once. */
export function LoadingRegion({
  label = "Loading",
  className = "",
  children,
}: {
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** The title block every page opens with: eyebrow, heading, subtitle. */
export function PageHeaderSkeleton() {
  return (
    <div className="pt-8 md:pt-0">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-3 h-8 w-64" />
      <Skeleton className="mt-3 h-4 w-80 max-w-full" />
    </div>
  );
}

/** Rows of a list table (patients, follow-ups): avatar or name, then columns. */
export function TableRowsSkeleton({
  rows = 6,
  columns,
  avatar = false,
}: {
  rows?: number;
  /** The same grid template the real rows use at `lg`. */
  columns: string;
  avatar?: boolean;
}) {
  return (
    <LoadingRegion className="divide-y divide-slate-100">
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className={`grid gap-3 px-5 py-4 lg:items-center lg:gap-4 lg:px-6 ${columns}`}
        >
          <div className="flex items-center gap-3">
            {avatar && <Skeleton className="h-9 w-9 shrink-0 rounded-full" />}
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              {avatar && <Skeleton className="h-3 w-1/3" />}
            </div>
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="hidden h-5 w-5 lg:block" />
        </div>
      ))}
    </LoadingRegion>
  );
}

/**
 * The body of a detail modal: identity row, then grey panels of label/value
 * rows, as the appointment, patient and follow-up modals lay them out.
 */
export function DetailModalSkeleton({
  avatar = true,
  panels = [4, 4],
}: {
  avatar?: boolean;
  /** Rows in each grey panel. */
  panels?: number[];
}) {
  return (
    <LoadingRegion>
      <div className="flex items-center gap-4">
        {avatar && <Skeleton className="h-11 w-11 shrink-0 rounded-full" />}
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-24" />
        </div>
      </div>
      {panels.map((rows, panel) => (
        <section
          key={panel}
          className="mt-5 space-y-3 rounded-2xl border border-slate-100 bg-slate-50 p-4"
        >
          <Skeleton onGrey className="mb-1 h-3 w-20" />
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="flex gap-2">
              <Skeleton onGrey className="h-3.5 w-24 shrink-0" />
              <Skeleton onGrey className="h-3.5 flex-1" />
            </div>
          ))}
        </section>
      ))}
    </LoadingRegion>
  );
}

/** A white card, as the dashboard and calendar draw them. */
export function CardSkeleton({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

/** A card holding a list of people: avatar, two lines, a value on the right. */
export function PersonListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-center gap-3 p-2">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <div className="space-y-2">
            <Skeleton className="ml-auto h-3 w-14" />
            <Skeleton className="ml-auto h-3 w-10" />
          </div>
        </div>
      ))}
    </div>
  );
}
