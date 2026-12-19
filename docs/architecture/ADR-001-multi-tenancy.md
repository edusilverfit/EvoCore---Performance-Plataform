# ADR-001 — Estratégia de multi-tenancy do EvoCore

- **Status:** proposta técnica para revisão
- **Data:** 2026-12-19
- **Escopo:** arquitetura de SaaS multiacademia
- **Não altera:** schema, dados, migrations, produção ou deploy

## Contexto

O schema atual possui `Gym`, mas não possui associação de academia nas entidades operacionais. `User` tem um papel global e relações 1:1 globais com `Student` e `Instructor`. O middleware autentica a identidade e consulta o papel global, sem resolver academia ativa. Os serviços consultados buscam alunos, planos, matrículas, treinos e pagamentos por IDs sem escopo de academia.

Adicionar somente `gymId` às tabelas não é suficiente: a autorização, as relações, os fluxos públicos e as integrações financeiras também precisam respeitar o tenant.

## Decisões propostas

1. **Identidade global, associação por academia.** `User` permanece como identidade global, com e-mail único global. Um usuário pode participar de mais de uma academia.
2. **Papel por academia.** Criar `GymMembership` com `gymId`, `userId`, `role`, `status`, timestamps e unicidade `(gymId, userId)`. O papel efetivo será o da associação ativa, nunca o papel global do usuário.
3. **Academia ativa explícita.** Após autenticação, o backend valida o tenant solicitado (por slug/identificador público) e confirma uma associação ativa. O tenant é colocado no contexto autenticado. Não confiar em `gymId` enviado pelo cliente sem validar membership.
4. **Perfis por academia.** Migrar Student e Instructor para perfis vinculados à associação/academia, permitindo que a mesma identidade seja aluno ou instrutor em academias diferentes. A atual restrição global 1:1 precisa ser removida com migração compatível.
5. **Dados operacionais pertencem a um tenant.** Planos, matrículas, pagamentos, cobranças, treinos, sessões, avaliações, frequência, notificações, biblioteca customizada e auditoria devem carregar `gymId` ou derivar tenant por uma relação composta protegida no banco.
6. **Integridade referencial composta.** Onde houver relações entre registros operacionais, usar chaves/constraints compostas com `gymId` (por exemplo, matrícula → aluno/plano; treino → aluno/instrutor; sessão → treino/aluno; pagamento → aluno/matrícula). Isso impede referências cruzadas mesmo se houver bug em uma consulta.
7. **Cadastro público resolve academia antes de criar dados.** O fluxo público exigirá slug/domínio/código de convite validado. Não haverá cadastro de aluno sem tenant nem criação baseada em um `gymId` arbitrário.
8. **Cobranças e Mercado Pago são isolados por tenant.** Credenciais/configuração de pagamento pertencem à academia; webhooks devem resolver a academia pela referência persistida e validar valor, moeda, pedido e tenant antes de alterar uma cobrança.

## Migração de dados legados

A migração será aditiva e em fases, sem executar em produção durante desenvolvimento:

1. Criar campos/tabelas novos inicialmente nullable e criar `GymMembership`.
2. Inventariar e validar os dados legados em cópia isolada do banco.
3. Criar uma academia legada padrão e associar todos os registros existentes a ela, preservando IDs, históricos e vínculos.
4. Criar memberships a partir dos usuários e perfis atuais; validar conflitos antes de remover as relações 1:1 globais.
5. Preencher `gymId` nas entidades operacionais e validar contagens, órfãos e relações cruzadas.
6. Adicionar constraints compostas, índices e NOT NULL somente após o backfill validado.
7. Atualizar serviços/rotas para exigir tenant context; manter compatibilidade transitória apenas durante rollout controlado.
8. Ativar testes negativos cross-tenant e só então planejar migração de produção com backup, janela, plano de rollback e autorização explícita.

## Plano de implementação

- **Fase A — identidade e membership:** modelo Gym, slug/status, GymMembership, contexto de tenant, seleção de academia e testes de autorização.
- **Fase B — dados e integridade:** perfis Student/Instructor e tabelas financeiras/operacionais com tenantId e constraints compostas.
- **Fase C — serviços e rotas:** escopo obrigatório em cada query, mutação, relatório, upload, notificação e auditoria.
- **Fase D — onboarding:** cadastro público por academia, convites e gestão de memberships.
- **Fase E — pagamentos:** configuração isolada por academia, webhooks e reconciliação tenant-aware.
- **Fase F — validação:** testes de isolamento para todos os papéis, consultas agregadas, jobs e integrações.

## Critérios de aceite

