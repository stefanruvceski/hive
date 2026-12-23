import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { Spacing } from '@/constants/theme';

import { Card } from '../../../../components/card';
import { useMark, useNews } from '../../../../data/health-queries';
import type { HealthData } from '../../../../domain/health-data';

/** What the last sync brought: a verdict, a personal best, a badge. Dismissed one by one. */
export function NewsCard({ data }: { data: HealthData }) {
  const news = useNews(data);
  const mark = useMark();
  const [item] = news;
  if (!item) return null;
  return (
    <Card testID="health-news">
      <View style={styles.row}>
        <View style={styles.text}>
          <ThemedText type="action" testID="health-news-title">
            {item.title}
          </ThemedText>
          <ThemedText type="hint">{item.text}</ThemedText>
          {news.length > 1 ? (
            <ThemedText type="footnote">{`${news.length - 1} more`}</ThemedText>
          ) : null}
        </View>
        <GlassButton
          icon={{ ios: 'xmark', android: 'close', web: 'close' }}
          label={`Dismiss, ${item.title}`}
          onPress={() => mark.mutate({ kind: 'news', key: item.id, on: true })}
          testID="health-news-dismiss"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.half },
});
