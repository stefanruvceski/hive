import { useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { Layout, Spacing } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { isIsoDate } from '@/utils/iso-date';
import { firstParam } from '@/utils/route-params';

import { ShareCard } from './components/share-card';
import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { SwitchRow } from '../../components/switch-row';
import { useSetPrefs } from '../../data/health-queries';
import { sharePicture } from '../../data/share-picture';
import { useRoute } from '../../data/watch-queries';
import { analyzeDay } from '../../domain/analysis';
import type { HealthData } from '../../domain/health-data';
import { type ShareStyle } from '../../domain/prefs';
import { shareContent } from '../../domain/share-content';

const colorNames: Record<ShareStyle['color'], string> = {
  health: 'Rose',
  habits: 'Amber',
  money: 'Green',
  wallet: 'Blue',
  split: 'Indigo',
  accent: 'Teal',
};
const mapNames: Record<ShareStyle['map'], string> = {
  streets: 'Streets',
  satellite: 'Satellite',
  route: 'Route only',
  none: 'No map',
};
const optionsOf = <K extends string>(names: Record<K, string>) =>
  (Object.keys(names) as K[]).map((value) => ({ value, label: names[value] }));

/** The day as a picture: how it looks, and the way out to any app. */
export function ShareScreen() {
  const today = useToday();
  const asked = firstParam(useLocalSearchParams().date) ?? today;
  const date = isIsoDate(asked) ? asked : today;
  return (
    <HealthPage id="health-share" title="Share">
      {(data) => <Share data={data} date={date} today={today} />}
    </HealthPage>
  );
}

function Share({ data, date, today }: { data: HealthData; date: string; today: string }) {
  const set = useSetPrefs();
  const picture = useRef<ComponentRef<typeof Svg>>(null);
  const [saving, setSaving] = useState(false);
  const style = data.prefs.share;
  const content = shareContent(analyzeDay(data, date, today));
  const wantsRoute = style.map !== 'none';
  const route = useRoute(content?.activityId ?? '', wantsRoute && Boolean(content?.activityId));
  const change = (part: Partial<ShareStyle>) => set.mutate({ share: { ...style, ...part } });

  if (!content) {
    return (
      <EmptyState
        title="Nothing to share yet"
        description="After a workout this day gets a picture."
        testID="health-share-empty"
      />
    );
  }
  const share = () => {
    setSaving(true);
    sharePicture(picture.current, `hive-${date}`)
      .catch(() => showSnackbar({ message: 'The picture could not be made.', tone: 'error' }))
      .finally(() => setSaving(false));
  };
  return (
    <>
      <View style={styles.preview}>
        <ShareCard
          pictureRef={picture}
          content={content}
          style={style}
          route={wantsRoute ? (route.data ?? null) : null}
        />
      </View>
      <PrimaryButton
        label={saving ? 'Preparing…' : 'Share picture'}
        disabled={saving || (route.isFetching && !route.data)}
        onPress={share}
        testID="health-share-send"
      />
      <Card title="Look" testID="health-share-look">
        <Chips
          label="Color"
          options={optionsOf(colorNames)}
          value={style.color}
          onChange={(color) => change({ color })}
          idPrefix="health-share-color"
        />
        {content.activityId ? (
          <Chips
            label="Map"
            options={optionsOf(mapNames)}
            value={style.map}
            onChange={(map) => change({ map })}
            idPrefix="health-share-map"
          />
        ) : null}
        {content.zoneSeconds.length > 0 ? (
          <SwitchRow
            title="Heart rate zones"
            value={style.zones}
            onChange={(zones) => change({ zones })}
            testID="health-share-zones"
          />
        ) : null}
        <SwitchRow
          title="Numbers"
          value={style.numbers}
          onChange={(numbers) => change({ numbers })}
          testID="health-share-numbers"
        />
        {route.data ? (
          <ThemedText type="footnote">
            The map shows where you ran, your street included when you start at home. Streets and
            satellite pictures come from Esri, which is asked for that area.
          </ThemedText>
        ) : null}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', borderRadius: Layout.radius.list, gap: Spacing.two },
});
