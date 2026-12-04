# GPGC — Arquivo musical e player experimental

GPGC é o arquivo digital da produção musical de Gabriel Pessoa Guerra Cavalcanti. O site reúne lançamentos, projetos, participações e trilhas sonoras em um catálogo navegável, com um player persistente e ferramentas de áudio no navegador.

O frontend usa Vue 3, Vue Router e Vuex. O catálogo vem de uma API Ruby on Rails.

## Catálogo e navegação

| Seção | Rota | Conteúdo |
| --- | --- | --- |
| Releases | `/` ou `/releases` | Lançamentos, capas, faixas, selo, formato, notas e créditos |
| Artists | `/artists` | Artistas e projetos com seus lançamentos associados |
| Featurings | `/featurings` | Participações em obras de outros artistas, créditos e links externos |
| Soundtracks | `/soundtracks` | Trabalhos de trilha sonora e links externos |
| About | `/about` | Apresentação e trajetória do artista |

As quatro seções do catálogo também aceitam URLs com `/:slug` para abrir os detalhes de uma entrada. As capas e os créditos aparecem no modal. Selecionar uma faixa no modal inicia a reprodução no player. O projeto também mantém as rotas `/discos`, `/login` e as páginas administrativas de criação e edição.

A cena espacial responde à rolagem, ao toque, ao arraste com o mouse e ao teclado. Use as setas da interface ou `←`/`→`, `↑`/`↓` e `PageUp`/`PageDown` para avançar ou voltar. A interface respeita a preferência do sistema por movimento reduzido. A fonte do site é a **Baskervville Italic** variável, servida localmente, com espaçamento global de `-2px` entre letras.

### Partitura interativa

A partitura ocupa a largura do topo no desktop e no mobile. Ela também é o controle de posição do catálogo e permite saltar para uma posição por clique, arraste ou teclado. As notas se movem ao longo da pauta, e a nota ou o acorde associado a uma entrada ganha um brilho suave ao chegar ao centro.

- As notas e os acordes são sorteados a partir de **10 samples em Mi♭ blues**, em `public/audio/score/`. As alturas foram identificadas nos próprios arquivos e aparecem em clave de sol oitavada abaixo.
- Com o pitch em zero, os samples tocam na afinação original. O som passa por um reverb estéreo de 8 segundos e chorus leve.
- O som vem ligado por padrão. Se o navegador bloquear a reprodução automática, um clique, toque ou tecla pode liberar o áudio. Use **Sound on / Sound off**, ao lado das setas, para controlar o som.
- A seção **About** usa a pauta para navegação. A sonorização se aplica a Releases, Artists, Featurings e Soundtracks.
- O painel **Ask GPGC** está desativado na interface do catálogo.

## Player e ferramentas de áudio

O player permanece montado durante a navegação. Inclui reprodução e pausa, faixa anterior e seguinte, busca por posição, volume e, quando disponível, link para o lançamento da faixa atual. O **Shuffle** embaralha faixas de lançamentos datados a partir de 2018 e inicia um novo ciclo ao esgotar a fila.

| Ferramenta | Função |
| --- | --- |
| **Sound** | Graves, agudos, panorama, filtros e velocidade de 0,50× a 1,50×. O modo **Vinyl** vincula velocidade e afinação. O modo **Independent** preserva a afinação quando há suporte no navegador. |
| **Stems** | Separa bateria, baixo, vozes e outros instrumentos com HTDemucs. Cada stem pode ser ouvido, baixado em WAV ou enviado ao Looper. |
| **Looper** | Seleção A/B na forma de onda, zoom, cortes por transientes, reprodução normal, reversa ou pingue-pongue, envelope, filtros, eco e exportação WAV. |
| **Record** | Grava a mixagem do player, incluindo a partitura, os loops, a faixa em reprodução e seus efeitos. Permite ouvir a gravação e baixar um WAV. |

O BPM exibido é estimado pela análise do áudio na faixa de 60 a 180 BPM e acompanha a velocidade de reprodução. A estimativa depende do material e do acesso ao arquivo de áudio.

### Pitch Step e gravação da partitura

