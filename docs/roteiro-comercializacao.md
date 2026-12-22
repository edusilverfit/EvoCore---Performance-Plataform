# Roteiro de comercialização do EvoCore

Estimativa de planejamento em 21/12/2026. São cinco etapas de conclusão para uma primeira comercialização assistida. O escopo poderá mudar após o piloto. A conclusão de cada etapa depende das evidências indicadas.

O acompanhamento editável está em [comercializacao-status.json](comercializacao-status.json). Para consultar as pendências registradas, execute na raiz

```powershell
& .\scripts\commercial-status.ps1
```

Atualize cada item após registrar sua evidência. O comando calcula o total de etapas com itens pendentes.

## 1. Aceitação funcional local

Em andamento. O produto já possui gestão de alunos, matrículas, pagamentos, treinos, avaliações, frequência e portal do aluno. As melhorias recentes foram verificadas com testes direcionados e build do frontend.

- Concluir a validação dos fluxos de produto em conjunto, usando dados de demonstração.
- Registrar resultados, pendências e versões utilizadas.

### Evidências locais desta rodada

- 253 testes de frontend passaram nos módulos de alunos, perfil, treinos, avaliações, agenda, financeiro, notificações e componentes relacionados.
- 88 testes de frontend passaram em planos, biblioteca de exercícios, relatórios, dashboard, evolução, perfil da academia e configurações.
- 54 testes de backend passaram nos serviços de avaliações, exercícios e treinos.
- O build do frontend concluiu com sucesso.

São 395 testes direcionados. A aceitação integrada com dados de demonstração continua pendente.

Mais 3 testes do portal passaram com respostas simuladas para frequência, evolução e contratação. O total desta rodada chegou a 398 testes direcionados. A integração com API e banco reais ainda precisa ser demonstrada em ambiente separado.

Mais 4 testes de sessões de treino e registro de desempenho passaram, totalizando 402 testes direcionados. O build também passou após o ajuste de tipos no novo teste de sessões.

Uma instância PostgreSQL temporária recebeu as 27 migrações. A criação, atualização e leitura do catálogo de planos passaram diretamente pelo Prisma. O teste integrado existente de planos falhou e permanece pendente. A demonstração ainda não comprova o fluxo completo pela API.

No Windows com PostgreSQL 18 instalado no caminho padrão, `scripts/run-product-demo.ps1` reproduz a demonstração do catálogo. O processo encerra a instância ao terminar e preserva os arquivos temporários no diretório informado.

A demonstração agora também consultou a página pública da academia pela API HTTP e confirmou o plano retornado a partir do PostgreSQL temporário. Esse fluxo público passou. O teste integrado existente de gestão de planos permanece pendente de resolução.

A demonstração pública foi ampliada para dois planos. A ordenação por preço e a remoção do plano desativado da consulta pública foram confirmadas na execução local.

O parâmetro `-Browser` executou ainda a página pública no Chromium, ligada à API e ao PostgreSQL temporários. A página exibiu a academia e o plano, e o link abriu o cadastro com o plano selecionado. A conclusão do cadastro permanece pendente de validação integrada.

O filtro por duração do catálogo foi validado em 4 testes da página, no build e na demonstração com Chromium.

A página pública ganhou cópia do endereço da academia com alternativa manual. Os 5 testes da página e o build passaram nesta alteração.

A demonstração com Chromium também confirmou a largura móvel de 375 pixels e a apresentação de uma academia sem planos ativos.

O histórico de frequência passou a exportar o período filtrado em CSV. Nove testes direcionados de frequência e financeiro passaram, assim como o build.

A demonstração integrada também atualizou a descrição e a cidade pelo serviço de perfil da academia. A API pública retornou os dados atualizados e o Chromium exibiu a nova descrição.

O ciclo de treino passou no PostgreSQL temporário. A demonstração agendou, iniciou e concluiu uma sessão pelos serviços de produto e conferiu a carga registrada no histórico. A validação cobre a camada de serviços.

A demonstração também validou matrícula, geração de parcelas, baixa manual simulada, avaliações físicas e frequência nos serviços com PostgreSQL. Nenhum pagamento externo foi realizado.

O serviço do portal reuniu corretamente matrícula, pagamentos, treino, avaliações e frequência do mesmo aluno de demonstração.

O relatório PDF de evolução também foi gerado a partir desses dados. A validação confirmou o formato PDF e a geração do arquivo.

## 2. Integrações externas

Pendente de comprovação no ambiente de teste.

- Concluir uma contratação e um pagamento de teste no Mercado Pago e conferir a atualização no portal.
- Verificar o funcionamento dos serviços de mídia, e-mail e IA com contas de teste, quando incluídos no pacote comercial.

## 3. Operação do ambiente

Pendente de comprovação operacional.

O [guia de operação do piloto](operacao-piloto.md) contém a ficha de versão e o fluxo de atendimento.

A consulta aos conectores registrou estados de publicação no [estado da hospedagem](estado-hospedagem.md). A demonstração operacional das versões publicadas permanece pendente.

- Confirmar domínio, API e banco no ambiente destinado ao piloto.
- Demonstrar restauração de backup em ambiente separado e documentar atendimento a falhas.
- Definir responsáveis pelo acompanhamento e suporte.

## 4. Piloto com academia

Preparação documental iniciada. O [guia de piloto](guia-piloto-comercial.md) reúne cenários e uma ficha de aceite. A execução com uma academia continua pendente.

- Acompanhar o cadastro, a matrícula, o check-in, a avaliação e o treino com usuários reais do piloto.
- Registrar dificuldades, corrigir problemas e obter aceite da academia.

## 5. Oferta comercial e lançamento

Preparação documental iniciada. A ficha da oferta está no [guia de piloto](guia-piloto-comercial.md). Preços e condições comerciais continuam por definir.

O [modelo de proposta comercial](proposta-comercial-modelo.md) reúne o escopo apresentado, as etapas de implantação e os campos da oferta.

- Definir planos, preços, limites de uso, suporte e processo de entrada de academias.
- Preparar demonstração e materiais de atendimento.
- Aprovar o lançamento com base nas evidências anteriores e acompanhar os primeiros clientes.

## Limites da avaliação

Este roteiro é uma estimativa de produto e operação. O build e os testes direcionados não comprovam a prontidão completa para produção. Pagamentos reais dependem da configuração e validação externa descritas em [mercado-pago-checkout.md](mercado-pago-checkout.md).
