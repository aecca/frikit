import { useEffect, useEffectEvent, useState } from "react";
import { CheckIcon, IdCardIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { adds, getProfile, isBlankProfile, keepInProfile, type Profile, useProfile } from "~/lib/profile";
import { useRemembering } from "~/lib/stored";

export function useProfileStart(blank: () => boolean, apply: (profile: Profile) => void) {
  const start = useEffectEvent(() => {
    if (!blank()) return;
    const profile = getProfile();
    if (!isBlankProfile(profile)) apply(profile);
  });
  useEffect(() => start(), []);
}

export function ProfileSync({ found, usable, onUse }: { found: Partial<Profile>; usable: boolean; onUse: (profile: Profile) => void }) {
  const t = useMessages().components.profile;
  const profile = useProfile();
  const remember = useRemembering();
  const [saved, setSaved] = useState(false);
  const savable = remember && adds(profile, found);
  const canUse = usable && !isBlankProfile(profile);

  if (saved && !savable) {
    return (
      <span role="status" className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <CheckIcon aria-hidden className="size-3.5 text-success" />
        {t.saved}
      </span>
    );
  }

  if (!canUse && !savable) return null;

  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1">
      {canUse && (
        <Button variant="ghost" size="xs" onClick={() => onUse(profile)}>
          <IdCardIcon aria-hidden />
          {t.use}
        </Button>
      )}
      {savable && (
        <Button
          variant="ghost"
          size="xs"
          onClick={() => {
            keepInProfile(found);
            setSaved(true);
          }}
        >
          {t.save}
        </Button>
      )}
    </span>
  );
}
