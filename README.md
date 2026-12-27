# NULO

Assistente pessoal para Windows, com voz, interface holográfica e módulo de chamadas do WhatsApp.

## Requisitos
- Windows, internet, microfone e, para chamadas, fone de ouvido
- Python 3.12 (o `instalar.bat` instala, se faltar)
- Node.js 22.12 ou mais novo (só para chamadas): https://nodejs.org
- Chave de IA da NVIDIA (`nvapi-`) ou do Gemini (`AIza`)

## 1. Instalar o NULO
1. Extraia o projeto. Não execute de dentro do ZIP.
2. Dê dois cliques em `instalar.bat`.
3. Informe a chave de IA, se a tela pedir.

Depois, abra o NULO pelo atalho da Área de Trabalho ou por `iniciar.bat`.

## 2. Instalar o módulo de chamadas (uma vez)
A pasta `nulo_call` deve estar dentro da pasta do NULO. Abra o PowerShell nela e rode, nesta ordem:

```powershell
npm.cmd install
npx.cmd puppeteer browsers install chrome
..\venv\Scripts\python.exe -m pip install pyaudio websockets
```

Se rodar o `instalar.bat` de novo, repita o terceiro comando, porque o ambiente Python é recriado.

## 3. Executar as chamadas
A senha abaixo é local, inventada por você, e precisa ser igual nos dois terminais.

**Terminal 1 (ponte):**
```powershell
$env:NULO_CALL_TOKEN="troque-por-uma-senha-longa"
node bridge.js
```
No primeiro uso, escaneie o QR em **WhatsApp > Aparelhos conectados**. Espere a conexão terminar e deixe a janela aberta. A ponte usa a porta 8765, apenas neste computador.

**Terminal 2 (controle):**
```powershell
$env:NULO_CALL_TOKEN="troque-por-uma-senha-longa"
..\venv\Scripts\python.exe call_manager.py
```

## Comandos
| Comando | Ação |
|---|---|
| `accept_call` | Atende a chamada recebida |
| `reject_call` | Recusa a chamada |
| `make_call 55DDDNUMERO@c.us` | Liga para um número |
| `end_call` | Encerra a chamada |
| `mute_microphone` | Silencia o microfone |
| `unmute_microphone` | Reativa o microfone |
| `sair` | Fecha o controle |

Para desligar a ponte, pressione `Ctrl+C` no terminal 1.

## Problemas comuns
| Sintoma | O que fazer |
|---|---|
| `Defina NULO_CALL_TOKEN` ou `KeyError` | Defina a senha no terminal em uso |
| Conexão recusada no terminal 2 | Confira se a ponte está aberta e se a senha é igual |
| `EADDRINUSE` | Já há uma ponte aberta. Feche-a |
| `WhatsApp ainda conectando` | Aguarde a conexão terminar |
| Microfone não funciona | Feche outros programas que o usam e confira o dispositivo padrão do Windows |
| Eco | Use fone de ouvido |

## Segurança
- Não compartilhe a pasta `tokens` (sessão do WhatsApp), suas chaves de IA ou a senha da ponte.
- A integração com o WhatsApp não é oficial. Há risco de bloqueio da conta, e atualizações podem quebrar o recurso.

## Situação atual
- As funções de chamada foram testadas pelo dono do projeto e funcionaram.
- As chamadas são controladas pelo terminal. Ainda não há tela de chamada nem integração com o `nulo.py`.
- O envio de mensagens do NULO usa outra conexão (neonize). Por isso o WhatsApp mostra um segundo aparelho conectado.

Os demais recursos do NULO estão descritos em `LEIA-ME.txt`.
