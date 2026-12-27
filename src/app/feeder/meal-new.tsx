import { Stack, useLocalSearchParams } from 'expo-router';

import { isMealId } from '@/modules/feeder/domain/meal-plan';
import { FeederMeal } from '@/modules/feeder/screens/meal';
import { firstParam } from '@/utils/route-params';

export default function FeederNewMealRoute() {
  const from = firstParam(useLocalSearchParams().from) ?? '';
  return (
    <>
      <Stack.Screen options={{ title: 'New meal', headerShown: false }} />
      <FeederMeal id={null} from={isMealId(from) ? from : null} />
    </>
  );
}
