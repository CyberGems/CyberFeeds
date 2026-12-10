// Test helper: resolves extensionless relative imports to their TypeScript
// file, mirroring what the Vite bundler does for the app. Without it, a test
// can only import modules that have no local imports of their own.
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context)
  } catch (error) {
    if (!specifier.startsWith('.') || /\.[a-z0-9]+$/i.test(specifier)) throw error
    for (const extension of ['.ts', '.tsx', '.js']) {
      try {
        return await nextResolve(specifier + extension, context)
      } catch {
        /* try the next extension */
      }
    }
    throw error
  }
}
