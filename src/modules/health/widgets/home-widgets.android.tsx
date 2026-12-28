// The five widgets, drawn by Android from what the app last told them. Every layout is a function
// that is turned into text and runs outside the app: it may use only its props and Compose
// components, so colors and links come in with the content.
import { Column, LinearProgressIndicator, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  openURL,
  paddingAll,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createURL } from 'expo-linking';
import { createWidget } from 'expo-widgets';

import { AppTints, Colors } from '@/constants/theme';

import type { WidgetContent } from '../domain/widget-content';

// The names below are also in app.config.ts. A widget on someone's home screen is found by its name:
// never rename one.
// A changed look goes into plugins/with-widget-previews.js too: the widget picker shows that copy.

type Palette = { back: string; text: string; soft: string; tint: string; track: string };
type Look = { colors: { light: Palette; dark: Palette }; url: string };

const palette = (scheme: 'light' | 'dark'): Palette => ({
  back: scheme === 'dark' ? Colors.dark.background : Colors.light.background,
  text: Colors[scheme].text,
  soft: Colors[scheme].textTertiary,
  tint: AppTints.health[scheme],
  track: Colors[scheme].separator,
});
const colors = { light: palette('light'), dark: palette('dark') };

const todayWidget = createWidget(
  'HealthToday',
  (props: Partial<WidgetContent['today'] & Look & { actionUrl: string }>, env) => {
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
          {props.over ?? 'Health'}
        </Text>
        <Text color={color?.text} style={{ fontSize: 18, fontWeight: 'bold' }} maxLines={2}>
          {props.title ?? 'Open Hive once'}
        </Text>
        <Text color={color?.soft} style={{ fontSize: 13 }} maxLines={2}>
          {props.line ?? ''}
        </Text>
        {props.action ? <Spacer modifiers={[height(8)]} /> : null}
        {props.action ? (
          <Text
            color={color?.tint}
            style={{ fontSize: 14, fontWeight: 'bold' }}
            maxLines={1}
            modifiers={[openURL(props.actionUrl ?? '')]}>
            {props.action}
          </Text>
        ) : null}
      </Column>
    );
  },
);

const ringsWidget = createWidget(
  'HealthRings',
  (props: Partial<WidgetContent['rings'] & Look>, env) => {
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
          {props.title ?? 'Rings'}
        </Text>
        {(props.bars ?? []).map((bar) => (
          <Column key={bar.title} modifiers={[fillMaxWidth()]}>
            <Spacer modifiers={[height(6)]} />
            <Text color={color?.text} style={{ fontSize: 12 }} maxLines={1}>
              {`${bar.title}  ${bar.label}`}
            </Text>
            <LinearProgressIndicator
              progress={bar.share}
              color={color?.tint}
              trackColor={color?.track}
              modifiers={[fillMaxWidth(), height(5)]}
            />
          </Column>
        ))}
      </Column>
    );
  },
);

const weekWidget = createWidget(
  'HealthWeek',
  (props: Partial<WidgetContent['week'] & Look>, env) => {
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
        <Text color={color?.text} style={{ fontSize: 14, fontWeight: 'bold' }} maxLines={1}>
          {props.title ?? 'This week'}
        </Text>
        <Spacer modifiers={[height(6)]} />
        <Row>
          {(props.days ?? []).map((day, index) => (
            <Column key={index} horizontalAlignment="center" modifiers={[width(32)]}>
              <Text
                color={day.today ? color?.tint : color?.soft}
                style={{ fontSize: 12, fontWeight: day.today ? 'bold' : 'normal' }}>
                {day.letter}
              </Text>
              <Text
                color={day.state === 'done' ? color?.tint : color?.soft}
                style={{ fontSize: 16, fontWeight: 'bold' }}>
                {day.mark}
              </Text>
            </Column>
          ))}
        </Row>
        {(props.bars ?? []).map((bar) => (
          <Column key={bar.title} modifiers={[fillMaxWidth()]}>
            <Spacer modifiers={[height(4)]} />
            <Text color={color?.soft} style={{ fontSize: 11 }} maxLines={1}>
              {`${bar.title}  ${bar.label}`}
            </Text>
            <LinearProgressIndicator
              progress={bar.share}
              color={color?.tint}
              trackColor={color?.track}
              modifiers={[fillMaxWidth(), height(4)]}
            />
          </Column>
        ))}
      </Column>
    );
  },
);

const recoveryWidget = createWidget(
  'HealthRecovery',
  (props: Partial<WidgetContent['recovery'] & Look>, env) => {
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
          {props.title ?? 'Recovery'}
        </Text>
        <Text color={color?.tint} style={{ fontSize: 24, fontWeight: 'bold' }} maxLines={1}>
          {props.word ?? '–'}
        </Text>
        <Text color={color?.text} style={{ fontSize: 12 }} maxLines={2}>
          {props.line ?? ''}
        </Text>
      </Column>
    );
  },
);

const weightWidget = createWidget(
  'HealthWeight',
  (props: Partial<WidgetContent['weight'] & Look>, env) => {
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
          {props.title ?? 'Weight'}
        </Text>
        <Text color={color?.text} style={{ fontSize: 24, fontWeight: 'bold' }} maxLines={1}>
          {props.value ?? '–'}
        </Text>
        <Text color={color?.soft} style={{ fontSize: 12 }} maxLines={2}>
          {props.line ?? ''}
        </Text>
      </Column>
    );
  },
);

/** Tells the widgets what is new. Nothing happens for ones that are not on the home screen. */
export function updateHomeWidgets(content: WidgetContent): void {
  const tab = (name: string) => createURL('/health', { queryParams: { tab: name } });
  todayWidget.updateSnapshot({
    ...content.today,
    colors,
    url: tab('week'),
    actionUrl: createURL('/health/start'),
  });
  ringsWidget.updateSnapshot({ ...content.rings, colors, url: tab('week') });
  weekWidget.updateSnapshot({ ...content.week, colors, url: tab('week') });
  recoveryWidget.updateSnapshot({ ...content.recovery, colors, url: tab('body') });
  weightWidget.updateSnapshot({ ...content.weight, colors, url: tab('body') });
}
