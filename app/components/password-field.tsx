import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import type { ComponentProps } from "react";
import type { Lang } from "~/lib/paths";

const texts = {
  es: { show: "Mostrar contraseña" },
  pt: { show: "Mostrar senha" },
  en: { show: "Show password" },
} satisfies Record<Lang, Record<string, string>>;

const fieldClass =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-[15px] dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40";

export function PasswordField({
  lang,
  value,
  onValueChange,
  visible,
  onVisibleChange,
  toggle = false,
  autoComplete,
  ...props
}: {
  lang: Lang;
  value: string;
  onValueChange: (value: string) => void;
  visible: boolean;
  onVisibleChange?: (visible: boolean) => void;
  toggle?: boolean;
  autoComplete: "new-password" | "current-password";
} & Omit<ComponentProps<typeof PasswordInputControl>, "className">) {
  return (
    <PasswordInput
      value={value}
      onValueChange={onValueChange}
      visible={visible}
      onVisibleChange={onVisibleChange}
      autoComplete={autoComplete}
      className="relative w-full max-w-80"
    >
      <PasswordInputControl spellCheck={false} className={toggle ? `${fieldClass} pr-11` : fieldClass} {...props} />
      {toggle && (
        <PasswordInputToggle
          aria-label={texts[lang].show}
          className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 [&_svg]:size-4"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </PasswordInputToggle>
      )}
    </PasswordInput>
  );
}
