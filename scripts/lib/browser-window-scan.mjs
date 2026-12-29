// Extracts the options object passed to every `new BrowserWindow(...)` call.
// A brace-depth scan over the TypeScript AST handles nested literals, strings
// and comments, where a non-greedy regex would stop at the first inner `}`.
import ts from 'typescript'

export function findBrowserWindowOptions(source, fileName = 'source.ts') {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const options = []
  const visit = (node) => {
    if (ts.isNewExpression(node)) {
      const expression = node.expression
      const name = ts.isIdentifier(expression)
        ? expression.text
        : ts.isPropertyAccessExpression(expression)
          ? expression.name.text
          : ''
      if (name === 'BrowserWindow' && node.arguments && node.arguments.length > 0) {
        options.push(node.arguments[0].getText(sf))
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return options
}
