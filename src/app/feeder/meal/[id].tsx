import { Stack, useLocalSearchParams } from 'expo-router';

import { isMealId } from '@/modules/feeder/domain/meal-plan';
import { FeederMeal } from '@/modules/feeder/screens/meal';
import { firstParam } from '@/utils/route-params';

export default function FeederMealRoute() {
  const id = firstParam(useLocalSearchParams().id) ?? '';
  return (
    <>
      <Stack.Screen options={{ title: 'Meal', headerShown: false }} />
      {/* An id that is none finds no meal, and the screen says so. */}
      <FeederMeal key={id} id={isMealId(id) ? id : ''} />
    </>
  );
}
