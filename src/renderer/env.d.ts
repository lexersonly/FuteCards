import type { FuteCardsApi } from '../shared/api'

declare global {
  interface Window {
    futecards: FuteCardsApi
  }
}
