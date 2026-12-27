// Jest only, never bundled: a phone connected to the fake Tuya cloud.
import { type FakeTuya, fakeTuya, testIds } from './test-tuya';
import { checkLogin, chooseFeeder, findFeeders, startLogin } from './tuya-client';

export async function connectedTuya(): Promise<FakeTuya> {
  const tuya = fakeTuya();
  await startLogin(testIds.userCode);
  tuya.confirmed = true;
  await checkLogin();
  await findFeeders();
  await chooseFeeder(0);
  tuya.calls.length = 0;
  return tuya;
}
