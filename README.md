# 📚 Estante — diário de leitura pessoal

App web (mobile-first) para registrar seus livros: o que já leu, o que está lendo, a fila do
próximo livro, onde você parou, quantas páginas já leu e estatísticas da sua leitura.

## Stack

| Camada    | Tecnologia                          |
| --------- | ----------------------------------- |
| Frontend  | React 19 + Vite (CSS próprio, mobile-first) |
| Backend   | Express (API REST)                  |
| Banco     | SQLite via `node:sqlite` (módulo embutido do Node — arquivo único, zero config) |

## Rodando em desenvolvimento

Pré-requisito: Node.js 24+ (o banco usa o `node:sqlite`, embutido no Node — sem dependência nativa).

```bash
# 1. instala as dependências dos dois pacotes
npm run install:all

# 2. terminal 1 — API (porta 3600)
npm run dev:server

# 3. terminal 2 — frontend (porta 4321, com proxy para a API)
npm run dev:client
```

Abra <http://localhost:4321>.

> Estante vazia? Na tela inicial ou na Estante, clique em **"Carregar exemplos"** para ver o app
> populado com livros de demonstração.

## Build de produção

```bash
npm run build      # gera client/dist
npm run start      # serve a API; em produção você pode servir client/dist com qualquer host estático
```

## Executável (Estante.exe)

Gera um `.exe` único (Node SEA + frontend embutido) que roda **sem Node instalado** na máquina:

```bash
npm run build:exe      # gera release/Estante.exe (~90 MB)
```

Execute o `release/Estante.exe`: ele sobe API + interface numa porta só (4321, ou a primeira
livre a partir dela), abre o navegador sozinho e guarda os dados numa pasta `estante-data` ao
lado do executável (ou em `%APPDATA%\Estante`).

O build também gera dois scripts ao lado do exe:

- **`Estante - iniciar.vbs`** — o atalho do dia a dia: sobe o app **em segundo plano, sem
  janela de console**, e abre o navegador. O exe é *single instance*: cliques repetidos só
  reabrem o navegador na porta em que o app já está (nunca duplicam processo/porta)
- **`Estante - parar.vbs`** — encerra o processo

O `LEIA-ME.txt` do release explica tudo, incluindo como ligar o app sozinho no logon
(atalho na pasta `shell:startup`).

> A assinatura digital do `node.exe` original é invalidada pela injeção do bundle — o Windows
> (SmartScreen/Defender) pode avisar na primeira execução. É esperado e inofensivo.

### Instalador (recomendado)

`npm run build:installer` gera `release/Estante-Instalador.exe` (~136 MB, arquivo único —
o app viaja embutido, gzip+base64). Um clique e ele: fecha o app, grava tudo em
`%LOCALAPPDATA%\Programs\Estante`, migra dados de uma instalação/portátil anterior,
cria os atalhos (área de trabalho, inicialização e Menu Iniciar), pede permissão de
admin para liberar o firewall (UAC) e abre o app no navegador.

- **Rodar de novo = atualizar**: os arquivos são substituídos e a `estante-data` é preservada
- **Desinstalar**: Menu Iniciar → Estante → Desinstalar Estante (pergunta se mantém os dados)
- A pasta `release/` continua existindo como versão portátil, mas o caminho recomendado
  é o instalador (atalhos e inicialização apontam para a instalação)

### Acesso pela rede local (celular, outro PC)

O app escuta em **todas as interfaces** (o exe faz bind curinga; no dev o Vite usa
`server.host: true`): na mesma rede, outros aparelhos abrem `http://IP-DESTE-PC:4321`
(o IP aparece no console do servidor e no `ipconfig`). A regra de firewall (entrada
para o `Estante.exe` — cobre qualquer porta da escada 4321+) é **criada pelo
instalador**, num único pedido de permissão — a interação com quem não é de TI é
apenas executar. O exe ainda confere a regra a cada boot e a cria silenciosamente
se estiver elevado; se faltar sem elevar, a página **Acesso móvel** mostra um card
com botão de um toque ("Autorizar acesso do celular") que pede a autorização ao
Windows — sem nenhum passo manual em `.bat`/terminal.
Redes corporativas com *client isolation* podem impedir aparelhos de se enxergarem —
nesse caso o teste é feito aparelho a aparelho.

