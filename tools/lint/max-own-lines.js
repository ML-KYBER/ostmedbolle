const FUNCTION = /Function/;

const childrenOf = (node, keys) =>
  keys.flatMap(key => node[key]).filter(child => child && typeof child.type === 'string');

const linesOf = ({ loc }) => loc.end.line - loc.start.line + 1;

const innerLines = (node, visitorKeys) =>
  childrenOf(node, visitorKeys[node.type] ?? []).reduce(
    (sum, child) =>
      sum + (FUNCTION.test(child.type) ? linesOf(child) - 1 : innerLines(child, visitorKeys)),
    0,
  );

/** Counts the lines a function has for itself: a factory of twenty small functions is not a long one. */
export default {
  meta: {
    type: 'suggestion',
    schema: [{ type: 'integer', minimum: 1 }],
    messages: { long: 'This function has {{own}} lines of its own. At most {{max}}.' },
  },
  create(context) {
    const [max = 60] = context.options;
    const { visitorKeys } = context.sourceCode;
    const check = node => {
      const own = linesOf(node) - innerLines(node, visitorKeys);
      if (own > max) context.report({ node, messageId: 'long', data: { own, max } });
    };
    return {
      ArrowFunctionExpression: check,
      FunctionDeclaration: check,
      FunctionExpression: check,
    };
  },
};
