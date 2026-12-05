# EvoCore 🏋️

O EvoCore é uma plataforma de gestão para academias. Reúne em um só lugar a
administração de alunos, treinos, avaliações, pagamentos e atividades, com
indicadores para apoiar o acompanhamento do negócio.

## Índice

- [✨ Funcionalidades](#funcionalidades)
- [🔐 Perfis e permissões](#perfis-e-permissões)
- [🧰 Tecnologias e estrutura](#tecnologias-e-estrutura)
- [📋 Requisitos](#requisitos)
- [🚀 Configuração local](#configuração-local)
- [⌨️ Comandos disponíveis](#comandos-disponíveis)
- [🤖 EvoCore AI](#evocore-ai)
- [💾 Backups](#backups)
- [🧪 Testes](#testes)
- [🌐 Configuração para produção](#configuração-para-produção)

## Funcionalidades

- **📊 Dashboard executivo:** alunos ativos, receita, inadimplência, retenção,
  matrículas, cancelamentos e crescimento mensal; também exibe alunos,
  avaliações e pagamentos recentes.
- **👥 Gestão de alunos:** cadastro, edição, listagem e perfil unificado com dados
  do aluno, avaliações, fotos de evolução, pagamentos e treinos.
- **🏋️ Treinos:** gerenciamento de treinos de musculação, corrida, CrossFit e Hyrox.
- **📏 Avaliações físicas:** registro e consulta de avaliações, evolução e agenda
  de avaliações.
- **💳 Pagamentos:** acompanhamento de cobranças, pagamentos e situação
  financeira.
- **🔔 Notificações:** central de notificações para atividades e avisos.
- **📄 Relatórios:** acesso a relatórios administrativos.
- **🖼️ Mídia:** upload e armazenamento de imagens usando Cloudinary.
- **🧾 Auditoria:** registro de operações selecionadas, como criação e edição de
  alunos, criação de treinos e baixa de pagamentos.
- **💬 Experiência de uso:** skeleton loading, mensagens Toast e tratamento
  centralizado de erros.
- **🤖 EvoCore AI:** chat em linguagem natural para consultas sobre os dados
  autorizados do sistema.
- **💾 Backup automático:** cópias criptografadas do banco e sincronização de
  mídias do Cloudinary para armazenamento local.

## Perfis e permissões

As telas e as rotas da API verificam o perfil do usuário:

| Perfil | Acesso principal |
| --- | --- |
| Administrador (`ADMIN`) | Dashboard, alunos, agenda, relatórios, pagamentos e todas as ferramentas de IA |
| Instrutor (`INSTRUCTOR`) | Treinos, avaliações, evolução, notificações e chat EvoCore AI |
| Aluno (`STUDENT`) | Notificações e configurações da própria conta |

O acesso a dados financeiros e à lista de alunos inativos nas ferramentas de IA
é exclusivo de administradores. O controle de acesso também é validado no
backend; ocultar itens do menu não substitui a autorização da API.

## Tecnologias e estrutura

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, React Router e Axios.
- **Backend:** Node.js, Express e TypeScript.
- **Banco de dados:** PostgreSQL e Prisma.
- **Validação:** Zod.
- **IA:** SDK oficial da OpenAI, com chamadas de ferramentas controladas pelo
  backend.
- **Mídia:** Cloudinary.
- **Testes:** Vitest e Testing Library.

```text
.
├── evocore-front/       # Aplicação React
├── evocore-backend/    # API Express, serviços e schema Prisma
├── docs/               # Documentação adicional
├── package.json        # Scripts e dependências do workspace
└── README.md
```

## Requisitos

- Node.js 22.12 ou superior.
- PostgreSQL acessível pelo backend.
- Credenciais do Cloudinary para habilitar upload de imagens.
- Chave válida da OpenAI para usar o chat EvoCore AI.
- Ferramentas de cliente PostgreSQL (`pg_dump`) para executar backups do banco.

## Configuração local

### 1️⃣ Instalar dependências

Execute na raiz do projeto:

```bash
npm install
```

### 2️⃣ Configurar variáveis de ambiente

Crie `evocore-backend/.env` usando
[`evocore-backend/.env.example`](evocore-backend/.env.example) como referência.
Preencha os valores de acordo com seu ambiente:

```env
DATABASE_URL=postgresql://usuario:senha@localhost:5432/evocore
JWT_SECRET=defina-um-segredo-forte
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
```

As configurações de backup também estão no arquivo de exemplo. Para ativar o
backup criptografado, configure uma `BACKUP_ENCRYPTION_KEY` privada com pelo
menos 32 bytes. Consulte [a documentação de backup](evocore-backend/BACKUP.md).

**Não versione nem compartilhe `.env`, chaves de API, segredos JWT ou chaves de
criptografia.** Use valores próprios para seu ambiente e mantenha credenciais
reais fora do README.

### 3️⃣ Preparar o banco

Com o PostgreSQL ativo e `DATABASE_URL` configurada:

```bash
npm run prisma:generate
npm run prisma:migrate
```

`prisma:migrate` executa as migrações de desenvolvimento. Em produção, use o
processo de migração apropriado ao ambiente; não aplique migrações de
desenvolvimento automaticamente em um banco de produção.

### 4️⃣ Iniciar a aplicação

```bash
npm run dev
```

- Frontend: `http://localhost:5174`
- API: `http://localhost:3000`

O comando inicia o frontend e o backend em paralelo. Para iniciá-los
separadamente, use `npm run dev:front` e `npm run dev:backend`.

## Comandos disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia frontend e backend em modo de desenvolvimento |
| `npm run dev:front` | Inicia somente o frontend |
| `npm run dev:backend` | Inicia somente o backend com recarga automática |
| `npm run start:backend` | Inicia o backend sem modo watch |
| `npm test` | Executa os testes de frontend e backend |
| `npm run test:front` | Executa os testes do frontend |
| `npm run test:backend` | Executa os testes do backend |
| `npm run build` | Verifica os tipos e gera o build de produção do frontend |
| `npm run lint` | Executa o linter do frontend |
| `npm run prisma:generate` | Gera o Prisma Client |
| `npm run prisma:migrate` | Executa migrações de desenvolvimento |
| `npm run backup:run` | Executa um backup manual |

## EvoCore AI

O chat fica na rota `/ai` e está disponível para administradores e instrutores.
O backend conversa com a OpenAI usando `gpt-4o-mini` por padrão; defina
`OPENAI_MODEL` para usar outro modelo compatível.

As ferramentas de consulta disponíveis são:

1. `searchStudent` — busca alunos por nome e, para administradores, também por e-mail.
2. `listDelinquentStudents` — lista alunos com pagamentos vencidos; somente ADMIN.
3. `listInactiveStudents` — lista alunos inativos; somente ADMIN.
4. `getMonthlyRevenue` — calcula a receita recebida em um mês; somente ADMIN.
5. `getStudentEvolution` — resume o histórico das avaliações físicas.

O assistente não altera cadastros, pagamentos nem treinos. O histórico do chat
não é persistido pelo backend. Perguntas e resultados necessários das
ferramentas são enviados à OpenAI para processamento; e-mails são removidos dos
resultados enviados, mas nomes, valores financeiros e medições físicas podem
ser processados quando necessários. Confirme dados importantes diretamente no
sistema. Consulte [evocore-backend/AI.md](evocore-backend/AI.md) para os
endpoints e limites do serviço.

## Backups

O backup automático pode gerar dumps criptografados do PostgreSQL e sincronizar
mídias novas ou alteradas do Cloudinary. A configuração padrão retém os arquivos
locais por sete dias. O recurso depende de `BACKUP_ENCRYPTION_KEY` e das
ferramentas de cliente PostgreSQL. Os backups locais não protegem contra perda
do próprio computador ou servidor.

Consulte [evocore-backend/BACKUP.md](evocore-backend/BACKUP.md) para ativação,
execução manual e restauração.

## Testes

Os testes ficam junto aos módulos em arquivos `*.test.ts` e `*.test.tsx`.
Execute a suíte completa com:

```bash
npm test
```

## Configuração para produção

O frontend e o backend deste projeto estão configurados para desenvolvimento
local. Antes de publicar uma instância de produção, configure URL da API,
origens CORS, banco de dados, armazenamento de segredos e domínio da aplicação
para o ambiente de destino. Não reutilize credenciais de desenvolvimento.
