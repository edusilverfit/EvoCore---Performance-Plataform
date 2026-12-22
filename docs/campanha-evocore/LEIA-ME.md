# Campanha EvoCore

## Materiais

- Apresentação comercial e roteiro de demonstração em PowerPoint editável.
- Versões PDF das apresentações.
- Vídeo horizontal de apresentação, vídeo horizontal de demonstração e vídeo vertical para stories.
- Legendas em arquivos SRT para os três vídeos.
- Pacote ZIP com apresentações, vídeos, artes e textos comerciais.

Os vídeos usam a voz neural Francisca em português brasileiro e ilustrações gráficas. A geração da voz envia o texto da narração ao serviço online usado pelo edge-tts. As cenas não representam gravações do sistema.

## Gerar novamente

No Windows, a partir da raiz do projeto, execute

```powershell
./scripts/build-campaign.ps1
```

O script cria uma pasta datada em `docs/campanhas`. Para escolher outra pasta nova, use `-OutputDirectory CAMINHO`.

O processo usa Node.js, Python, conexão à internet e o runtime de apresentações do Codex. As dependências de vídeo são instaladas localmente se estiverem ausentes. Se a versão do runtime mudar, configure as variáveis `RUNTIME_NODE_MODULES`, `ARTIFACT_TOOL_MODULE`, `RUNTIME_PYTHON` e `PRESENTATION_SKILL` para os caminhos da instalação.

## Publicação

Use os vídeos e as artes de `docs/marketing-assets` com as legendas do [kit comercial](../marketing-evocore.md). O [calendário](../calendario-marketing-evocore.md) organiza os temas por dia.

A publicação em redes sociais depende das contas e dos canais escolhidos. Estes arquivos não foram publicados automaticamente.
