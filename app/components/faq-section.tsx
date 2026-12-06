import { ChevronDownIcon } from "lucide-react";
import { useLang } from "~/i18n/context";
import { faqHeading, type FaqItem } from "~/lib/faq";

export function FaqSection({ items, className }: { items: FaqItem[]; className?: string }) {
  const lang = useLang();
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="faq-heading" className={className}>
      <div className="mx-auto grid max-w-5xl gap-3">
        <h2 id="faq-heading" className="text-sm font-semibold">
          {faqHeading(lang)}
        </h2>
        <div className="divide-y rounded-xl border bg-card">
          {items.map((item) => (
            <details key={item.question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3.5 text-sm font-medium text-foreground select-none hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <ChevronDownIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
                />
              </summary>
              <p className="px-4 pb-4 text-sm leading-relaxed text-pretty text-muted-foreground">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
