// Colors come from theme tokens, never literals (docs/agent-rules/03 §1). The token
// file itself and app config are exempted in eslint.config.js.
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i;
const NAMED = new Set(['white', 'black', 'red', 'green', 'blue', 'gray', 'grey', 'transparent']);

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow color literals outside src/constants/theme.ts' },
    messages: {
      literal:
        'Color literal "{{value}}" — use a token from useTheme()/Colors (docs/agent-rules/03 §1).',
    },
    schema: [],
  },
  create(context) {
    /** Whether the literal is the value of a color-named object property or JSX attribute. */
    const isColorProp = (parent) =>
      (parent?.type === 'Property' && /colou?r$/i.test(parent.key?.name ?? '')) ||
      (parent?.type === 'JSXAttribute' && /colou?r$/i.test(parent.name?.name ?? ''));
    const check = (node, raw, parent) => {
      const value = raw.trim();
      if (COLOR.test(value) || (isColorProp(parent) && NAMED.has(value.toLowerCase()))) {
        context.report({ node, messageId: 'literal', data: { value } });
      }
    };
    return {
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value, node.parent);
      },
      // `#fff` hidden in a template literal is a literal too.
      TemplateElement(node) {
        const literal = node.parent;
        const parent = literal?.type === 'TemplateLiteral' ? literal.parent : undefined;
        check(node, node.value.cooked ?? node.value.raw, parent);
      },
    };
  },
};
