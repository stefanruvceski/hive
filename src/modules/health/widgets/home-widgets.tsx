// Home-screen widgets are Android only for now (home-widgets.android.tsx). iOS widgets would get
// their own `.ios.tsx` over the same `widgetContent`.
import type { WidgetContent } from '../domain/widget-content';

export const updateHomeWidgets = (_content: WidgetContent): void => undefined;
