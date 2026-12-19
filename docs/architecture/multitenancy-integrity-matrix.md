# Matriz de integridade referencial multi-academia

- **Status:** inventário técnico; não habilita multi-tenancy.
- **Base analisada:** `audit/security-multitenancy-readiness`, commit `3cf5d0a4f39a87835128dfbf2128c02981ab9745`.
- **Objetivo:** orientar a Fase B2 sem aplicar backfill ou alterar dados existentes.

## Regras de projeto

1. Toda entidade operacional deve ter um tenant explícito (`gymId`) ou derivá-lo por uma cadeia de relações cuja integridade seja garantida no banco.
2. Uma FK simples por `id` não impede que um registro de uma academia referencie um registro de outra.
3. Para relações entre entidades tenant-scoped, a direção desejada é uma FK composta (`[foreignId, gymId]` → `[id, gymId]`), respaldada por uma chave única composta no registro pai.
4. As relações compostas devem permanecer opcionais durante o rollout enquanto `gymId` for nullable. A obrigatoriedade só pode ser introduzida após backfill validado.
5. Não ativar `requireGymContext` em rotas de negócio antes de todos os caminhos de leitura e escrita aplicarem escopo e os testes cross-tenant passarem.

## Matriz de relações

| Entidade filha | Relação atual | Integridade tenant necessária | Observações |
| --- | --- | --- | --- |
| Enrollment | `studentId → Student.id` | `[studentId, gymId] → Student[id, gymId]` | Também `[planId, gymId] → MembershipPlan[id, gymId]`. |
| Payment | `studentId → Student.id`; `enrollmentId → Enrollment.id` | `[studentId, gymId] → Student`; `[enrollmentId, gymId] → Enrollment` | `enrollmentId` é nullable; preservar pagamentos avulsos/legados conforme regra de domínio. |
| Workout | `studentId → Student.id`; `instructorId → Instructor.id` | Referências compostas para Student e Instructor | Instrutor e aluno precisam pertencer à mesma academia do treino. |
| WorkoutSession | `workoutId → Workout.id`; `studentId → Student.id` | Referências compostas para Workout e Student | A sessão deve pertencer ao tenant do treino e do aluno. |
| Exercise | `workoutId → Workout.id`; `libraryItemId → ExerciseLibraryItem.id` | Derivar/validar tenant via Workout; referência da biblioteca deve ser global ou da mesma academia | Recomenda-se `gymId` em Exercise para uma FK composta explícita. |
| ExercisePerformance | `exerciseId → Exercise.id`; `studentId → Student.id` | Referências compostas para Exercise e Student | A performance deve pertencer ao mesmo tenant do treino e aluno. |
| Attendance | `studentId → Student.id` | `[studentId, gymId] → Student` | Check-in deve ser registrado na academia do aluno. |
| PhysicalAssessment | `studentId → Student.id`; `instructorId → Instructor.id` | Referências compostas para Student e Instructor | BodyMeasurement e ProgressPhoto herdam o tenant via assessment. |
| AssessmentAppointment | `studentId → Student.id`; `instructorId → Instructor.id` | Referências compostas para Student e Instructor | Ambos devem pertencer à mesma academia. |
| PaymentCheckoutAttempt | `paymentId → Payment.id` | `[paymentId, gymId] → Payment` | Idempotency key e external order ID continuam globalmente únicos se forem IDs globais do provedor. |
| Notification | `userId → User.id` | Associar `[userId, gymId]` a GymMembership | A notificação precisa ser direcionada a um membro da academia indicada. |
| AuditLog | `actorId → User.id` | Validar ator como membro de `gymId` | Preservar logs de sistema sem ator quando aplicável. |
| InstructorInvitation | `userId → User.id` | Associar convite a GymMembership ou manter convite pendente por academia | A unicidade global atual de `userId` impede convites simultâneos em academias distintas. |
| InstructorRegistrationRequest | Sem relação obrigatória com perfil | `gymId` obrigatório no fluxo de cadastro público | O slug/convite deve resolver a academia antes da criação. |
| MercadoPagoWebhookEvent | Evento externo | Resolver Payment/CheckoutAttempt e tenant pela referência persistida | Nunca confiar no tenant vindo do payload do webhook. |

## Unicidades globais que exigem decisão

| Modelo/campo | Estado atual | Direção recomendada |
| --- | --- | --- |
| User.email | Global unique | Manter global: identidade é global. |
| Student.userId | Global unique | Remover somente após migração dos consumidores para perfil por academia. |
| Instructor.userId | Global unique | Remover somente após migração dos consumidores para perfil por academia. |
| ExerciseLibraryItem.name | Global unique | Substituir por unicidade tenant-aware; definir explicitamente biblioteca global compartilhada versus biblioteca privada. |
| Notification(userId, sourceKey) | Composta sem gymId | Incluir tenant na chave de deduplicação, após revisar geração de sourceKey. |
| InstructorInvitation.userId | Global unique | Trocar por unicidade adequada ao ciclo de convite por academia, preservando tokenHash global. |
| Gym.slug | Global unique | Manter global para resolução pública por slug. |
| GymMembership(gymId, userId) | Composta unique | Manter; representa uma associação por usuário/academia. |

## Sequência segura da Fase B2

1. Adicionar chaves únicas candidatas `(id, gymId)` aos modelos pais tenant-scoped, mantendo os IDs atuais.
2. Adicionar `gymId` a Exercise para não depender de uma cadeia implícita em referências críticas; avaliar se BodyMeasurement e ProgressPhoto precisam de coluna própria ou se a derivação por assessment é suficiente.
3. Substituir FKs simples por FKs compostas em pequenos grupos, começando por Enrollment e Payment.
4. Criar testes PostgreSQL que tentem associar aluno/plano/pagamento/treino de academias diferentes e esperem rejeição do banco.
5. Só então avançar para perfis Student/Instructor por academia e revisar todas as referências `user.student` / `user.instructor`.
6. Fazer backfill e NOT NULL apenas com inventário de uma cópia isolada e representativa dos dados legados.

## Bloqueios conhecidos

- O Railway sandbox criado para testes está vazio e não contém PostgreSQL nem cópia de dados legados.
- Não foi autorizado usar a conexão de produção para inventário, backfill ou migrations.
- Os campos `gymId` continuam nullable e sem backfill.
- O middleware de contexto existe, mas ainda não está aplicado às rotas de negócio.
- O rate limiter em memória continua inadequado para múltiplas réplicas.

**Conclusão:** a Fase B1 fornece ownership nullable, mas o EvoCore ainda não está isolado por tenant. Esta matriz é especificação de trabalho, não certificação de segurança nem autorização para merge/deploy.
