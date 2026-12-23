import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TextButton } from '@/components/ui/text-button';

import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { SwitchRow } from '../../components/switch-row';
import { useSetPrefs } from '../../data/health-queries';
import { hasNoticePermission, requestNoticePermission } from '../../data/notice-notifications';
import {
  type NewsKind,
  newsKinds,
  newsOn,
  type NoticeKind,
  noticeKinds,
  noticeOn,
} from '../../domain/prefs';

const keysOf = <K extends string>(value: Record<K, unknown>) => Object.keys(value) as K[];

/** What Health may remind about, and what it shows as news on the Week tab. */
export function RemindersScreen() {
  const set = useSetPrefs();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    hasNoticePermission()
      .then((granted) => {
        if (mounted) setAllowed(granted);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const ask = () => {
    requestNoticePermission()
      .then((granted) => {
        setAllowed(granted);
        // Refused before: only the phone's settings can change it.
        if (!granted) void Linking.openSettings();
      })
      .catch(() => undefined);
  };

  return (
    <HealthPage id="health-reminders" title="Reminders">
      {({ prefs }) => (
        <>
          {allowed === false ? (
            <Card
              title="Notifications are off"
              about="Hive may not notify you, so none of these arrive."
              testID="health-reminders-off">
              <TextButton
                label="Allow notifications"
                align="start"
                onPress={ask}
                testID="health-reminders-allow"
              />
            </Card>
          ) : null}
          <Card title="On this phone" testID="health-notices">
            {keysOf<NoticeKind>(noticeKinds).map((kind) => (
              <SwitchRow
                key={kind}
                title={noticeKinds[kind].title}
                about={noticeKinds[kind].about}
                value={noticeOn(prefs, kind)}
                onChange={(on) => {
                  if (on && allowed === false) ask();
                  set.mutate({ notices: { ...prefs.notices, [kind]: on } });
                }}
                testID={`health-notice-${kind}`}
              />
            ))}
            <ThemedText type="footnote">
              Reminders are planned when Hive is open. After a week without opening it they stop.
            </ThemedText>
          </Card>
          <Card title="News on the Week tab" testID="health-news-kinds">
            {keysOf<NewsKind>(newsKinds).map((kind) => (
              <SwitchRow
                key={kind}
                title={newsKinds[kind]}
                value={newsOn(prefs, kind)}
                onChange={(on) => set.mutate({ news: { ...prefs.news, [kind]: on } })}
                testID={`health-news-${kind}`}
              />
            ))}
          </Card>
        </>
      )}
    </HealthPage>
  );
}