## Hospedagem na nuvem (Vercel + Render + Turso)

O app também roda online, dividido em três serviços gratuitos:

- **Frontend (Vercel)** — o build estático de `client/` (React/Vite);
- **API (Render)** — o servidor Express, definido pelo `render.yaml` na raiz;
- **Banco (Turso)** — SQLite (libSQL) hospedado. O disco do container do
  Render é efêmero, então o banco (e as capas) não podem morar nele.

O servidor decide o modo pela variável `TURSO_URL`: definida, usa o Turso
(capas na tabela `covers`); sem ela, usa o SQLite local (exe e dev). O código
das rotas é o mesmo nos dois modos (API assíncrona).

### Passo a passo

1. **Turso (banco)** — conta no [turso.tech](https://turso.tech) → crie um
   database (ex.: `estante`) → copie a URL `libsql://...` e um token de
   acesso. Pela CLI: `turso db create estante` e
   `turso db tokens create estante`.
2. **Render (API)** — conta no [render.com](https://render.com) → *New →
   Blueprint* → escolha este repositório (o `render.yaml` já está lá) →
   preencha as variáveis `TURSO_URL` e `TURSO_AUTH_TOKEN`. A API sai em
   `https://<nome>.onrender.com`. No plano free o serviço dorme após 15
   minutos sem acesso — o primeiro clique depois disso demora alguns segundos.
3. **Vercel (frontend)** — conta no [vercel.com](https://vercel.com) → *New
   Project* → escolha este repositório → **Root Directory: `client`** (o
   framework Vite é detectado sozinho) → variável de ambiente `VITE_API_BASE`
   com a URL da API do passo 2 (ex.: `https://estante-api.onrender.com`) →
   deploy. O roteamento de SPA já está em `client/vercel.json`.

O frontend passa a chamar a API via `VITE_API_BASE` (todo caminho de `api.js`
e as imagens de capa são prefixados). A página **Acesso móvel**, em modo
hospedado, mostra a URL pública do app — o QR code funciona de qualquer
lugar, não só na rede local.

### Login e contas (na versão hospedada)

Na nuvem, cada pessoa entra com a própria conta — livros, coleções,
estatísticas e perfil são isolados por usuário (`user_id` em todas as
tabelas; recurso de outra conta responde 404, como se não existisse). No
**exe não existe login**: é o app pessoal offline, dados do "dono único".

- **Cadastro livre** — em `/cadastrar`: usuário (5 a 30 caracteres, sem
  diferenciar maiúsculas — "Filipe" e "filipe" são a mesma conta), e-mail e
  senha (mínimo 8, com letras e números). A senha vira hash scrypt com salt
  (nunca em texto puro).
- **Sessão** — token JWT (HS256, expira em 30 dias) enviado em
  `Authorization: Bearer …`; o segredo fica na tabela `settings` (sobrevive
  ao restart do container no Render).
- **Super admin** — no painel do Render (Environment), defina
  `ESTANTE_ADMIN_USER` (5+ caracteres), `ESTANTE_ADMIN_PASSWORD` (8+, letras
  e números) e opcionalmente `ESTANTE_ADMIN_EMAIL`. Na próxima subida a conta
  é criada — ou a senha é sincronizada (o ambiente é a fonte da verdade:
  trocar a variável e reiniciar recupera o acesso). No app, a coroa leva à
  página **Administração**: lista as contas, redefine senhas e apaga contas
  (com todos os dados).
- **Proteções** — freio de força bruta no login e no cadastro (excesso de
  tentativas → 429 por alguns minutos, por IP), mensagem genérica no login
  (não revela se o usuário existe), comparação de senha em tempo constante,
  unicidade de usuário case-insensitive (índice único em `LOWER(username)`)
  e validação de todo input no servidor.
- **Zerar o banco da nuvem** — `node scripts/reset-cloud.mjs` (com
  `TURSO_URL` e `TURSO_AUTH_TOKEN` no ambiente; pede confirmação digitada).

### Levar os dados locais para a nuvem (opcional)

```bash
# com TURSO_URL e TURSO_AUTH_TOKEN no ambiente:
node scripts/migrate-cloud.mjs "C:\Users\voce\AppData\Local\Programs\Estante\estante-data"
```

O script lê o SQLite local (livros, sessões, coleções, configurações) e as
capas da pasta `covers`, e grava tudo no Turso. Ele recusa rodar contra um
banco remoto já populado — a menos de `--force`.

## Testes

```bash
npm test          # suíte E2E da API (servidor em porta efêmera, banco isolado em pasta temporária)
npm run test:exe  # valida o release/Estante.exe (rode build:exe antes)
```

A suíte E2E usa um banco temporário (`ESTANTE_DATA_DIR`) — nunca toca nos seus dados reais.

## Performance

Otimizações aplicadas ao app:

- **Fontes auto-hospedadas** — Fraunces + Inter viajam embutidas como woff2 (subset latin,
  ~113 kB): zero requisições externas, o app (inclusive o `.exe`) funciona **100% offline**.
  Para regenerar: `node scripts/fetch-fonts.mjs`
- **Cache de assets** — bundles com hash no nome saem com `immutable` (1 ano); vendors
  separados em chunks próprios (react/motion/router), então atualizações do app invalidam
  só o código que mudou
- **Capas com hash de conteúdo** — `cover-<id>-<hash>.<ext>`: reenviar a mesma imagem mantém
  a URL (cache continua válido); imagem nova gera URL nova (invalidação imediata, sem esperar
  expirar cache). Capas também carregam com `loading="lazy"`
- **Zero flash de cor** — tema e paleta são aplicados antes da primeira paint (script inline
  no `index.html` lê as chaves do `localStorage`)
- **Servidor enxuto** — sem `x-powered-by`; estáticos de capas sem varredura de extensões/índice

## Funcionalidades

- **Registrar livros** — título, autor, número de páginas, situação, notas e **foto de capa**
  (upload no formulário ou no editor; a imagem é redimensionada no navegador e servida em
  `/covers`; sem foto, o livro ganha uma capa em gradiente com cor à sua escolha)
- **Sete seções de leitura** —
  - **Início** — continuação de onde parou, semana e fila
  - **Meu ano** — meta anual de livros (editável), gráficos mês a mês e destaques do ano
  - **Lendo agora** — livros em andamento com progresso e atualização rápida
  - **Minha estante** — hub da coleção: leitura atual, números, coleções e fila
  - **Coleções** — grupos temáticos (com cor) para organizar os livros
  - **Minha lista** — fila de leitura "Quero ler" com reordenação (cima/baixo)
  - **Todos os livros** — grade completa com busca e filtros por situação
  - **Perfil** — foto, seu nome, nome do app e configurações da citação do dia
- **Estante em cards** — grade de cards com capa grande, status e progresso
- **Onde parei** — progresso por livro com slider, botões rápidos (+5/+10/+25) e "Continuar"
- **Estatísticas** — páginas por dia (14 dias), livros concluídos por mês, sequência de leitura,
  média de páginas, livro mais longo e mais
- **Acesso móvel** — página com o endereço pronto (calculado pelo servidor via
  `/api/network`) para abrir a estante no celular/tablet na mesma rede: **QR code
  para escanear**, botão de copiar, passo a passo de firewall e endereços alternativos
- **Conclusão automática** — ao chegar na última página, o livro é marcado como lido 🎉
- **Reler do início** — reabre um livro concluído zerando o progresso
- Design mobile-first: bottom nav no celular (com menu "Mais") e sidebar no desktop
- **Modo claro e escuro** — acompanha a preferência do sistema, com toggle manual
  (rodapé da sidebar no desktop, botão flutuante no celular); a escolha fica salva
- **Citação do dia** — uma frase por dia na tela inicial, girando entre 33 citações
  (escolha determinista); dá para **esconder** e escolher o tom: sobre leitura,
  motivacionais, emotivas ou sabedoria
- **Perfil** — foto (redimensionada no navegador), seu nome (aparece na saudação da
  tela inicial), o **nome do app** (logo da navegação e título da aba) e **3 paletas
  de cores**: Rosê (feminina, rosa pastel/lavanda/dourado), Neutra (masculina,
  azul-aço/grafite/bronze) e Sálvia (equilibrada, verde-sálvia/oliva/terracota) —
  cada uma funciona no claro e no escuro

## API

| Método | Rota                    | Descrição                                |
| ------ | ----------------------- | ---------------------------------------- |
| GET    | `/api/books`            | Lista livros (`?status=&q=`)             |
| POST   | `/api/books`            | Cria livro                               |
| GET    | `/api/books/:id`        | Detalhe do livro                         |
| PATCH  | `/api/books/:id`        | Edita livro (inclui mudança de status)   |
| DELETE | `/api/books/:id`        | Remove livro e histórico                 |
| POST   | `/api/books/:id/progress` | Atualiza página atual `{current_page}` |
| POST   | `/api/books/:id/cover`  | Envia/remove capa `{image: dataURL \| null}` |
| POST   | `/api/books/reorder`    | Reordena a fila `{ids: [...]}`           |
| GET    | `/api/stats`            | Estatísticas agregadas                   |
| GET    | `/api/stats/year`       | Resumo do ano (meta, meses, destaques)   |
| PUT    | `/api/stats/year/goal`  | Define a meta anual `{goal}`             |
| GET    | `/api/collections`      | Lista coleções (com contagem de livros)   |
| POST   | `/api/collections`      | Cria coleção `{name, color}`             |
| GET    | `/api/collections/:id`  | Coleção com os livros                     |
| PATCH  | `/api/collections/:id`  | Edita nome/cor                            |
| DELETE | `/api/collections/:id`  | Exclui coleção (livros permanecem)       |
| POST   | `/api/collections/:id/books/:bookId` | Adiciona livro à coleção |
| DELETE | `/api/collections/:id/books/:bookId` | Remove livro da coleção |
| POST   | `/api/seed`             | Carrega dados de exemplo (estante vazia) |
| GET    | `/api/profile`          | Perfil + configurações (nome, foto, nome do app, citação) |
| PATCH  | `/api/profile`          | Atualiza perfil/configurações (envio parcial) |
| GET    | `/api/auth/config`      | Se o login está ativo (exe: não; nuvem: sim) |
| POST   | `/api/auth/register`    | Cria conta `{username, email, password}` |
| POST   | `/api/auth/login`       | Entra `{username (ou e-mail), password}` → JWT |
| GET    | `/api/auth/me`          | Conta atual (exige token)             |
| GET    | `/api/admin/users`      | (admin) Lista contas com contagens    |
| PATCH  | `/api/admin/users/:id`  | (admin) Redefine senha `{password}`   |
| DELETE | `/api/admin/users/:id`  | (admin) Apaga conta e todos os dados  |

## Estrutura

```
├── client/          # React + Vite
│   └── src/
│       ├── components/   # Layout, Sheet, BookForm, BookCard, ProgressSheet, BarChart…
│       ├── pages/        # Home, Shelf, MyYear, ReadingNow, Collections, MyList,
│       │                 # AllBooks, BookDetail, Stats, Profile
│       ├── ProfileContext.jsx # perfil/configurações compartilhados (nome, app, citação)
│       ├── AuthContext.jsx    # login/sessão/JWT (só na versão hospedada)
│       ├── quotes.js     # 33 citações por categoria + rotação do dia
│       ├── fonts.css     # @font-face auto-hospedado (gerado por fetch-fonts.mjs)
│       ├── fonts/        # woff2 latin (Fraunces + Inter) — funciona offline
│       └── styles.css    # design system (tokens, paletas, mobile-first, claro/escuro)
├── server/          # Express + SQLite (node:sqlite)
│   ├── src/routes/       # books, stats, collections, profile, auth, admin, network
│   ├── src/db.js         # schema (users, books, sessions, collections, settings…)
│   ├── src/auth.js       # JWT HS256 + scrypt + freio brute force + boot do admin
│   ├── src/seed.js       # dados de exemplo
│   └── data/             # estante.db (criado em runtime, fora do git)
├── standalone/      # runtime do Estante.exe (entry + assets embutidos)
├── scripts/         # build-exe, test-e2e, test-exe, fetch-fonts, migrate-cloud, reset-cloud
└── release/         # Estante.exe gerado (fora do git)
```