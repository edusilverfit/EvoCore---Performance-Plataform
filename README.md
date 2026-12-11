# EvoCore 🏋️

**Plataforma Full-Stack de gerenciamento de academias.**

O EvoCore é uma plataforma desenvolvida para centralizar e simplificar a gestão de academias. Reúne em um único ambiente o gerenciamento de alunos, treinos, avaliações físicas, pagamentos e atividades administrativas, oferecendo indicadores para acompanhar o desempenho do negócio.

O projeto foi desenvolvido com foco em organização, segurança, experiência do usuário, escalabilidade e qualidade de código.

---

## Índice

- [Funcionalidades](#funcionalidades)
- [Perfis e permissões](#perfis-e-permissões)
- [Tecnologias](#tecnologias)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Requisitos](#requisitos)
- [Configuração local](#configuração-local)
- [Comandos disponíveis](#comandos-disponíveis)
- [EvoCore AI](#evocore-ai)
- [Backups](#backups)
- [Testes e cobertura](#testes-e-cobertura)
- [Configuração para produção](#configuração-para-produção)

## Funcionalidades

- **📊 Dashboard executivo:** indicadores de alunos ativos, receita, inadimplência, retenção, matrículas, cancelamentos e crescimento mensal.
- **👥 Gestão de alunos:** cadastro, edição, listagem e perfil completo com avaliações, fotos de evolução, pagamentos e treinos.
- **🏋️ Gestão de treinos:** gerenciamento de treinos de musculação, corrida, CrossFit e Hyrox.
- **📏 Avaliações físicas:** registro, consulta, acompanhamento da evolução e agenda de avaliações.
- **💳 Gestão financeira:** acompanhamento de cobranças, pagamentos e situação financeira dos alunos.
- **🔔 Notificações:** central de notificações para atividades e avisos.
- **📄 Relatórios:** acesso a relatórios administrativos.
- **🖼️ Gerenciamento de mídia:** upload e armazenamento de imagens utilizando Cloudinary.
- **🧾 Auditoria:** registro de operações selecionadas, como criação e edição de alunos, treinos e pagamentos.
- **⚡ Experiência do usuário:** skeleton loading, notificações Toast e tratamento centralizado de erros.
- **🤖 EvoCore AI:** assistente com inteligência artificial para consultas em linguagem natural sobre os dados autorizados do sistema.
- **💾 Backup automático:** backups criptografados do banco de dados e sincronização de mídias do Cloudinary para armazenamento local.

## Perfis e permissões

O sistema possui três perfis de acesso:

| Perfil | Acesso principal |
| --- | --- |
| Administrador (`ADMIN`) | Dashboard, alunos, agenda, relatórios, pagamentos e ferramentas de IA. |
| Instrutor (`INSTRUCTOR`) | Treinos, avaliações, evolução, notificações e chat EvoCore AI. |
| Aluno (`STUDENT`) | Notificações e configurações da própria conta. |

As permissões são verificadas tanto nas rotas do frontend quanto no backend.

O acesso a informações financeiras e à lista de alunos inativos nas ferramentas de IA é exclusivo de administradores.

## Tecnologias

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Axios

### Backend
- Node.js
- Express
- TypeScript
- Prisma ORM
- Zod

### Banco de dados
- PostgreSQL

### Inteligência artificial
- SDK oficial da OpenAI
- Integração com ferramentas de consulta controladas pelo backend.

### Serviços externos
- Cloudinary para armazenamento de imagens.

### Testes
- Vitest
- React Testing Library
- Testing Library

## Estrutura do projeto

```text
.
├── evocore-front/       # Aplicação React
├── evocore-backend/     # API, serviços e schema Prisma
├── docs/                # Documentação adicional
├── package.json         # Scripts e dependências
└── README.md
```

## Requisitos

- Node.js 22.12 ou superior.
- PostgreSQL.
- Credenciais do Cloudinary para upload de imagens.
- Chave de API da OpenAI para utilizar o EvoCore AI.
- Ferramentas de cliente PostgreSQL (`pg_dump`) para executar backups.

## Configuração local

### 1. Clonar o repositório

```bash
git clone URL_DO_REPOSITORIO
cd evocore
```

### 2. Instalar as dependências

Na raiz do projeto:

```bash
npm install
```

### 3. Configurar as variáveis de ambiente

Crie o arquivo `evocore-backend/.env` utilizando `evocore-backend/.env.example` como referência.

Exemplo:

```env
DATABASE_URL=postgresql://usuario:senha@localhost:5432/evocore
JWT_SECRET=defina-um-segredo-forte

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
```

As configurações de backup também estão disponíveis no arquivo de exemplo.

Para ativar os backups criptografados, configure uma `BACKUP_ENCRYPTION_KEY` privada com pelo menos 32 bytes.

**Importante:** nunca compartilhe ou versione arquivos `.env`, chaves de API, segredos JWT ou chaves de criptografia.

### 4. Preparar o banco de dados

Com o PostgreSQL ativo e a variável `DATABASE_URL` configurada:

```bash
npm run prisma:generate
npm run prisma:migrate
```

### 5. Executar a aplicação

```bash
npm run dev
```

A aplicação estará disponível em:

- **Frontend:** http://localhost:5174
- **Backend:** http://localhost:3000

O comando inicia frontend e backend simultaneamente.

Também é possível iniciar cada serviço separadamente:

```bash
npm run dev:front
npm run dev:backend
```

## Comandos disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia frontend e backend. |
| `npm run dev:front` | Inicia somente o frontend. |
| `npm run dev:backend` | Inicia somente o backend. |
| `npm run start:backend` | Inicia o backend sem modo watch. |
| `npm test` | Executa os testes de frontend e backend. |
| `npm run test:front` | Executa os testes do frontend. |
| `npm run test:backend` | Executa os testes do backend. |
| `npm run build` | Verifica os tipos e gera o build de produção do frontend. |
| `npm run lint` | Executa o linter do frontend. |
| `npm run prisma:generate` | Gera o Prisma Client. |
| `npm run prisma:migrate` | Executa migrações de desenvolvimento. |
| `npm run backup:run` | Executa um backup manual. |

## EvoCore AI

O EvoCore AI é um assistente integrado à plataforma que permite realizar consultas em linguagem natural sobre informações do sistema.

Disponível na rota `/ai`, para administradores e instrutores.

O backend utiliza a API da OpenAI, com `gpt-4o-mini` como modelo padrão.

### Ferramentas disponíveis

1. `searchStudent` — busca alunos por nome e, para administradores, também por e-mail.
2. `listDelinquentStudents` — consulta alunos com pagamentos vencidos (ADMIN).
3. `listInactiveStudents` — consulta alunos inativos (ADMIN).
4. `getMonthlyRevenue` — consulta a receita recebida em determinado mês (ADMIN).
5. `getStudentEvolution` — consulta o histórico de avaliações físicas.

O assistente não realiza alterações em cadastros, pagamentos ou treinos.

O histórico do chat não é persistido pelo backend. Perguntas e resultados necessários das ferramentas são enviados à OpenAI para processamento. Embora e-mails sejam removidos dos resultados enviados, nomes, valores financeiros e medições físicas podem ser processados quando necessários.

Consulte `evocore-backend/AI.md` para mais informações sobre endpoints e limites do serviço.

## Backups

O sistema possui funcionalidade de backup automático, incluindo:

- Dumps criptografados do PostgreSQL.
- Sincronização de mídias novas ou alteradas do Cloudinary.
- Retenção padrão de arquivos locais por sete dias.
- Execução manual de backups.

O recurso depende da configuração de `BACKUP_ENCRYPTION_KEY` e das ferramentas de cliente PostgreSQL.

**Atenção:** backups armazenados localmente não protegem contra a perda do próprio computador ou servidor.

Consulte `evocore-backend/BACKUP.md` para instruções de ativação, execução e restauração.


## ✅ Testes Automatizados e Cobertura

O EvoCore possui testes automatizados implementados tanto no frontend quanto no backend, com foco na validação das principais funcionalidades da aplicação.

### Frontend

- Vitest
- React Testing Library
- Testes de páginas principais
- Testes de componentes
- Testes de autenticação e permissões
- Testes de navegação e fluxo do usuário

### Backend

- Vitest
- Testes de serviços
- Testes de autenticação
- Testes de rotas
- Testes das ferramentas de IA
- Testes de integrações
- Testes do sistema de backup

Atualmente os testes já estão implementados e integrados ao projeto. Alguns cenários ainda estão passando por refinamentos e pequenos ajustes para ampliar a cobertura e garantir maior robustez da aplicação.

**Resultado da última execução completa da suíte de testes do frontend:**

| Indicador | Resultado |
| --- | ---: |
| Arquivos de teste aprovados | 32 |
| Testes aprovados | 503 |
| Testes com falha | 0 |

### Cobertura de código

| Métrica | Cobertura |
| --- | ---: |
| Statements | **100%** |
| Branches | **99,84%** |
| Functions | **100%** |
| Lines | **100%** |

A cobertura demonstra o nível de validação automatizada alcançado no frontend, incluindo componentes, hooks, páginas, rotas, serviços e utilitários.

Para executar os testes do frontend com relatório de cobertura:

```bash
npx vitest run --coverage
```


## Integração Contínua (CI)


O projeto conta com um pipeline de Integração Contínua (CI) utilizando GitHub Actions.
A cada Push ou Pull Request, o pipeline executa automaticamente:
Instalação das dependências
Execução dos testes do Frontend
Execução dos testes do Backend
Validação da integridade da aplicação
Verificação de possíveis regressões
Essa abordagem garante maior confiabilidade nas entregas e ajuda a manter a qualidade do código ao longo da evolução do projeto.
Tecnologias Utilizadas no CI
GitHub Actions
Vitest
Node.js
TypeScript

## Configuração para produção

Antes de publicar uma instância de produção, configure adequadamente:

- URL da API.
- Origens CORS.
- Banco de dados de produção.
- Armazenamento seguro de credenciais.
- Domínio da aplicação.
- Serviços externos e respectivas chaves.

Não reutilize credenciais de desenvolvimento em produção.

---

## Desenvolvedor

**Eduardo Akere Silveira Machado**

Desenvolvedor Full-Stack Junior

Projeto desenvolvido com foco em aplicação prática de tecnologias modernas, arquitetura Full-Stack, boas práticas de desenvolvimento e testes automatizados.