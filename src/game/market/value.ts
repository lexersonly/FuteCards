/** Valor de mercado: cada 5 pontos de força dobram o preço. */
export const marketValue = (ovr: number): number => Math.round((600 * 1.15 ** (ovr - 75)) / 10) * 10
