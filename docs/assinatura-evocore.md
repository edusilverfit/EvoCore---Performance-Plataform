# Assinatura EvoCore

As faturas da plataforma são separadas das mensalidades dos alunos. O administrador da academia consulta **Assinatura EvoCore**, escolhe crédito, débito ou Pix e utiliza os dados informados pelo responsável pelo EvoCore.

## Emissão manual

No diretório `evocore-backend`, com o banco do ambiente desejado configurado, execute:

```powershell
npm.cmd run platform:invoice -- list
npm.cmd run platform:invoice -- issue --gym ID_DA_ACADEMIA --period 2026-12 --amount 199.90 --due 2026-12-25 --pix CHAVE_PIX --credit https://exemplo.com/link-credito --debit https://exemplo.com/link-debito
```

Substitua todos os valores de exemplo pelos dados reais. Informe ao menos uma chave Pix ou um link de pagamento. Os links devem corresponder ao valor e à fatura emitida. Uma academia pode ter uma fatura por período.

O emissor também aceita `PLATFORM_MONTHLY_PRICE` e `PLATFORM_PIX_KEY` no ambiente. Quando `--amount` e `--pix` são omitidos, utiliza esses valores.

O vencimento padrão é o dia 10 do período informado. A variável `PLATFORM_DUE_DAY` permite alterar o dia padrão entre 1 e 28. Use `--due` para informar um vencimento específico.

Para exibir o QR Pix estático na fatura, configure `PLATFORM_PIX_NAME` com o nome do recebedor e `PLATFORM_PIX_CITY` com a cidade do recebedor. A fatura deve conter a chave Pix. Confira o nome apresentado pelo banco antes de pagar.

Após conferir o recebimento na instituição financeira, registre a confirmação:

```powershell
npm.cmd run platform:invoice -- confirm --id ID_DA_FATURA
```

## Limites atuais

O processo é manual. A emissão mensal e a confirmação exigem ação do responsável. O sistema não processa cartões, não gera cobranças bancárias, não verifica recebimentos automaticamente e não bloqueia academias por atraso. A chave Pix e os links devem ser fornecidos pelo titular do EvoCore.