- Em **Audio Tools → Looper**, a barra **Pitch Step** define o intervalo aplicado pelos botões **−** e **+**, de 1 a 12 semitons, com passo inicial de 3. A transposição total vai de −12 a +12 semitons e vale para os próximos samples da partitura. Funciona no catálogo mesmo sem uma faixa carregada. A pauta mantém as alturas escritas dos samples e mostra o deslocamento ao lado do contador.
- No teclado, use `+` ou `-` para transpor e `Shift + 0` para voltar a zero. Com uma faixa carregada no Looper, `1–9` e `0` selecionam posições ou cortes, conforme o modo. Os atalhos dependem do foco.
- Para gravar, deixe o som da partitura ligado, abra **Audio Tools → Record**, pressione **REC** e navegue pelo catálogo. Pressione **STOP** e use **Play** ou **Download WAV**. A gravação usa a saída da mixagem interna, com suporte à Web Audio API e ao MediaRecorder.

## Desenvolvimento

Instale o Node.js e o npm. No diretório do projeto, execute

```bash
npm ci
npm run serve
```

O Vue CLI normalmente disponibiliza o site em `http://localhost:8080`. Para apontar o frontend para outra API, copie `.env.example` para `.env.local`, ajuste `VUE_APP_API_BASE_URL` e reinicie o servidor. A configuração padrão usa `https://gpgc-api.onrender.com`.

| Comando | Função |
| --- | --- |
| `npm run serve` | Gera os assets Demucs e inicia o servidor local |
| `npm run build` | Gera os assets Demucs e compila o frontend em `dist/` |
| `npm run lint` | Executa o lint |
| `npm run demucs:build` | Empacota o worker e copia os assets do Demucs |

### Arquivos principais

| Caminho | Responsabilidade |
| --- | --- |
| [src/App.vue](src/App.vue) | Layout global, fonte e estado compartilhado de áudio da partitura |
| [src/pages/SpatialPage.vue](src/pages/SpatialPage.vue) | Navegação espacial, partitura e seleção das entradas |
| [src/utils/staff-audio.js](src/utils/staff-audio.js) | Mapeamento dos samples, reprodução e efeitos da partitura |
| [src/components/EntryModal.vue](src/components/EntryModal.vue) | Detalhes de obras e artistas |
| [src/components/PlayerBar.vue](src/components/PlayerBar.vue) | Reprodução, ferramentas e roteamento da mixagem |
| [src/components/TheLooper.vue](src/components/TheLooper.vue) | Loops, cortes, transposição e exportação |
| [src/components/ThePerformanceRecorder.vue](src/components/ThePerformanceRecorder.vue) | Gravação da mixagem, prévia e conversão para WAV |
| [src/components/StemSeparator.vue](src/components/StemSeparator.vue) | Interface de separação de stems |
| [src/workers/demucs.worker.js](src/workers/demucs.worker.js) | Processamento HTDemucs com ONNX Runtime Web |
| [src/router/index.js](src/router/index.js) | Rotas públicas e administrativas |
| [src/store/index.js](src/store/index.js) | Dados do catálogo, faixas e Shuffle |
| [public/audio/score/](public/audio/score/) | Samples MP3 da partitura |

### API e hospedagem

O catálogo usa `/api/v1/releases`, `/api/v1/artists`, `/api/v1/featurings` e `/api/v1/soundtracks`. O Shuffle também consulta `/api/v1/songs`. A API controla a autorização das operações administrativas. [Repositório do backend](https://github.com/guerrinharj/gpgc-api)

- Configure o fallback para `index.html` nas rotas do Vue Router e sirva os arquivos estáticos diretamente.
- A API e os arquivos de mídia remotos precisam permitir acesso do frontend via CORS para os fluxos que buscam e processam áudio.
- O build gera `public/demucs/` com o worker, os arquivos WASM e o modelo ONNX. Confira esses arquivos no artefato publicado. O modelo tem cerca de 166 MiB, e o worker tenta reutilizá-lo via Cache API.
- A separação de stems depende da memória e da capacidade de processamento do dispositivo. A captura de áudio e a preservação de afinação dependem das APIs disponíveis no navegador.
