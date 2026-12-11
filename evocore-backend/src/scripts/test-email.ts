import "dotenv/config";
import { EmailService } from "../services/EmailService";

async function testEmail() {
  const email = process.env.RESEND_TEST_TO;

  if (!email) {
    throw new Error("RESEND_TEST_TO não configurado.");
  }

  const result = await EmailService.send({
    to: email,
    subject: "Teste de envio - EvoCore",
    html: `
      <h1>Olá!</h1>
      <p>O serviço de e-mail do EvoCore está funcionando.</p>
    `,
    text: "O serviço de e-mail do EvoCore está funcionando.",
  });

  console.log("E-mail enviado com sucesso:", result);
}

testEmail().catch((error) => {
  console.error("Falha no teste:", error);
  process.exitCode = 1;
});