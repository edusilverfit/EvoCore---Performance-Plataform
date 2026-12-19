# EvoCore — Auditoria de segurança e prontidão multi-academia

**Data:** 2026-12-19  
**Branch:** `audit/security-multitenancy-readiness`  
**Base auditada:** `main` no commit `c7d46b6e1de71c8445109c8650fe81e3319260b7`  
**Escopo desta rodada:** inspeção estática do schema Prisma, autenticação/autorização HTTP e controles de abuso. Não representa pentest externo nem auditoria completa de todos os fluxos.

## Resumo executivo

O backend já possui controles relevantes de autenticação e autorização por papel, além de testes de isolamento entre instrutores e alunos. Entretanto, **o modelo atual não está pronto para operar como SaaS multi-academia**.

O schema contém um modelo `Gym`, mas a associação atual é apenas `Gym.users User[]` por uma relação muitos-para-muitos. As entidades operacionais centrais — alunos, instrutores, planos, matrículas, pagamentos, treinos, avaliações e presença — não possuem uma chave `gymId` nem uma relação de tenant explícita. Também não foi identificado, no schema inspecionado, um contexto de academia obrigatório na identidade autenticada.

Isso significa que a existência de `Gym` não demonstra isolamento multi-tenant. Os filtros atuais por aluno/instrutor ajudam a limitar acesso dentro de certos fluxos, mas não substituem isolamento entre academias.

## Achados

### EV-001 — Isolamento multi-tenant ausente no modelo de domínio
**Severidade:** Crítica para comercialização como SaaS multi-academia  
**Status:** Aberto

Evidência no schema:
- `Gym` contém apenas `id`, `name` e `users`.
- `User` relaciona-se a `Gym[]`, mas não há uma entidade de associação com papel, estado ou academia ativa.
- `Student`, `Instructor`, `MembershipPlan`, `Enrollment`, `Payment`, `Workout`, `WorkoutSession`, `Attendance` e `PhysicalAssessment` não possuem `gymId`.

**Risco:** não há uma fronteira de tenant consistente que permita provar, no banco e na camada de serviço, que registros de uma academia não podem ser consultados ou alterados por outra. Um filtro por instrutor ou aluno não resolve relatórios, planos, cobrança, cadastros administrativos e operações globais.

**Recomendação:** projetar e implementar tenancy explícita antes de cadastrar academias independentes. A solução deve definir associação usuário-academia, papel por academia, contexto de academia selecionada, escopo obrigatório em consultas e escrita, índices/constraints compostos e migração segura dos dados existentes para uma academia inicial.

### EV-002 — Rate limiting em memória não é distribuído
**Severidade:** Alta para produção com múltiplas instâncias  
**Status:** Aberto

Evidência: `src/middlewares/rate-limit.middleware.ts` mantém buckets em um `Map` local ao processo.

**Risco:** cada réplica mantém contadores independentes; reinícios limpam os limites. Um atacante pode distribuir tentativas entre instâncias e contornar limites agregados.

**Recomendação:** adotar armazenamento compartilhado com operação atômica e TTL (por exemplo Redis) ou um mecanismo equivalente no gateway. Até lá, tratar o limitador atual como defesa básica por processo, não como controle distribuído.

### EV-003 — Modelo de autorização precisa incorporar academia ativa
**Severidade:** Crítica em cenário multi-tenant  
**Status:** Dependente de EV-001

Evidência: `authMiddleware` valida JWT, consulta usuário ativo no banco e usa o papel atual do banco. Esse é um bom controle contra papel obsoleto no JWT. Porém, a identidade anexada a `req.user` contém somente `id` e `role`.

**Risco:** depois de introduzir várias academias, um papel global sem vínculo com a academia do recurso pode autorizar uma operação no tenant errado.

**Recomendação:** resolver membership e tenant ativo em cada requisição autenticada; nunca confiar em `gymId` enviado livremente no body/query. A autorização deve combinar papel, membership ativo e ownership do recurso no mesmo tenant.

### EV-004 — Testes atuais de isolamento não provam isolamento entre academias
**Severidade:** Alta  
**Status:** Aberto

Evidência: os testes de autorização cobrem fronteiras entre instrutores e alunos, mas o schema não modela academias como tenant das entidades de negócio.

**Recomendação:** após EV-001, adicionar testes de integração HTTP com duas academias independentes e usuários ADMIN, INSTRUCTOR e STUDENT em cada uma. Testar leitura, escrita, listagens, IDs forjados, relatórios, planos, pagamentos, uploads, notificações e sessões cruzando tenants. Esperar 404 para recursos de outro tenant quando a política exigir ocultação.

## Controles positivos observados

- `authMiddleware` exige Bearer token, valida JWT com algoritmo HS256, rejeita payloads inválidos e consulta o usuário no banco.
- O papel atual é obtido do banco, não confiado cegamente a partir do JWT.
- Contas inexistentes/inativas são rejeitadas.
- `authorize` aplica allowlist explícita de papéis.
- Há testes HTTP e de integração cobrindo autenticação, escopo de instrutor, ownership de aluno e sessões.
- O limitador de requisições valida parâmetros e define cabeçalhos de limite.

## Plano recomendado — ordem de execução

1. **Decisão de tenancy:** uma academia por conta ou memberships multi-academia; papel global versus papel por academia; como escolher/alternar academia ativa.
2. **Modelo de dados:** associação `GymMembership` (ou equivalente), tenant nas entidades operacionais, constraints e índices compostos.
3. **Migração retrocompatível:** criar uma academia inicial e associar todos os registros existentes sem perder histórico; validar contagens e referências antes de tornar `gymId` obrigatório.
4. **Camada de contexto:** adicionar tenant resolvido e membership autenticado ao request; rejeitar ausência/ambiguidade de tenant.
5. **Escopo de repositórios/serviços:** todas as leituras e escritas de domínio devem filtrar pelo tenant; ownership deve incluir tenant.
6. **Testes negativos cross-tenant:** cobertura HTTP e PostgreSQL para cada módulo sensível.
7. **Rate limiting compartilhado:** substituir Map local por store distribuído.
8. **Operação:** auditoria de ações por tenant, backups/restauração, monitoramento e revisão de LGPD.

## Critério de aceite para piloto multi-academia

- Nenhuma entidade operacional acessível sem tenant definido.
- Nenhuma rota permite selecionar tenant apenas por um ID arbitrário enviado pelo cliente.
- Testes cross-tenant passam para todos os módulos.
- Dados existentes foram atribuídos e reconciliados na academia inicial.
- Nenhuma migration de produção executada sem backup, plano de rollback e validação em banco isolado.

## Limitações desta rodada

Esta é uma inspeção estática direcionada aos arquivos de schema e middleware, mais os testes encontrados no repositório. Não foram executados testes contra produção, não houve acesso ao banco de produção e nenhuma alteração de infraestrutura ou credencial foi feita. A auditoria dos controllers, serviços e de todas as rotas ainda precisa ser concluída antes de declarar o sistema seguro para comercialização.
