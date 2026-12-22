import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";

const root = process.cwd();
const skill = process.env.PRESENTATION_SKILL;
const modulePath = process.env.ARTIFACT_TOOL_MODULE;
if (!skill || !modulePath) throw new Error("Configure PRESENTATION_SKILL e ARTIFACT_TOOL_MODULE.");
const { Presentation, PresentationFile } = await import(pathToFileURL(modulePath).href);
const { defineLayoutSlot, fillLayoutSlot } = await import(pathToFileURL(path.join(skill, "container_tools/native_layout_slots.mjs")).href);
const { finalizePresentation } = await import(pathToFileURL(path.join(skill, "container_tools/artifact_tool_utils.mjs")).href);
const build = path.join(root, ".codex-finalizer");
const output = process.env.CAMPAIGN_OUTPUT || path.join(root, "docs/campanha-evocore");
await fs.mkdir(build, { recursive: true });
await fs.mkdir(output, { recursive: true });

const decks = [
  {
    name: "apresentacao-comercial",
    cover: ["EvoCore", "A gestão que move sua academia"],
    slides: [
      ["A rotina da academia em um só lugar", "Uma visão para gestores e equipe", [["Cadastros", "Organize alunos, planos e matrículas."], ["Acompanhamento", "Consulte frequência e financeiro."], ["Atendimento", "Registre treinos e avaliações."]], "Pergunte como a academia organiza essas rotinas hoje."],
      ["Alunos e matrículas", "Da ficha do aluno ao plano contratado", [["Aluno", "Consulte os dados do cadastro."], ["Plano", "Organize duração e mensalidade."], ["Matrícula", "Acompanhe o plano e as parcelas."]], "Mostre um cadastro e uma matrícula fictícios."],
      ["Treinos e avaliações", "Registros para acompanhar o aluno", [["Treino", "Prescreva exercícios e registre sessões."], ["Avaliação", "Consulte indicadores e histórico."], ["Portal", "O aluno acompanha seus próprios registros."]], "Abra o treino e a avaliação de um aluno de demonstração."],
      ["Frequência da academia", "Consulte os registros de presença", [["Check-in", "Registre a entrada do aluno."], ["Histórico", "Consulte a frequência individual."], ["Gestão", "Acompanhe os registros no painel."]], "Mostre o histórico de presença disponível."],
      ["Acompanhamento financeiro", "Valores e status para a rotina do gestor", [["Cobranças", "Consulte vencimentos e valores."], ["Status", "Acompanhe pagamentos pendentes e recebidos."], ["Registro", "Confirme manualmente o recebimento."]], "Explique que a confirmação pode ser manual."],
      ["Portal do aluno", "Uma visão individual dos registros", [["Treinos", "Consulte exercícios e sessões."], ["Evolução", "Veja os indicadores das avaliações."], ["Histórico", "Acompanhe frequência e pagamentos."]], "Mostre o portal com dados fictícios."],
      ["Assinatura EvoCore", "R$ 350,00 por mês", [["Vencimento", "Dia 10 de cada mês."], ["Pagamento", "Pix disponível na fatura emitida."], ["Próximo passo", "Cadastre a academia e alinhe a implantação."]], "Crédito e débito dependem de links fornecidos pela operadora."],
    ],
  },
  {
    name: "roteiro-demonstracao",
    cover: ["EvoCore", "Demonstração para academias"],
    slides: [
      ["Comece pela rotina da academia", "Converse sobre o processo atual", [["Pergunte", "Como vocês cadastram alunos hoje?"], ["Identifique", "Onde a equipe consulta os planos?"], ["Combine", "Escolha um fluxo para demonstrar."]], "Use as respostas para ajustar a demonstração."],
      ["Cadastre um aluno e um plano", "Use dados fictícios durante a demonstração", [["Cadastro", "Abra a lista de alunos."], ["Plano", "Mostre a duração e o valor."], ["Matrícula", "Selecione o plano e a forma de pagamento."]], "Mostre crédito, débito e Pix como opções de registro."],
      ["Mostre o acompanhamento", "Treino, avaliação e frequência", [["Treino", "Abra uma prescrição e suas sessões."], ["Avaliação", "Mostre o histórico de indicadores."], ["Frequência", "Consulte os check-ins do aluno."]], "Evite exibir dados pessoais reais."],
      ["Abra o financeiro", "Explique o registro de recebimentos", [["Consulta", "Filtre cobranças pelo status."], ["Conferência", "Verifique valor e vencimento."], ["Registro", "Confirme apenas pagamentos recebidos."]], "Demonstre com um lançamento fictício."],
      ["Apresente a assinatura", "R$ 350,00 por mês, vencimento dia 10", [["Cadastro", "Acesse o cadastro da academia."], ["Fatura", "Consulte a cobrança da assinatura."], ["Implantação", "Combine os primeiros cadastros com a equipe."]], "Pergunte se o gestor deseja iniciar o cadastro."],
    ],
  },
];

