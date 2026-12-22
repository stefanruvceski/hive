import { showSnackbar } from '@/components/ui/snackbar';
import { unlock } from '@/hooks/use-app-lock';
import { hiveModules } from '@/modules/registry';

import { SettingsGroup } from './settings-group';
import { SettingsRow } from './settings-row';

type Props = { lockedApps: readonly string[]; onChange: (lockedApps: readonly string[]) => void };

const lockable = hiveModules.filter((module) => module.lockable);

/** Which apps ask for the phone's biometrics or passcode. Turning one on or off asks as well. */
export function AppLockGroup({ lockedApps, onChange }: Props) {
  const change = async (id: string, title: string, on: boolean) => {
    const result = await unlock(on ? `Lock ${title}` : `Stop locking ${title}`);
    if (result === 'failed') return;
    if (on && result === 'none') {
      showSnackbar({
        tone: 'error',
        message: "Your phone has no screen lock. Set one in the phone's settings first.",
      });
      return;
    }
    onChange(on ? [...lockedApps, id] : lockedApps.filter((other) => other !== id));
  };

  return (
    <SettingsGroup
      title="App Lock"
      footnote="A locked app opens with Face ID, a fingerprint or your phone's passcode, and again after 30 seconds away. Its numbers stay off Home. The data on the phone is not encrypted."
      testID="settings-app-lock">
      {lockable.map(({ id, title, icon }) => (
        <SettingsRow
          key={id}
          label={`Lock ${title}`}
          icon={icon}
          toggle={{
            value: lockedApps.includes(id),
            onChange: (on) => void change(id, title, on),
          }}
          testID={`settings-lock-${id}`}
        />
      ))}
    </SettingsGroup>
  );
}
