export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#a7e8b2] text-[#0b160d] shadow-sm"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M5 8V6a1 1 0 0 1 1-1h2" strokeLinecap="round" />
          <path d="M16 5h2a1 1 0 0 1 1 1v2" strokeLinecap="round" />
          <path d="M19 16v2a1 1 0 0 1-1 1h-2" strokeLinecap="round" />
          <path d="M8 19H6a1 1 0 0 1-1-1v-2" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      </div>
      {!compact && (
        <span className="text-[17px] font-semibold tracking-tight text-[#f1f5f2]">
          Temesጦ
        </span>
      )}
    </div>
  );
}
