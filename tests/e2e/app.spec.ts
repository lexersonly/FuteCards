import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** FUTECARDS_EXE aponta para o executável empacotado; sem ele, testa o build em out/. */
const exe = process.env['FUTECARDS_EXE']
let userData = ''
let app: ElectronApplication
let page: Page
const errors: string[] = []

async function open(): Promise<void> {
  app = await electron.launch({ executablePath: exe, args: exe ? [] : ['.'], env: { ...process.env, FUTECARDS_USER_DATA: userData } as Record<string, string> })
  page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  // Nada pode depender de rede.
  await page.context().setOffline(true)
}
const shot = (name: string) => page.screenshot({ path: `artifacts/${name}.png` })
const coins = async (): Promise<number> => Number((await page.getByTestId('coins').innerText()).replace(/\D/g, ''))
const nav = (name: string) => page.getByRole('navigation').getByRole('button', { name })

test.beforeAll(async () => { userData = await fs.mkdtemp(path.join(os.tmpdir(), 'futecards-e2e-')) })
test.afterAll(async () => { await fs.rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) })

test('do primeiro clique ao save recuperado', async () => {
  await open()
  await page.getByRole('button', { pressed: false }).first().click()
  await shot('01-escolha')
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('button', { name: 'Jogar partida' })).toBeVisible()
  await page.waitForTimeout(900)
  await shot('02-inicio')
  const before = await coins()

  await nav('Elenco').click()
  await page.getByRole('tab', { name: '3-5-2' }).click()
  await page.waitForTimeout(800)
  await shot('03-elenco')

  await nav('Jogar').click()
  await page.locator('main button').first().click()
  await page.getByRole('button', { name: 'Tocar mais' }).click()
  await expect(page.getByTestId('plano-toque')).toHaveText('Tocar mais')
  await page.getByRole('button', { name: 'Chuta!' }).click()
  await page.waitForTimeout(3000)
  await shot('04-partida')
  await page.getByRole('button', { name: /^Substituir/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Substituições' })
  await dialog.locator('button').nth(5).click()
  await dialog.locator('button').nth(12).click()
  await expect(page.getByRole('button', { name: 'Substituir (4)' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Como assistir' }).selectOption({ label: 'Simular agora' })
  await page.getByRole('button', { name: 'Voltar para o 2º tempo' }).click()
  const end = page.getByRole('dialog', { name: 'Fim de jogo' })
  await expect(end).toBeVisible({ timeout: 45_000 })
  await shot('05-fim')
  await end.getByRole('button', { name: 'Continuar' }).click()
  await page.waitForTimeout(900)
  const after = await coins()
  expect(after).toBeGreaterThan(before)

  await nav('Pacotes').click()
  await page.getByRole('button', { name: /Abrir por 2.500/ }).click()
  await page.waitForTimeout(2200)
  await shot('06-pacote')
  await page.getByRole('button', { name: 'Guardar no álbum' }).click()
  await page.waitForTimeout(900)
  const beforeSale = await coins()
  await nav('Mercado').click()
  await page.getByRole('tab', { name: /^Vender/ }).click()
  await page.getByRole('button', { name: /^Vender / }).first().click()
  await page.getByRole('button', { name: 'Confirmar venda' }).click()
  await page.waitForTimeout(900)
  expect(await coins()).toBeGreaterThan(beforeSale)
  await page.getByRole('tab', { name: 'Contratar' }).click()
  await page.getByLabel('Só quem cabe no bolso').check()
  await page.getByRole('button', { name: /^Negociar / }).first().click()
  await shot('10-negociacao')
  await page.getByRole('button', { name: 'Fazer proposta' }).click()
  await expect(page.getByText(/é seu! Veja no elenco/).first()).toBeVisible()
  await page.waitForTimeout(900)
  const final = await coins()
  await nav('Álbum').click()
  await page.waitForTimeout(700)
  await shot('07-album')
  await page.locator('main button[aria-label^="Ver "]').first().click()
  await page.waitForTimeout(700)
  await shot('08-carta')
  await page.keyboard.press('Escape')
  await nav('Clube').click()
  await page.waitForTimeout(500)
  await shot('09-clube')
  await app.close()

  await open()
  await expect(page.getByRole('button', { name: 'Jogar partida' })).toBeVisible()
  await page.waitForTimeout(900)
  expect(await coins()).toBe(final)
  await app.close()

  await fs.writeFile(path.join(userData, 'saves/save.json'), '{ corrompido')
  await open()
  await expect(page.getByRole('region', { name: 'Avisos' }).getByText('Recuperei a última cópia boa')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Jogar partida' })).toBeVisible()
  expect((await fs.readdir(path.join(userData, 'saves'))).some((f) => f.startsWith('save.invalid-'))).toBe(true)
  await app.close()
  expect(errors).toEqual([])
})
