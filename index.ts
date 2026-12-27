// The app's entry. Android can start Hive without any screen, and Expo Router loads the root layout
// only when one is drawn, so what runs in the background has to be defined here (ADR 0010).
import 'expo-router/entry';

import { defineBackgroundTask } from '@/lib/background-task';
import { runInBackground } from '@/modules/background';

defineBackgroundTask(runInBackground);
