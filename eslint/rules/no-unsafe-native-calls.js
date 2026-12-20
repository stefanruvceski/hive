// Two calls that broke Hive before (docs/agent-rules/review-lessons.md):
// - `cancelAllScheduledNotificationsAsync` cancels every module's notifications, not just your
//   own: cancel by identifier (see habits/data/reminder-notifications.ts).
// - `runOnJS: true` on a gesture runs every frame on the JS thread, so the UI stutters whenever
//   JS is busy: keep gesture callbacks worklets and reach JS with scheduleOnRN.

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow app-wide notification cancels and JS-thread gestures' },
    messages: {
      cancelAll:
        'cancelAllScheduledNotificationsAsync cancels every module’s notifications — cancel your own by identifier.',
      runOnJS:
        '`runOnJS: true` runs the gesture on the JS thread — keep callbacks worklets and use scheduleOnRN.',
    },
    schema: [{ type: 'object', properties: { allowRunOnJS: { type: 'boolean' } } }],
  },
  create(context) {
    const allowRunOnJS = context.options[0]?.allowRunOnJS === true;
    return {
      Identifier(node) {
        if (node.name === 'cancelAllScheduledNotificationsAsync') {
          context.report({ node, messageId: 'cancelAll' });
        }
      },
      Property(node) {
        if (allowRunOnJS) return;
        const key = node.key.type === 'Identifier' ? node.key.name : node.key.value;
        if (key === 'runOnJS' && node.value.type === 'Literal' && node.value.value === true) {
          context.report({ node, messageId: 'runOnJS' });
        }
      },
    };
  },
};
