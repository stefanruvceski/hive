// The feeder's four widgets, drawn by Android from what the app last told them. Every layout is a
// function that is turned into text and runs outside the app: it may use only its props and Compose
// components, so colors and links come in with the content.
//
// A tap only opens a screen of Hive. Nothing is fed, skipped or changed before a tap there: a widget
// can't tell whether Hive is running, and any app can open the same link.
import { Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  height,
  openURL,
  paddingAll,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createURL } from 'expo-linking';
import { createWidget } from 'expo-widgets';

import { AppTints, Colors } from '@/constants/theme';

import type { FeederWidgetContent } from '../domain/widget-content';

// The names below are also in app.config.ts. A widget on someone's home screen is found by its name:
// never rename one.
// A changed look goes into plugins/with-widget-previews.js too: the widget picker shows that copy.

type Palette = { back: string; text: string; soft: string; tint: string };
type Look = { colors: { light: Palette; dark: Palette }; url: string };

const palette = (scheme: 'light' | 'dark'): Palette => ({
  back: Colors[scheme].background,
  text: Colors[scheme].text,
  soft: Colors[scheme].textTertiary,
  tint: AppTints.feeder[scheme],
});
const colors = { light: palette('light'), dark: palette('dark') };

const todayWidget = createWidget(
  'FeederToday',
  (props: Partial<FeederWidgetContent['today'] & Look>, env) => {
    'widget';
    const color = props.colors?.[env.colorScheme === 'dark' ? 'dark' : 'light'];
    return (
      <Column
        verticalAlignment="center"
        modifiers={[
          fillMaxSize(),
          background(color?.back ?? 'white'),
          cornerRadius(24),
          paddingAll(16),
          openURL(props.url ?? ''),
        ]}>
        <Text color={color?.tint} style={{ fontSize: 13, fontWeight: 'bold' }} maxLines={1}>
          {props.title ?? 'Open Hive once'}
        </Text>
        <Spacer modifiers={[height(4)]} />
        {(props.lines ?? []).map((line, index) => (
          <Row key={index}>
            <Text
              color={color?.text}
              style={{ fontSize: 15, fontWeight: 'bold' }}
              maxLines={1}
              modifiers={[width(64)]}>
              {line.time}
            </Text>
            <Text color={color?.text} style={{ fontSize: 15 }} maxLines={1}>
              {line.portions}
            </Text>
          </Row>
        ))}
        <Spacer modifiers={[height(4)]} />
        <Text color={color?.soft} style={{ fontSize: 12 }} maxLines={2}>
          {[props.note, props.asOf].filter(Boolean).join(' · ')}
        </Text>
      </Column>
    );
  },
);

const feedWidget = createWidget(
  'FeederFeed',
  (props: Partial<FeederWidgetContent['feed'] & Look>, env) => {
    'widget';
    const color = props.colors?.[env.colorScheme === 'dark' ? 'dark' : 'light'];
    return (
      <Column
        verticalAlignment="center"
        modifiers={[
          fillMaxSize(),
          background(color?.back ?? 'white'),
          cornerRadius(24),
          paddingAll(16),
          openURL(props.url ?? ''),
        ]}>
        <Text color={color?.tint} style={{ fontSize: 20, fontWeight: 'bold' }} maxLines={1}>
          {props.title ?? 'Feed'}
        </Text>
        <Text color={color?.soft} style={{ fontSize: 12 }} maxLines={1}>
          {props.line ?? 'Open Hive once'}
        </Text>
      </Column>
    );
  },
);

const mealsWidget = createWidget(
  'FeederNext',
  (props: Partial<FeederWidgetContent['meals'] & Look & { skipUrl: string }>, env) => {
    'widget';
    const color = props.colors?.[env.colorScheme === 'dark' ? 'dark' : 'light'];
    return (
      <Column
        verticalAlignment="center"
        modifiers={[
          fillMaxSize(),
          background(color?.back ?? 'white'),
          cornerRadius(24),
          paddingAll(16),
          openURL(props.url ?? ''),
        ]}>
        <Text color={color?.tint} style={{ fontSize: 13, fontWeight: 'bold' }} maxLines={1}>
          {props.title ?? 'Open Hive once'}
        </Text>
        {(props.lines ?? []).map((line, index) => (
          <Text key={index} color={color?.text} style={{ fontSize: 13 }} maxLines={1}>
            {`${line.time}  ${line.portions}`}
          </Text>
        ))}
        <Text color={color?.soft} style={{ fontSize: 11 }} maxLines={2}>
          {[props.note, props.asOf].filter(Boolean).join(' · ')}
        </Text>
        {props.skip ? <Spacer modifiers={[height(6)]} /> : null}
        {props.skip ? (
          <Text
            color={color?.tint}
            style={{ fontSize: 14, fontWeight: 'bold' }}
            maxLines={1}
            modifiers={[openURL(props.skipUrl ?? '')]}>
            {props.skip}
          </Text>
        ) : null}
      </Column>
    );
  },
);

const statusWidget = createWidget(
  'FeederStatus',
  (props: Partial<FeederWidgetContent['status'] & Look>, env) => {
    'widget';
    const color = props.colors?.[env.colorScheme === 'dark' ? 'dark' : 'light'];
    return (
      <Column
        verticalAlignment="center"
        modifiers={[
          fillMaxSize(),
          background(color?.back ?? 'white'),
          cornerRadius(24),
          paddingAll(16),
          openURL(props.url ?? ''),
        ]}>
        <Text color={color?.soft} style={{ fontSize: 12 }} maxLines={1}>
          Feeder
        </Text>
        <Text color={color?.text} style={{ fontSize: 18, fontWeight: 'bold' }} maxLines={1}>
          {props.word ?? '–'}
        </Text>
        <Text color={color?.soft} style={{ fontSize: 12 }} maxLines={1}>
          {props.line ?? 'Open Hive once'}
        </Text>
      </Column>
    );
  },
);

/** Tells the widgets what is new. Nothing happens for ones that are not on the home screen. */
export function updateHomeWidgets(content: FeederWidgetContent): void {
  const url = createURL('/feeder');
  todayWidget.updateSnapshot({ ...content.today, colors, url });
  feedWidget.updateSnapshot({
    ...content.feed,
    colors,
    url: createURL('/feeder', { queryParams: { feed: String(content.feed.portions) } }),
  });
  mealsWidget.updateSnapshot({
    ...content.meals,
    colors,
    url,
    skipUrl: createURL('/feeder', { queryParams: { skip: '1' } }),
  });
  statusWidget.updateSnapshot({ ...content.status, colors, url });
}
