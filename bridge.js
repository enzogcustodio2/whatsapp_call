const wppconnect = require('@wppconnect-team/wppconnect');
const { WebSocketServer } = require('ws');
const TOKEN = process.env.NULO_CALL_TOKEN;
if (!TOKEN) throw new Error('Defina NULO_CALL_TOKEN');
let client, ws, live = false, drain = 0, pending = 0;
const send = (event, data = {}) => ws?.readyState === 1 && ws.send(JSON.stringify({ event, ...data }));

const commands = {
  get_connection_status: async () => !!(client && await client.isConnected()),
  get_active_call: () => client.getActiveCall(),
  make_call: async ({ contact_id }) => {
    if (!/^\d+@(c\.us|lid)$/.test(contact_id)) throw new Error('contato invalido');
    if (await client.getActiveCall()) throw new Error('ja existe chamada');
    const call = await client.call(contact_id, { audioInjection: true });
    if (!call) throw new Error('o WhatsApp nao criou a chamada');
    live = true; return call;
  },
  accept_call: async ({ call_id }) => {
    await client.acceptCall(call_id, { video: false, audioInjection: true });
    live = true; return true;
  },
  reject_call: ({ call_id }) => client.rejectCall(call_id),
  end_call: ({ call_id }) => client.endCall(call_id),
  mute_microphone: () => client.setCallMute(true),
  unmute_microphone: () => client.setCallMute(false),
};

async function push(pcm) {
  // descarta audio atrasado em vez de acumular
  if (!live || pending > 4 || drain - Date.now() > 300) return;
  pending++;
  try { drain = Date.now() + 1000 * await client.pushCallAudio(pcm); }
  catch (e) { send('error', { message: e.message }); }
  finally { pending--; }
}

const wss = new WebSocketServer({
  host: '127.0.0.1', port: 8765, maxPayload: 65536,
  verifyClient: ({ req }) => !req.headers.origin && req.headers.authorization === `Bearer ${TOKEN}`,
});
wss.on('connection', (socket) => {
  if (ws?.readyState === 1) return socket.close(1013, 'ocupado');
  ws = socket;
  let alive = true;
  const beat = setInterval(() => { if (!alive) return socket.terminate(); alive = false; socket.ping(); }, 10000);
  socket.on('pong', () => (alive = true));
  socket.on('error', () => {});
  socket.on('close', () => {
    clearInterval(beat);
    if (live) client.endCall().catch(() => {}); // sem o NULO, nao deixa a chamada aberta
  });
  socket.on('message', async (data, binary) => {
    if (binary) return push(data);
    let msg = {};
    try {
      msg = JSON.parse(data);
      if (!client) throw new Error('WhatsApp ainda conectando');
      if (!Object.hasOwn(commands, msg.command)) throw new Error('comando desconhecido');
      const result = await commands[msg.command](msg);
      send('reply', { command: msg.command, success: true, result });
    } catch (e) {
      send('reply', { command: msg.command, success: false, message: e.message });
    }
  });
});

wppconnect.create({ session: 'nulo-call', headless: true, autoClose: 0 }).then((c) => {
  client = c;
  c.onStateChange((state) => send('whatsapp.state', { state }));
  c.onIncomingCall((call) => send('call.incoming', { call_id: call.id, from: String(call.peerJid?._serialized || call.peerJid), video: call.isVideo }));
  c.onCallStateChanged((call) => send('call.state', { call_id: call.id, state: call.stateName }));
  c.onCallEnded((call) => { live = false; drain = 0; send('call.ended', { call_id: call.id, result: call.resultName }); });
  c.onCallAudioFrame((f) => {
    if (live && f.source === 'remote' && ws?.readyState === 1 && ws.bufferedAmount < 64000) ws.send(Buffer.from(f.samples, 'base64'));
  });
  send('whatsapp.connected');
}).catch((e) => { console.error(e); process.exit(1); });
