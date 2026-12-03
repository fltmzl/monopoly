import { Server } from 'colyseus'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { MonopolyRoom } from './MonopolyRoom'

const PORT = Number(process.env.PORT || 2567)

const gameServer = new Server({
  transport: new WebSocketTransport({
    maxPayload: 1024 * 1024,
  }),
  express: (app) => {
    app.get('/health', (_req: unknown, res: { json: (body: unknown) => void }) => {
      res.json({ ok: true, service: 'polyville-colyseus' })
    })
    app.get('/', (_req: unknown, res: { send: (body: string) => void }) => {
      res.send('Polyville 3D Colyseus Multiplayer Server')
    })
  },
})

gameServer.define('monopoly', MonopolyRoom)

void gameServer.listen(PORT).then(() => {
  console.log(`[Polyville Server] Colyseus listening on ws://localhost:${PORT}`)
})
