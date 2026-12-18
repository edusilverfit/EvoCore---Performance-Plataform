# Mercado Pago — Checkout Pro via Orders API

O EvoCore usa o Checkout Pro via Orders API. Cada parcela pendente ou vencida pode receber um link de pagamento individual no portal do aluno. O estado financeiro só muda após a confirmação autenticada do Mercado Pago e a consulta server-to-server da order.

## Variáveis de ambiente

Configure no backend/Railway:

| Variável | Finalidade |
| --- | --- |
| `MERCADOPAGO_ACCESS_TOKEN` | Access Token privado da aplicação Mercado Pago. |
| `MERCADOPAGO_WEBHOOK_SECRET` | Assinatura secreta gerada na configuração de Webhooks da aplicação. |
| `PUBLIC_APP_URL` | URL HTTPS pública do EvoCore para retorno do Checkout Pro. Opcional quando `RAILWAY_PUBLIC_DOMAIN` está disponível. |

Use primeiro credenciais de teste. Não coloque o Access Token ou a assinatura secreta no frontend, em arquivos versionados ou em variáveis `VITE_*`.

Sem `MERCADOPAGO_ACCESS_TOKEN`, a API retorna `PAYMENT_PROVIDER_NOT_CONFIGURED` ao tentar criar um checkout. Sem `MERCADOPAGO_WEBHOOK_SECRET`, o endpoint de webhook retorna HTTP 503 e não processa notificações.

## Configuração do Webhook

Na aplicação do Mercado Pago:

1. Abra **Suas integrações → Webhooks → Configurar notificações**.
2. Configure a URL HTTPS para o ambiente de teste e, separadamente, para produção.
3. Selecione o evento **Order (Mercado Pago)**.
4. Salve e copie a assinatura secreta para `MERCADOPAGO_WEBHOOK_SECRET` no ambiente correspondente.
5. Use a opção de simulação de notificação para validar a entrega.

URL da API de produção do EvoCore:

```text
https://evocore.up.railway.app/api/payments/mercado-pago/webhook
```

O webhook precisa enviar `data.id` como query parameter, além dos headers `x-signature` e `x-request-id`. O backend valida a assinatura HMAC-SHA256 e consulta a order na API do Mercado Pago antes de atualizar qualquer cobrança. A validação não impõe uma janela artificial de expiração à assinatura, permitindo retries legítimos do Mercado Pago; eventos já processados são deduplicados pelo identificador persistido no PostgreSQL.

## Fluxo implementado

1. O aluno autenticado solicita o checkout de uma cobrança própria.
2. O backend trava a linha da cobrança e cria uma tentativa com chave de idempotência persistida.
3. A API cria a order em `POST /v1/orders` e retorna `checkout_url`.
4. O portal mostra o botão **Pagar com Mercado Pago**.
5. O Mercado Pago notifica o EvoCore quando a order muda.
6. O backend valida a assinatura, consulta `GET /v1/orders/{id}`, confere referência externa, valor e moeda, e então reconcilia o pagamento.
7. Notificações repetidas são deduplicadas no PostgreSQL. Apenas uma order com status `processed` e detalhe `accredited` confirma a cobrança como paga. Orders reembolsadas atualizam o status para `REFUNDED`. Ao cancelar uma cobrança ou matrícula, o EvoCore também consulta e cancela primeiro os checkouts remotos ainda abertos. Se o Mercado Pago já estiver processando ou tiver concluído a cobrança, o cancelamento local é bloqueado para evitar divergência. Uma aprovação que chegar depois de um cancelamento local gera um evento de auditoria para conciliação manual.

O retorno do navegador ao EvoCore nunca é usado como prova de pagamento.

## Teste antes de produção

- Use uma aplicação e Access Token de teste do Mercado Pago.
- Configure a URL de teste de Webhooks e a assinatura correspondente.
- Faça login com uma conta de aluno de teste.
- No portal, gere o link de uma parcela pendente e conclua o Checkout Pro com uma conta compradora de teste.
- Confirme no monitor de Webhooks que o evento **Order (Mercado Pago)** foi entregue com HTTP 200.
- Confirme no portal e no histórico financeiro que a parcela passou para **Pago**.
- Só depois troque o Access Token e a assinatura pelas credenciais de produção.

A criação de links é independente da configuração de credenciais, mas pagamentos reais não podem ser processados até que as credenciais de produção e o webhook de produção estejam configurados no Railway.
