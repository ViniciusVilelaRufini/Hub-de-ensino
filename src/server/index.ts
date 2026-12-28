import { criarApp } from './app'

// Nome próprio: PORT costuma vir de outros programas, com a porta do site.
const porta = Number(process.env.HUB_PORTA) || 3001

// Só este computador: nada de escutar na rede.
criarApp().listen(porta, '127.0.0.1', (erro) => {
  if (erro) {
    console.error(`Não foi possível abrir a porta ${porta}. Outro programa pode estar usando.`)
    process.exit(1)
  }
  console.log(`Hub de ensino em http://127.0.0.1:${porta}`)
})
