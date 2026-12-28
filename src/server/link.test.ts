import { describe, expect, it } from 'vitest'
import { extrairVideoId } from './link'

const ID = 'aircAruvnKk'

describe('extrairVideoId', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}&t=30`,
    `https://youtu.be/${ID}?si=x`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://youtube.com/watch?list=abc&v=${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `  youtu.be/${ID}  `,
  ])('lê o id de %s', (url) => {
    expect(extrairVideoId(url)).toBe(ID)
  })

  it.each([
    '',
    'não é um link',
    ID,
    `https://youtube.com.golpe.net/watch?v=${ID}`,
    `https://golpeyoutube.com/watch?v=${ID}`,
    `https://youtube.com@golpe.net/watch?v=${ID}`,
    `https://golpe.net/?u=https://youtu.be/${ID}`,
    `https://evil.youtube.com/watch?v=${ID}`,
    `ftp://youtube.com/watch?v=${ID}`,
    'https://www.youtube.com/watch?v=curto',
    `https://www.youtube.com/watch?v=${ID}x`,
    'https://www.youtube.com/watch?v=aircAruvn!k',
    `https://www.youtube.com/channel/${ID}`,
    `https://youtu.be/${ID}/outra`,
  ])('recusa %s', (url) => {
    expect(extrairVideoId(url)).toBeNull()
  })
})
