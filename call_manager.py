"""Cliente da ponte de chamadas. Audio: PCM int16 mono 16 kHz. Use fone de ouvido."""
import json, os, queue, threading
import pyaudio
from websockets.exceptions import ConnectionClosed
from websockets.sync.client import connect

RATE, FRAME = 16000, 960


class CallManager:
    def __init__(self, on_event, url="ws://127.0.0.1:8765", entrada=None, saida=None):
        self.on_event, self.entrada, self.saida = on_event, entrada, saida
        self.pa = pyaudio.PyAudio()
        self.ws = connect(url, additional_headers={"Authorization": "Bearer " + os.environ["NULO_CALL_TOKEN"]})
        self.fila = queue.Queue(maxsize=8)
        self.ativo = threading.Event()
        self.mudo = False
        self.em_chamada = False  # so abre o microfone apos atender/ligar
        self.threads = []
        threading.Thread(target=self._receber, daemon=True).start()

    def comando(self, command, **dados):
        if command in ("mute_microphone", "unmute_microphone"):
            self.mudo = command == "mute_microphone"
        if command in ("accept_call", "make_call"):
            self.em_chamada = True
        self.ws.send(json.dumps({"command": command, **dados}))

    def _receber(self):
        try:
            for msg in self.ws:
                if isinstance(msg, bytes):
                    if not self.em_chamada:
                        continue
                    self._iniciar_audio()  # primeiro quadro remoto = conectada
                    if self.fila.full():
                        try: self.fila.get_nowait()
                        except queue.Empty: pass
                    self.fila.put_nowait(msg)
                    continue
                ev = json.loads(msg)
                falhou = ev.get("success") is False and ev.get("command") in ("accept_call", "make_call")
                if ev["event"] == "call.ended" or falhou:
                    self.em_chamada = False
                    self._parar_audio()
                self.on_event(ev)
        finally:
            self._parar_audio()
            self.on_event({"event": "bridge.disconnected"})

    def _iniciar_audio(self):
        if self.ativo.is_set():
            return
        self.ativo.set()
        self.threads = [threading.Thread(target=f, daemon=True) for f in (self._microfone, self._alto_falante)]
        for t in self.threads:
            t.start()
        self.on_event({"event": "call.audio_started"})

    def _parar_audio(self):
        self.ativo.clear()
        for t in self.threads:
            t.join(timeout=1)
        self.threads, self.mudo = [], False
        self.fila = queue.Queue(maxsize=8)

    def _abrir(self, **kw):
        return self.pa.open(format=pyaudio.paInt16, channels=1, rate=RATE, frames_per_buffer=FRAME, **kw)

    def _microfone(self):
        try:
            s = self._abrir(input=True, input_device_index=self.entrada)
            try:
                while self.ativo.is_set():
                    dados = s.read(FRAME, exception_on_overflow=False)
                    if not self.mudo:
                        self.ws.send(dados)
            finally:
                s.close()
        except ConnectionClosed:
            pass
        except Exception as e:
            self.on_event({"event": "error", "message": f"microfone: {e}"})

    def _alto_falante(self):
        try:
            s = self._abrir(output=True, output_device_index=self.saida)
            try:
                while self.ativo.is_set():
                    try: s.write(self.fila.get(timeout=0.2))
                    except queue.Empty: pass
            finally:
                s.close()
        except Exception as e:
            self.on_event({"event": "error", "message": f"saida de audio: {e}"})


if __name__ == "__main__":  # teste pelo terminal
    cm = CallManager(print)
    print("comandos: accept_call | reject_call | end_call | make_call 55DDDNUMERO@c.us | mute_microphone | sair")
    while (linha := input("> ").split()) != ["sair"]:
        if linha:
            cm.comando(linha[0], **({"contact_id": linha[1]} if len(linha) > 1 else {}))
