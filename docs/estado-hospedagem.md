# Estado da hospedagem

Consulta aos conectores em 21/12/2026.

| Serviço | Estado informado | Referência |
| --- | --- | --- |
| Railway, EvoCore | SUCCESS, ambiente production | `1a68e2f`, branch main |
| Vercel, frontend EvoCore | READY, destino production | `4639997`, branch main |

O Railway informou apenas o ambiente production para este projeto. A Vercel também listou prévias de outras branches.

Os dois serviços informam commits diferentes. A compatibilidade entre as versões e o funcionamento dos fluxos publicados ainda precisam de confirmação em demonstração. O estado de publicação não comprova a aceitação do produto.

A cópia local está na branch `security/multi-gym-isolation-integration-tests`, com alterações locais ainda não publicadas. O roteiro de comercialização descreve as validações locais realizadas.

## Verificação HTTP

Em 21/12/2026, as consultas públicas retornaram

| Endereço | Resultado |
| --- | --- |
| [Frontend publicado](https://evocore-performance-plataform-evocore-front-vq2o-cspfg0swl.vercel.app/) | HTTP 200, HTML |
| [API de saúde](https://evocore.up.railway.app/health) | HTTP 200, JSON |

Essas respostas confirmam disponibilidade dos endereços no momento da consulta. A consulta de domínios da Vercel não listou domínios adicionais para o projeto. Os fluxos de negócio publicados ainda precisam de demonstração integrada.

A execução de `scripts/check-availability.ps1` em 22/12/2026 às 01:16 UTC também retornou HTTP 200 nos dois endereços. As consultas levaram 1.867 ms no frontend e 213 ms na API nessa execução.
