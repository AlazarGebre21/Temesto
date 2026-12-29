import {
  ethiopicToGregorianKey,
  ETHIOPIC_MONTHS_AM,
  getEthiopicMonthDays,
  gregorianKeyToEthiopic,
} from "@temesto/shared";

/**
 * Pure Amharic Ethiopian date picker that reads and emits canonical ISO Gregorian YYYY-MM-DD keys.
 */
export function EthiopicDateInput({
  value,
  onChange,
  readOnly = false,
}: {
  value: string;
  onChange: (nextIsoKey: string) => void;
  readOnly?: boolean;
}) {
  const safeValue = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : new Date().toISOString().slice(0, 10);
  const eth = gregorianKeyToEthiopic(safeValue);
  const maxDay = getEthiopicMonthDays(eth.year, eth.month);

  const emit = (nextYear: number, nextMonth: number, nextDay: number) => {
    const safeYear = Math.max(1900, Math.min(2200, Math.round(nextYear) || eth.year));
    const safeMonth = Math.max(1, Math.min(13, nextMonth));
    const clampedMaxDay = getEthiopicMonthDays(safeYear, safeMonth);
    const safeDay = Math.max(1, Math.min(clampedMaxDay, nextDay));
    onChange(ethiopicToGregorianKey({ year: safeYear, month: safeMonth, day: safeDay }));
  };

  if (readOnly) {
    return (
      <div className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 text-sm text-[#f1f5f2] opacity-85">
        {ETHIOPIC_MONTHS_AM[eth.month - 1]} {eth.day}, {eth.year}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[1.25fr_0.7fr_0.85fr] gap-1.5">
      <select
        aria-label="Ethiopian month"
        value={eth.month}
        onChange={(e) => emit(eth.year, Number.parseInt(e.target.value, 10), eth.day)}
        className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-2 py-2.5 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
      >
        {ETHIOPIC_MONTHS_AM.map((name, idx) => (
          <option key={name} value={idx + 1}>
            {name}
          </option>
        ))}
      </select>

      <select
        aria-label="Ethiopian day"
        value={eth.day}
        onChange={(e) => emit(eth.year, eth.month, Number.parseInt(e.target.value, 10))}
        className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-1.5 py-2.5 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
      >
        {Array.from({ length: maxDay }, (_, i) => i + 1).map((day) => (
          <option key={day} value={day}>
            {day}
          </option>
        ))}
      </select>

      <input
        type="number"
        aria-label="Ethiopian year"
        min={1900}
        max={2200}
        value={eth.year}
        onChange={(e) => emit(Number.parseInt(e.target.value, 10), eth.month, eth.day)}
        className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-2 py-2.5 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
      />
    </div>
  );
}
