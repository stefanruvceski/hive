// The open-source packages in the app and the licence texts they ask to be shown with. A test
// checks that every dependency in package.json is here.

export type LicenseId = 'MIT' | 'Apache-2.0';
export type Package = { name: string; license: LicenseId };
export type Holder = { copyright: string; packages: readonly Package[] };

const mit = (...names: string[]): Package[] => names.map((name) => ({ name, license: 'MIT' }));

export const holders: readonly Holder[] = [
  {
    copyright: '© 2015-present 650 Industries, Inc. (aka Expo)',
    packages: mit(
      '@expo/ui',
      'expo',
      'expo-asset',
      'expo-background-task',
      'expo-blur',
      'expo-brightness',
      'expo-build-properties',
      'expo-camera',
      'expo-constants',
      'expo-crypto',
      'expo-dev-client',
      'expo-file-system',
      'expo-font',
      'expo-gl',
      'expo-glass-effect',
      'expo-haptics',
      'expo-image',
      'expo-image-manipulator',
      'expo-image-picker',
      'expo-keep-awake',
      'expo-linking',
      'expo-local-authentication',
      'expo-notifications',
      'expo-router',
      'expo-secure-store',
      'expo-sharing',
      'expo-splash-screen',
      'expo-sqlite',
      'expo-status-bar',
      'expo-symbols',
      'expo-system-ui',
      'expo-task-manager',
      'expo-updates',
      'expo-web-browser',
      'expo-widgets',
    ),
  },
  { copyright: '© Meta Platforms, Inc. and affiliates', packages: mit('react', 'react-native') },
  {
    copyright: '© Software Mansion',
    packages: mit(
      'react-native-gesture-handler',
      'react-native-reanimated',
      'react-native-screens',
      'react-native-worklets',
    ),
  },
  { copyright: '© 2019 Th3rd Wave', packages: mit('react-native-safe-area-context') },
  { copyright: '© 2015-2016 Horcrux', packages: mit('react-native-svg') },
  { copyright: '© 2021-present Tanner Linsley', packages: mit('@tanstack/react-query') },
  {
    copyright: '© Drizzle Team',
    packages: [{ name: 'drizzle-orm', license: 'Apache-2.0' }],
  },
  { copyright: '© Arjun Barrett', packages: mit('fflate') },
  { copyright: '© 2010-2026 three.js authors', packages: mit('three') },
  { copyright: '© 2022 Matin Zadeh Dolatabad', packages: mit('react-native-health-connect') },
  { copyright: '© 2016 Johan Lindell', packages: mit('jsbarcode') },
  { copyright: '© 2012 Ryan Day', packages: mit('qrcode') },
];

export const licenseTexts: Record<LicenseId, string> = {
  MIT: `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`,
  'Apache-2.0': `Licensed under the Apache License, Version 2.0 (the "License"); you may not use this software except in compliance with the License. You may obtain a copy of the License at

https://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.`,
};
