import type { SelectOption } from '@master-sheet/contracts';

export const sheetInputClass =
  'w-full bg-bg-panel border border-border rounded-card py-[10px] px-3 text-text-main font-body text-[13px] outline-none transition-all duration-200 placeholder:text-text-muted focus:border-gold focus:shadow-[0_0_0_3px_rgba(212,175,55,0.12)]';

export function SelectOptions({
  options,
}: {
  options: readonly SelectOption[];
}) {
  return (
    <>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </>
  );
}