function textBox(slide, text, x, y, w, h, size, color, bold = false) {
  const box = slide.shapes.add({ name: text.slice(0, 35), geometry: "textbox", position: { left: x, top: y, width: w, height: h }, fill: "none", line: { style: "solid", fill: "none", width: 0 } });
  box.text = text;
  box.text.style = { typeface: "Arial", fontSize: size, color, bold, insets: 0, verticalAlignment: "middle" };
  return box;
}

for (const deck of decks) {
  const p = Presentation.create({ slideSize: { width: 1280, height: 720 } });
  const master = p.masters.add("EvoCore");
  const layout = p.layouts.add("Conteúdo");
  layout.setParentLayoutId(master.id);
  const title = defineLayoutSlot(layout, { name: "Title", type: "title", index: 0, position: { left: 72, top: 75, width: 1136, height: 60 }, style: { typeface: "Arial", fontSize: "32pt", bold: true, color: "#FFFFFF", insets: 0 } });
  const subtitle = defineLayoutSlot(layout, { name: "Subtitle", type: "subtitle", index: 1, position: { left: 72, top: 142, width: 1136, height: 38 }, style: { typeface: "Arial", fontSize: "17pt", color: "#B3CADC", insets: 0 } });
  const coverLayout = p.layouts.add("Capa");
  coverLayout.setParentLayoutId(master.id);
  const coverTitle = defineLayoutSlot(coverLayout, { name: "Title", type: "title", index: 0, position: { left: 72, top: 230, width: 560, height: 100 }, style: { typeface: "Arial", fontSize: "54pt", bold: true, color: "#FFFFFF", insets: 0 } });
  const coverSub = defineLayoutSlot(coverLayout, { name: "Subtitle", type: "subtitle", index: 1, position: { left: 72, top: 340, width: 560, height: 90 }, style: { typeface: "Arial", fontSize: "24pt", color: "#8CDBFF", insets: 0 } });
  const cover = p.slides.add({ layoutId: coverLayout.id });
  cover.background.fill = "#081525";
  fillLayoutSlot(cover, coverTitle, deck.cover[0]);
  fillLayoutSlot(cover, coverSub, deck.cover[1]);
  if (deck.name === "roteiro-demonstracao") {
    textBox(cover, "A gestão que move sua academia.", 72, 570, 550, 45, "16pt", "#8CDBFF");
  }
  const art = await fs.readFile(path.join(root, "docs/marketing-assets/apresentacao.png"));
  cover.images.add({ blob: art.buffer.slice(art.byteOffset, art.byteOffset + art.byteLength), contentType: "image/png", fit: "contain", position: { left: 685, top: 95, width: 500, height: 500 } });
  cover.speakerNotes.text = "Apresente o EvoCore e pergunte qual é a principal rotina que o gestor deseja acompanhar.";
  for (const [index, [heading, sub, rows, note]] of deck.slides.entries()) {
    const slide = p.slides.add({ layoutId: layout.id });
    slide.background.fill = "#081525";
    fillLayoutSlot(slide, title, heading);
    fillLayoutSlot(slide, subtitle, sub);
    for (const [i, [label, description]] of rows.entries()) {
      const y = 225 + i * 130;
      textBox(slide, String(i + 1).padStart(2, "0"), 72, y, 80, 65, "24pt", "#52C9FF", true);
      textBox(slide, label, 170, y, 300, 65, "22pt", "#FFFFFF", true);
      textBox(slide, description, 480, y, 700, 65, "20pt", "#C8DBE9");
    }
    textBox(slide, "EVOCORE", 72, 657, 200, 30, "12pt", "#52C9FF", true);
    textBox(slide, String(index + 2).padStart(2, "0"), 1160, 657, 50, 30, "12pt", "#B3CADC");
    slide.speakerNotes.text = note;
  }
  const previews = path.join(build, deck.name);
  await fs.mkdir(previews, { recursive: true });
  for (const [i, slide] of p.slides.items.entries()) {
    const png = await p.export({ slide, format: "png", scale: 1 });
    await fs.writeFile(path.join(previews, `slide-${i + 1}.png`), new Uint8Array(await png.arrayBuffer()));
  }
  const candidatePath = path.join(previews, "candidate.pptx");
  await (await PresentationFile.exportPptx(p)).save(candidatePath);
  const finalPath = path.join(output, deck.name + ".pptx");
  const result = await finalizePresentation({
    workspaceDir: root, candidatePath, finalPath, pythonExecutable: process.env.RUNTIME_PYTHON || "python",
    integrityValidatorPath: path.join(skill, "container_tools/inspect_presentation_package_integrity.py"),
    layoutValidatorPath: path.join(skill, "container_tools/inspect_presentation_layout_geometry.py"),
    layoutArgs: ["--expected-slide-size-emu", "12192000,6858000", "--validate-bullet-geometry"],
    explicitTotalSlideCount: deck.slides.length + 1, fontPolicy: { basis: "design", families: ["Arial"] },
    verifyArtifactToolImport: true, receiptPath: path.join(build, deck.name + "-" + randomUUID() + ".validation.json"),
  });
  console.log(deck.name, result.finalPath);
}
