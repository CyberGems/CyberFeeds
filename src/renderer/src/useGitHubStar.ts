import { useState } from 'react'
import type { TranslationCatalog } from '@shared/translations'

/**
 * GitHub star button states. The labels live in the shared catalog under the
 * `githubStar` namespace, so every shipped language carries them and the state
 * name is the only thing this file owns.
 */
export type StarState = keyof TranslationCatalog['githubStar']

export function useGitHubStar(
  request: () => Promise<string>,
  t: TranslationCatalog
): {
  giveStar: () => Promise<void>
  starState: StarState
  starLabel: string
} {
  const [state, setState] = useState<StarState>('idle')
  const giveStar = async (): Promise<void> => {
    if (state === 'busy') return
    setState('busy')
    try {
      setState((await request()) === 'starred' ? 'starred' : 'opened')
    } catch (error) {
      console.error(error)
      setState('error')
    }
  }
  return { giveStar, starState: state, starLabel: t.githubStar[state] }
}
