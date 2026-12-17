# Como usar o Tostão

## 1. Instalar (uma vez)

Requisito: Node.js 22.13 ou mais novo (`node -v` para conferir).

```powershell
cd C:\Users\<voce>\Desktop\pessoal\tostao
npm ci
```

No Windows, se faltar Node ou as ferramentas de compilação do SQLite, rode `.\setup-windows.cmd`, que instala tudo.

## 2. Rodar

```powershell
npm run dev
```

Abra http://127.0.0.1:3000 no navegador. Para usar outra porta: `npm run dev -- --port 3456`.
Para parar, aperte `Ctrl+C` no terminal.

Versão mais rápida para o dia a dia (compila uma vez):

```powershell
npm run build
npm start
```

## 3. Primeiro uso

1. **Explorar sem cadastrar nada:** em **Contas**, ligue **Dados fictícios**. Todas as telas, inclusive Desempenho, ganham exemplos. Desligue para voltar aos seus dados, que ficam separados.
2. **Seus investimentos:** em **Investimentos → Adicionar posição**, cadastre cada aplicação (nome, instituição, tipo, saldo atual).
3. **Histórico para o Desempenho:** em **Desempenho → Saldo do mês**, registre o saldo do extrato no último dia de cada mês. Comece pelo mês mais antigo que você tiver; esse primeiro saldo é a abertura.
4. **Movimentos:** em **Desempenho → Movimento**, registre aportes, resgates, proventos e transferências depois da abertura.
5. Com dois meses fechados seguidos, aparecem TWR, % do CDI, IPCA, ganho, TIR, queda máxima, gráfico e ranking.

Dica: o mês corrente nunca entra na conta; ele só vale depois de encerrado.

## 4. Configurar (opcional)

Copie o modelo e edite:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

| Variável | Para que serve |
| --- | --- |
| `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET` | Importar contas e investimentos dos bancos pelo Meu Pluggy. Também dá para colar em **Contas → Pluggy**. |
| `NEXT_PUBLIC_LOGO_DEV_PUBLISHABLE_KEY` | Logos de bancos e lojas (chave `pk_` do logo.dev). |
| `INDICATORS_OFFLINE=true` | Não consultar CDI e IPCA no Banco Central. |
| `DATABASE_PATH` | Guardar o banco em outro lugar (por exemplo, numa pasta criptografada). |
| `ALLOW_LAN_ACCESS=true` | Abrir pelo celular na mesma rede, em `http://IP-DO-PC:3000`. Sem login: só em rede confiável. |

Reinicie o `npm run dev` depois de mudar o `.env.local`.

## 5. Seus dados

- Banco: `data/finances.sqlite`, só no seu computador. A pasta `data/` não vai para o Git.
- Backup: `npm run db:backup` (salva em `data/backups/`).
- O banco não é criptografado. Guarde a pasta num local protegido.

## 6. Comandos úteis

```powershell
npm test            # testes
npm run typecheck   # tipos
npm run lint        # lint
```
