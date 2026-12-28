import { Tooltip } from '@heroui/react';
import type { ReactElement } from 'react';

/**
 * Tooltip ringkas untuk tombol ikon; anak harus komponen pressable HeroUI (mis. `Button`).
 * `disabled`: tooltip mati tanpa membongkar pembungkusnya, jadi anaknya tidak dipasang ulang (transisinya tetap jalan).
 */
export function Tip({ label, children, side = 'bottom', disabled }: { label: string; children: ReactElement; side?: 'top' | 'bottom' | 'left' | 'right'; disabled?: boolean }) {
  return (
    <Tooltip delay={200} isDisabled={disabled}>
      {children}
      <Tooltip.Content placement={side} offset={8} className="px-2 py-1 text-[11px] font-medium">{label}</Tooltip.Content>
    </Tooltip>
  );
}
