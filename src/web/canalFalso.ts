// Um `BroadcastChannel` que entrega na hora, para os testes.
export class CanalFalso {
  static abertos: CanalFalso[] = []
  onmessage: ((e: { data: unknown }) => void) | null = null
  constructor(readonly name: string) {
    CanalFalso.abertos.push(this)
  }
  postMessage(data: unknown) {
    for (const c of CanalFalso.abertos) if (c !== this && c.name === this.name) c.onmessage?.({ data: structuredClone(data) })
  }
  close() {
    CanalFalso.abertos = CanalFalso.abertos.filter((c) => c !== this)
  }
}
