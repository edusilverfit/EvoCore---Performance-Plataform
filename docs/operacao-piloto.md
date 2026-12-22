# Operação do piloto EvoCore

## Verificação manual de disponibilidade

Na raiz do projeto, execute

```powershell
& .\scripts\check-availability.ps1
```

O comando consulta o frontend e a rota de saúde da API. Cada linha contém horário UTC, status e duração em milissegundos. O código de saída é 1 quando alguma consulta falha.

Para usar outros endereços, informe `-FrontendUrl` e `-ApiHealthUrl`. O endereço padrão do frontend aponta para uma publicação específica e deve ser atualizado quando necessário. A verificação manual não configura monitoramento contínuo.

## Antes de abrir o piloto

1. Registrar a versão do frontend e do backend que será apresentada.
2. Confirmar que o ambiente de demonstração responde e que a academia de exemplo aparece.
3. Verificar os fluxos do [guia de piloto](guia-piloto-comercial.md).
4. Confirmar a disponibilidade dos serviços externos incluídos na demonstração.
5. Definir quem acompanha a aplicação durante o horário combinado.

## Atendimento

Ao receber um relato, registrar horário, versão, página, ação realizada e resultado observado. Evitar incluir dados pessoais nos relatos. Informar ao responsável da academia quando houver uma atualização.

| Prioridade | Exemplo | Encaminhamento |
| --- | --- | --- |
| Alta | Academia não consegue usar a aplicação | Interromper o piloto e acionar o responsável técnico |
| Média | Um fluxo de produto falha com alternativa disponível | Registrar a alternativa e acompanhar a correção |
| Baixa | Texto ou apresentação visual confusa | Incluir na lista de melhorias |

## Acompanhamento

- Registrar os fluxos concluídos e as dificuldades relatadas.
- Repetir os cenários afetados após uma correção.
- Decidir com a academia se o piloto continua e registrar a decisão.
- Ao encerrar, consolidar o aceite e as pendências no roteiro comercial.

## Registro de versão

| Campo | Valor |
| --- | --- |
| Versão frontend | A preencher |
| Versão backend | A preencher |
| Data da demonstração | A preencher |
| Responsável técnico | A preencher |
| Responsável da academia | A preencher |
| Resultado | Pendente |
