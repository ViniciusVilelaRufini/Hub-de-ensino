import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { comandoDoLogin } from './comandoDoLogin'

describe('o comando do login', () => {
  const casa = 'C:/Users/pessoa'
  it('no Windows com o ant.exe na pasta bin, o caminho inteiro', () => {
    expect(comandoDoLogin('win32', casa, (c) => c === join(casa, 'bin', 'ant.exe'))).toBe('& "$env:USERPROFILE\\bin\\ant.exe" auth login')
  })
  it('sem o arquivo, ou fora do Windows, a forma curta', () => {
    expect(comandoDoLogin('win32', casa, () => false)).toBe('ant auth login')
    expect(comandoDoLogin('linux', casa, () => true)).toBe('ant auth login')
  })
})
