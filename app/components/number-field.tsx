import { cn } from "cn";
import type { ComponentProps } from "react";
import { Input } from "~/components/ui/input";

type NumberFieldProps = Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  label?: string;
  value: string;
  onChange: (value: string) => void;
};

export function NumberField({ label, value, onChange, className, ...props }: NumberFieldProps) {
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      autoComplete="off"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onFocus={(event) => event.target.select()}
      className={cn("h-10 w-28 text-right tabular-nums md:text-base", className)}
      {...props}
    />
  );
}
