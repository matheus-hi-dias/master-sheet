import { config } from '@master-sheet/eslint-config/base';

export default [
  ...config,
  {
    ignores: ['dist/**', 'dist-test/**'],
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'node:*',
                'fs',
                'path',
                'os',
                'crypto',
                'react',
                'react-dom',
                'react-native',
                'react-native-svg',
                'expo-*',
                '@nestjs/*',
                '@master-sheet/api',
                '@master-sheet/web',
                '@master-sheet/mobile',
                '@master-sheet/sheet-engine',
                '@master-sheet/design-tokens',
                '@master-sheet/ui',
              ],
              message:
                'The API client must stay platform-neutral and depend only on @master-sheet/contracts.',
            },
          ],
        },
      ],
    },
  },
];