- Nenhum usuário lê, altera, exclui ou referencia dados de outra academia.
- Um mesmo usuário pode ter memberships independentes em academias distintas, com papéis distintos.
- Um tenant não consegue usar plano, aluno, matrícula, cobrança, treino, sessão, arquivo ou webhook de outro tenant.
- Toda rota administrativa resolve e valida o tenant antes de acessar dados.
- O banco rejeita relações entre registros de academias diferentes.
- Testes PostgreSQL cobrem acesso cruzado positivo/negativo para ADMIN, INSTRUCTOR e STUDENT.
- Migração de legado preserva IDs, contagens, pagamentos, sessões e histórico.

## Riscos e pontos a validar

- `Gym` ainda não tem slug, estado operacional ou dados de cobrança.
- A identidade atual guarda `role` global; sua transição deve preservar login e tokens existentes.
- Student/Instructor hoje são perfis 1:1 globais. A alteração exige revisar todos os serviços e componentes que pressupõem `user.student` ou `user.instructor`.
- Mercado Pago atualmente usa configuração global no backend; isso não pode ser reutilizado como configuração multiacademia.
- A migração exige uma cópia isolada e representativa dos dados atuais. A sandbox Railway existente está vazia; não usar DATABASE_URL de produção.
- A implementação deve ser dividida em PRs pequenos, com CI e revisão antes de qualquer merge.

## Limites desta ADR

Esta proposta não afirma que o sistema já é multi-tenant. Nenhuma migration, alteração de produção, credencial, pagamento ou deploy foi executado. A decisão final da arquitetura deve ser revisada antes da primeira alteração de schema.


## Implementação — Fase B1 (19/12/2026)

- O schema Prisma agora possui `gymId String?` e relação opcional com `Gym` nas 18 entidades operacionais/auxiliares: AuditLog, Student, Instructor, MembershipPlan, Enrollment, Payment, PaymentCheckoutAttempt, MercadoPagoWebhookEvent, Attendance, Workout, WorkoutSession, ExerciseLibraryItem, ExercisePerformance, PhysicalAssessment, AssessmentAppointment, Notification, InstructorRegistrationRequest e InstructorInvitation.
- Cada entidade recebeu índice em `gymId`; a migration cria FK para `Gym.id` com `ON DELETE RESTRICT`.
- A migration `20261219230000_add_gym_scope_columns` é estritamente aditiva: não preenche dados existentes, não remove relações antigas e não torna os campos obrigatórios.
- Student/Instructor ainda preservam a unicidade global de `userId`. A conversão para perfis por academia requer uma fase separada que atualize todos os usos 1:1 e faça reconciliação dos dados.
- Relações filhas que podem derivar o tenant (Exercise, BodyMeasurement e ProgressPhoto) ainda não receberam `gymId` direto; seu isolamento deverá ser garantido por relações compostas e consultas tenant-aware na fase de integridade.
- A Fase B1 não habilita o uso multi-tenant nas rotas. Não ativar `requireGymContext` globalmente até concluir o escopo dos serviços.
- Nenhum backfill, aplicação em banco, deploy ou alteração de produção foi executado.

### Critérios pendentes antes de avançar
1. Validar schema e migration em PostgreSQL isolado pelo CI.
2. Inventariar o banco legado em cópia isolada e identificar a academia de origem de cada registro.
3. Projetar constraints compostas para impedir referências cruzadas (Enrollment→Student/Plan, Payment→Student/Enrollment, Workout→Student/Instructor, WorkoutSession→Workout/Student).
4. Migrar Student/Instructor para cardinalidade por academia sem quebrar autenticação nem histórico.
5. Atualizar todos os serviços e rotas para exigir contexto e filtrar por `gymId`.


## Implementação — Fase B2.1 (20/12/2026)

- Adicionadas chaves candidatas compostas `(id, gymId)` aos modelos Student, MembershipPlan, Enrollment e Payment.
- Criada a migration `20261220010000_add_composite_tenant_constraints`.
- A migration adiciona FKs compostas para:
  - Enrollment → Student e MembershipPlan;
  - Payment → Student e Enrollment;
  - PaymentCheckoutAttempt → Payment.
- As FKs compostas são complementares às FKs simples existentes. Quando `gymId` estiver preenchido, o PostgreSQL exige que o registro referenciado tenha o mesmo `gymId`.
- Como `gymId` permanece nullable, registros legados ainda sem tenant passam pela regra de compatibilidade (comportamento MATCH SIMPLE do PostgreSQL). Isso é transitório e não equivale a isolamento completo.
- Nenhum backfill, NOT NULL, execução em banco de produção, deploy ou merge foi realizado.
- A migration ainda precisa ser executada e testada no PostgreSQL isolado pelo CI antes de ser considerada validada.

### Próxima validação

1. Confirmar que a geração/validação Prisma aceita as chaves compostas.
2. Aplicar todas as migrations em PostgreSQL efêmero.
3. Adicionar testes negativos de integridade: matrícula com aluno/plano de academias diferentes; pagamento com aluno/matrícula de academias diferentes; checkout attempt apontando para pagamento de outra academia.
4. Só então ampliar a mesma estratégia para Workout, WorkoutSession e demais relações.
