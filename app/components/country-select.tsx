import { cn } from "cn";
import { CountryFlag, hasFlag } from "~/components/flag";
import { GlobeIcon } from "~/components/icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";

export type CountryOption<Value extends string> = { value: Value; label: string };

function Mark({ value }: { value: string }) {
  const code = value.toUpperCase();
  if (hasFlag(code)) return <CountryFlag country={code} />;
  return (
    <span aria-hidden className="flex w-5 shrink-0 justify-center">
      <GlobeIcon className="size-4 text-muted-foreground" />
    </span>
  );
}

export function CountrySelect<Value extends string>({
  id,
  value,
  options,
  onChange,
  describedBy,
  className,
}: {
  id: string;
  value: Value;
  options: CountryOption<Value>[];
  onChange: (value: Value) => void;
  describedBy?: string;
  className?: string;
}) {
  const current = options.find((option) => option.value === value);
  return (
    <Select items={options} value={value} onValueChange={(next) => next && onChange(next)}>
      <SelectTrigger id={id} aria-describedby={describedBy} className={cn("w-full [contain:inline-size]", className)}>
        <SelectValue className="min-w-0 gap-2.5">
          {current && (
            <>
              <Mark value={current.value} />
              <span className="truncate">{current.label}</span>
            </>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} label={option.label}>
            {() => (
              <span className="flex items-center gap-2.5">
                <Mark value={option.value} />
                {option.label}
              </span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
