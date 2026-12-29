import { join } from 'node:path'

/** No Windows o instalador deixa o `ant.exe` numa pasta que o PowerShell não procura. */
export const comandoDoLogin = (sistema: string, casa: string, existe: (caminho: string) => boolean): string =>
  sistema === 'win32' && existe(join(casa, 'bin', 'ant.exe')) ? '& "$env:USERPROFILE\\bin\\ant.exe" auth login' : 'ant auth login'
