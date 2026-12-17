<div align="center">

<img src="docs/logo.png" width="96" alt="Logo do Tostão: moeda em pixel art com um T" />

# Tostão

**Finanças pessoais e desempenho de investimentos, no seu computador.**

Gastos, cartões, metas e uma análise séria da carteira: quanto ela rendeu de verdade,
se bateu o CDI e a inflação, qual foi a maior queda e qual aplicação foi melhor.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-111111?logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![SQLite](https://img.shields.io/badge/SQLite-local-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org)
[![Electron](https://img.shields.io/badge/Desktop-Electron-47848F?logo=electron&logoColor=white)](https://www.electronjs.org)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-22c55e)](LICENSE)

[Recursos](#recursos) · [Desempenho](#desempenho-dos-investimentos) · [Como rodar](#como-rodar) · [Arquitetura](#arquitetura) · [Créditos](#créditos)

<br />

<img src="docs/screenshots/visao-geral.png" alt="Visão geral do Tostão com gastos por categoria, investimentos e cartões" width="100%" />

</div>

## Por que o Tostão

A maioria dos apps de finanças mostra para onde o dinheiro foi, mas não diz se os investimentos estão rendendo bem. Outros calculam rentabilidade, mas ignoram o dia a dia. O Tostão junta as duas coisas num app só, que roda **local**: os dados ficam num arquivo SQLite no seu computador, sem conta, sem nuvem e sem anúncio.

- 🔒 **Local e privado:** banco SQLite na sua máquina. Nada é enviado para servidores do projeto.
- 📈 **Rentabilidade de verdade:** TWR, TIR, comparação com CDI e IPCA, queda máxima e volatilidade.
- 🏦 **Open Finance opcional:** importa contas e investimentos dos bancos pelo Meu Pluggy, ou funciona só com lançamentos manuais.
- 💬 **Assistente Lia:** responde sobre seus gastos, saldos e metas e navega pelo app.
- 🌓 **Interface cuidada:** tema claro e escuro, ocultação de valores e 100% em português.

## Recursos

<table>
<tr>
<td width="50%" valign="top">

### Dia a dia

- Dashboard com quanto ainda dá para gastar no mês
- Lançamentos, categorias e regras automáticas
- Recorrentes, parcelados e faturas de cartão
- Planejamento mensal com teto de gastos
- Metas com prazo e acompanhamento

</td>
<td width="50%" valign="top">

### Investimentos

- Saldos mensais, aportes, resgates e proventos
- TWR mensal e acumulada em frações exatas
- TIR anualizada com verificação de taxa única
- CDI e IPCA do Banco Central, % do CDI e retorno real
- Queda máxima, volatilidade e ranking das aplicações

</td>
</tr>
</table>

## Desempenho dos investimentos

<img src="docs/screenshots/desempenho.png" alt="Tela Desempenho com rentabilidade, CDI, IPCA, ganho, queda máxima e gráfico de evolução" width="100%" />

A tela **Desempenho** responde a pergunta que importa: *minha carteira rendeu mais que o CDI?*

| Métrica | O que mostra |
| --- | --- |
| **TWR** | Rentabilidade da carteira sem a distorção de aportes e resgates. Calculada em frações exatas (BigInt), sem arredondar antes da exibição. |
| **TIR (XIRR)** | Taxa anual do seu dinheiro, considerando quando cada real entrou e saiu. Só aparece quando a taxa é única. |
| **CDI e IPCA** | Séries mensais oficiais do Banco Central (SGS 4391 e 433), com % do CDI, diferença em p.p. e retorno real. |
| **Risco** | Queda máxima desde o pico e volatilidade mensal e anualizada. |
| **Ranking** | Aplicações ordenadas por TWR, só entre as que têm todos os meses. |

O motor é honesto com os dados: **lacunas nunca são preenchidas**. Se falta o saldo de um mês, a tela diz exatamente o que falta em vez de inventar um número. Os índices só usam meses encerrados.

<details>
<summary><b>Como registrar o histórico</b></summary>

1. Cadastre a aplicação em **Investimentos** (ou importe pela Pluggy).
2. Em **Desempenho → Saldo do mês**, registre o saldo do extrato no **último dia de cada mês**. O primeiro saldo é a abertura e já inclui os aportes anteriores.
3. Registre aportes, resgates e proventos em **Desempenho → Movimento**. Eles entram no ganho e na TIR. Um mês com movimento fica sem TWR, pois a TWR exata exige o saldo antes e depois de cada fluxo.
4. Com dois fechamentos seguidos, aparecem a rentabilidade, o gráfico e o ranking.

Para consultar os índices, saem da máquina apenas os códigos das séries e um intervalo de datas, nunca os dados da carteira. Use `INDICATORS_OFFLINE=true` para desligar.

</details>

## Mais telas

<table>
<tr>
<td width="50%"><img src="docs/screenshots/lia.png" alt="Assistente Lia respondendo qual foi o maior gasto do mês" /><p align="center"><b>Lia</b>, a assistente do app</p></td>
<td width="50%"><img src="docs/screenshots/metas.png" alt="Tela de metas com progresso" /><p align="center"><b>Metas</b> com prazo e progresso</p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/investimentos.png" alt="Tela de investimentos com posições" /><p align="center"><b>Investimentos</b> e posições</p></td>
<td width="50%"><img src="docs/screenshots/desempenho-claro.png" alt="Tela de desempenho no tema claro" /><p align="center"><b>Tema claro</b></p></td>
</tr>
</table>

## Como rodar

**Requisito:** [Node.js](https://nodejs.org) 22.13 ou mais novo.

```bash
git clone https://github.com/Lkzam/tostao.git
cd tostao
npm ci
npm run dev
```

Abra **http://127.0.0.1:3000**. Para conhecer o app sem cadastrar nada, vá em **Contas** e ligue **Dados fictícios**.

No Windows, se faltar o Node ou as ferramentas para compilar o SQLite, rode `.\setup-windows.cmd`. No macOS, `./setup-macos.sh`.

📖 Guia completo de uso e configuração: **[docs/como-usar.md](docs/como-usar.md)**

<details>
<summary><b>Configuração opcional (Pluggy, logos, rede local)</b></summary>

**Meu Pluggy (opcional):** a Clara funciona com lançamentos manuais e com dados fictícios. Em Contas, o botão Pluggy abre o passo a passo. No endereço local (`127.0.0.1`), a mesma tela aceita o Client ID e o Client Secret, confere com a Pluggy e grava `data/pluggy-credentials.json` só neste computador.

Também dá para usar o `.env.local`, copiado de `.env.example`:

```dotenv
PLUGGY_CLIENT_ID=seu_client_id
PLUGGY_CLIENT_SECRET=seu_client_secret
```

O arquivo colado na tela vale na frente do `.env.local`. Com acesso pela rede (`ALLOW_LAN_ACCESS`) ou preview público, a tela não grava credencial: use o `.env.local` na máquina que roda o servidor.

O Client ID e o Client Secret saem de [dashboard.pluggy.ai](https://dashboard.pluggy.ai/), depois de conectar os bancos em [meu.pluggy.ai](https://meu.pluggy.ai/). O guia oficial está em [Uso pessoal com Meu Pluggy](https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use) e em [onde clicar no Dashboard](https://docs.pluggy.ai/pt/docs/guides/dashboard-connectors). O itemId é outro dado: fica em Demo, Itens conectados, e entra em Adicionar conexão. Não é o Client Secret.

**Logo.dev (logos de instituições):** Adicione em `.env.local`:

```dotenv
NEXT_PUBLIC_LOGO_DEV_PUBLISHABLE_KEY=pk_sua_chave_publicavel
```

Obtenha a chave em [logo.dev/dashboard/api-keys](https://www.logo.dev/dashboard/api-keys). Reinicie `npm run dev` após adicionar.

**Acesso pela rede local:** Em `.env.local`:

```dotenv
ALLOW_LAN_ACCESS=true
```

Reinicie e acesse por `http://IP-DO-COMPUTADOR:3000` de outro dispositivo na sua rede. Use apenas em rede confiável (sem login).

Para os índices do Banco Central:

```dotenv
INDICATORS_OFFLINE=true   # não consultar CDI e IPCA
```

</details>

<details>
<summary><b>Aplicativo desktop (Windows, macOS e Linux)</b></summary>

A janela Electron abre o mesmo servidor Next em `127.0.0.1`. O `npm run dev`, o `npm run build` e o deploy web continuam iguais.

#### Baixar

Os instaladores da tag `desktop-vX.Y.Z` ficam na [última release](https://github.com/Lkzam/tostao/releases/latest).

- Windows: instalador NSIS e executável portátil
- macOS Apple Silicon (arm64): dmg e zip
- macOS Intel (x64): dmg e zip

Os arquivos saem sem assinatura de código.

No macOS, o Gatekeeper pede confirmação na primeira abertura. Abra o dmg, arraste `Tostão` para Aplicativos, clique com o botão direito no app e escolha Abrir. Se o sistema ainda recusar, no Terminal:

```bash
xattr -cr "/Applications/Tostão.app"
```

#### Desenvolvimento

Na primeira vez:

```bash
npm run desktop:install
npm run desktop:dev
```

A janela usa o servidor de desenvolvimento e o banco `data/finances.sqlite`. A porta padrão é `3210`. Outra porta: `CLARA_DESKTOP_PORT=3300 npm run desktop:dev`.

#### Build local

Windows, na própria máquina. O NSIS e o portátil saem em `desktop/release/`. Se o prebuild do `better-sqlite3` não carregar no Electron, o script recompila o módulo nessa plataforma.

```powershell
npm run desktop:dist:win
```

macOS, num Mac. O comando gera dmg e zip para arm64 e x64 em `desktop/release/`. O pacote inclui os prebuilds `darwin-arm64` e `darwin-x64`. O app carrega o arquivo da arquitetura em que abre. Sem certificado da Apple, o build usa `identity` nulo e `CSC_IDENTITY_AUTO_DISCOVERY=false`, e segue sem notarização.

```bash
npm run desktop:dist:mac
```

No Linux, a pasta descompactada fica em `desktop/release/linux-unpacked/`:

```bash
npm run desktop:dist:linux
```

No app instalado, o banco fica em `Tostão/finances.sqlite` na pasta de dados do usuário. O `npm run desktop:start`, a partir do código, usa o `data/finances.sqlite` do repositório.

A Pluggy é opcional. Em Contas, o botão Pluggy explica os passos e aceita o Client ID e o Client Secret. O app confere com `POST https://api.pluggy.ai/auth` e guarda o resultado no cofre do sistema (Electron safeStorage), no arquivo `pluggy-credentials.bin` da pasta de dados do usuário. Se o sistema não tiver cofre, o mesmo arquivo fica só com permissão do usuário. O segredo não vai para o renderizador de novo e não sai da máquina, fora a chamada direta à API da Pluggy.

O `.env.local` continua valendo como reserva, na pasta de dados do usuário ou ao lado do executável. Credencial colada no app passa na frente dele. Apagar no app volta a usar o `.env.local`, se ele existir. Logo.dev, para logos, continua nesse arquivo.

#### Publicar uma release

Crie e envie a tag. O workflow Desktop gera o Windows e o macOS e publica os artefatos na mesma release. A versão dentro do app passa a ser o `X.Y.Z` da tag.

```bash
git tag desktop-v0.2.0
git push origin desktop-v0.2.0
```

O app instalado, no Windows e no macOS, avisa quando existe uma tag estável mais nova e abre a página da release no navegador. A instalação fica manual.

Fora do desktop:

- Webhook do Pluggy precisa de URL pública. A sincronização manual na interface continua, se as credenciais estiverem no ambiente.
- Voz neural (XTTS) não sobe com a janela. Use `npm run dev:voice` no modo web. O microfone da janela fica liberado para a gravação do navegador.

</details>

<details>
<summary><b>Comandos úteis</b></summary>

```bash
npm run dev          # desenvolvimento
npm run build        # compila para produção
npm start            # roda a versão compilada
npm run db:backup    # backup do banco SQLite
npm test             # testes unitários
npm run test:e2e     # testes end-to-end (Chrome)
npm run typecheck    # tipos
npm run lint         # lint
```

</details>

## Arquitetura

```mermaid
flowchart LR
  UI["Interface<br/>Next.js + React"] --> API["Rotas de API<br/>Next.js"]
  API --> DB[("SQLite local<br/>data/finances.sqlite")]
  API --> ENG["Motor de desempenho<br/>TWR · TIR · risco"]
  ENG --> BCB["Banco Central<br/>CDI e IPCA"]
  API -. opcional .-> PLG["Meu Pluggy<br/>Open Finance"]
```

O motor de desempenho fica em [`src/lib/performance/`](src/lib/performance) e não depende da interface nem do banco, o que facilita testar:

| Arquivo | Responsabilidade |
| --- | --- |
| `rational.ts` | Fração exata com BigInt |
| `model.ts` | Aplicações, saldos e movimentos, com regras de abertura e corte |
| `period.ts` | Resultado do período e TWR |
| `xirr.ts` | TIR com isolamento de raízes e verificação de unicidade |
| `indicators.ts` | Leitura e validação das séries do Banco Central |
| `benchmarks.ts` | Comparação com CDI e IPCA |
| `risk.ts` | Queda máxima, volatilidade e ranking |
| `report.ts` | Relatório da tela e exemplo fictício |
| `store.ts` | Ponte com o SQLite e cache dos índices |

Os casos de teste vieram da suíte original em Python, incluindo a referência de TIR da documentação do Excel, e dão os mesmos resultados em TypeScript.

**Stack:** Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · Motion · better-sqlite3 · Zod · Electron · Playwright

## Dados e privacidade

- Banco SQLite em `data/finances.sqlite` (ou no caminho de `DATABASE_PATH`). A pasta `data/` não vai para o Git.
- Dados pessoais e dados fictícios ficam separados.
- Backups em `data/backups/` com `npm run db:backup`.
- Hooks de pre-commit bloqueiam a publicação acidental de dados privados.
- O banco não é criptografado: guarde-o num local protegido.
- As credenciais da Pluggy ficam só no computador e são enviadas apenas para a API da Pluggy.

## Créditos

O Tostão nasceu da junção de dois projetos open source:

- **[Clara Finance](https://github.com/cesaroeduardo/clara-finance)**, de [Eduardo de Cesaro](https://x.com/cesaroeduardo), sob licença MIT. É a base do app: interface, banco local, integração com a Pluggy, metas, recorrentes e a assistente, que lá se chama Clara e aqui virou a Lia. Se a Clara for útil pra você, considere [pagar um café para o autor](https://buymeacoffee.com/reidophotoshops).
- **[Carteira-Local](https://github.com/LfcmAcc/Carteira-Local)**, de [LfcmAcc](https://github.com/LfcmAcc). O motor de desempenho (TWR, TIR, CDI e IPCA, queda máxima, volatilidade e ranking) foi portado de Python para TypeScript, com as mesmas regras e os mesmos casos de teste.

Componentes de interface derivados da [TuffUI](https://tuffui.com) (MIT) e do [UI SDK](docs/licenses/ui-sdk-Apache-2.0.txt) (Apache 2.0).

## Licença

[MIT](LICENSE)
