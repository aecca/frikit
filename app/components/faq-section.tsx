import { PlusIcon } from "~/components/icons";
import { useLang } from "~/i18n/context";
import { faqHeading, type FaqItem } from "~/lib/faq";

export function FaqSection({ items, className }: { items: FaqItem[]; className?: string }) {
  const lang = useLang();
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="faq-heading" className={className}>
      <div className="reveal max-w-5xl">
        <h2 id="faq-heading" className="text-[1.375rem] leading-tight font-normal tracking-[-0.02em]">
          {faqHeading(lang)}
        </h2>
        <div className="mt-4 border-t border-foreground/10">
          {items.map((item) => (
            <details key={item.question} className="group border-b border-foreground/10">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-[15px] transition-colors select-none hover:text-foreground/75 [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <PlusIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-open:rotate-45 motion-reduce:transition-none"
                />
              </summary>
              <p className="max-w-3xl pr-10 pb-5 text-[14.5px] leading-relaxed text-pretty text-muted-foreground">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
