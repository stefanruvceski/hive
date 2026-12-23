import { usePermission } from '@/hooks/use-permission';

import { hasReminderPermission } from '../../data/reminder-notifications';

/** Whether Hive may show notifications; null until it is known. */
export const useReminderPermission = () => usePermission(hasReminderPermission);
