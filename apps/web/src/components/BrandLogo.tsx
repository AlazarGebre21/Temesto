export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <span
        className="h-3 w-3 shrink-0 rounded-full bg-[var(--t-accent)] shadow-[0_0_12px_var(--t-halo)]"
        aria-hidden="true"
      />
      {!compact && (
        <span className="text-[18px] font-semibold tracking-[0.07em] text-[var(--t-fg)]">
          Temesጦ
        </span>
      )}
    </div>
  );
}
