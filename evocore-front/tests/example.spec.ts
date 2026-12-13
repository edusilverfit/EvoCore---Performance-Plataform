import { test, expect } from "@playwright/test";

test.describe("Login - EvoCore", () => {
  test("deve realizar login com sucesso", async ({ page }) => {
    await page.route("**/auth/login", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          token: "token-teste-evocore",
          user: {
            name: "Administrador",
            email: "admin@evocore.com",
            role: "ADMIN",
          },
        }),
      });
    });

    await page.goto("/login");

    await page.getByPlaceholder("Email").fill("admin@evocore.com");
    await page.getByPlaceholder("Senha").fill("123456");

    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);

    const token = await page.evaluate(() =>
      localStorage.getItem("token")
    );

    const user = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("user") || "null")
    );

    expect(token).toBe("token-teste-evocore");
    expect(user.role).toBe("ADMIN");
    expect(user.email).toBe("admin@evocore.com");
  });

  test("deve exibir mensagem quando as credenciais forem inválidas", async ({
    page,
  }) => {
    await page.route("**/auth/login", async (route) => {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Credenciais inválidas",
        }),
      });
    });

    await page.goto("/login");

    await page.getByPlaceholder("Email").fill("admin@evocore.com");
    await page.getByPlaceholder("Senha").fill("senha-incorreta");

    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page.getByRole("alert")).toHaveText(
      "Credenciais inválidas"
    );

    await expect(page).toHaveURL(/\/login$/);
  });

  test.describe("Proteção de rotas - EvoCore", () => {
  test("não deve permitir acesso ao dashboard sem autenticação", async ({
    page,
  }) => {
    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/login$/);
  });

  test("ADMIN deve conseguir acessar o dashboard", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("token", "token-admin");
      localStorage.setItem(
        "user",
        JSON.stringify({
          name: "Administrador",
          email: "admin@evocore.com",
          role: "ADMIN",
        })
      );
    });

    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("INSTRUCTOR não deve conseguir acessar o dashboard", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("token", "token-instructor");
      localStorage.setItem(
        "user",
        JSON.stringify({
          name: "Instrutor",
          email: "instrutor@evocore.com",
          role: "INSTRUCTOR",
        })
      );
    });

    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/workouts$/);
  });

  test("STUDENT deve ser redirecionado para notifications", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("token", "token-student");
      localStorage.setItem(
        "user",
        JSON.stringify({
          name: "Aluno",
          email: "aluno@evocore.com",
          role: "STUDENT",
        })
      );
    });

    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/notifications$/);
  });
});

test.describe("Cadastro de instrutores - EvoCore", () => {
  test("deve enviar solicitação de cadastro com sucesso", async ({ page }) => {
    await page.route("**/api/instructor-registration-requests", async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Solicitação recebida",
        }),
      });
    });

    await page.goto("/instructor-registration");

    await page.getByPlaceholder("Nome completo").fill("João da Silva");
    await page.getByPlaceholder("E-mail").fill("joao@email.com");
    await page.getByPlaceholder("Especialidade").fill("Musculação");

    await page.getByRole("button", {
      name: "Solicitar cadastro",
    }).click();

    await expect(
      page.getByRole("heading", { name: "Solicitação enviada!" })
    ).toBeVisible();

    await expect(
      page.getByText(/aguardando a aprovação do administrador/i)
    ).toBeVisible();

    await expect(
      page.getByRole("link", { name: "Voltar ao login" })
    ).toBeVisible();
  });

  test("deve exibir erro quando a API recusar a solicitação", async ({ page }) => {
    await page.route("**/api/instructor-registration-requests", async (route) => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          message: "E-mail já cadastrado",
        }),
      });
    });

    await page.goto("/instructor-registration");

    await page.getByPlaceholder("Nome completo").fill("João da Silva");
    await page.getByPlaceholder("E-mail").fill("joao@email.com");
    await page.getByPlaceholder("Especialidade").fill("Musculação");

    await page.getByRole("button", {
      name: "Solicitar cadastro",
    }).click();

    await expect(
      page.getByText("E-mail já cadastrado")
    ).toBeVisible();

    await expect(
      page.getByRole("heading", { name: "Cadastro de professor" })
    ).toBeVisible();
  });

  test("deve impedir envio com campos obrigatórios vazios", async ({ page }) => {
    await page.goto("/instructor-registration");

    await page.getByRole("button", {
      name: "Solicitar cadastro",
    }).click();

    await expect(
      page.getByRole("heading", { name: "Cadastro de professor" })
    ).toBeVisible();
  });
});

test.describe("Solicitações de instrutores - EvoCore", () => {
  const mockRequest = {
    id: "request-1",
    name: "João da Silva",
    email: "joao@email.com",
    specialty: "Musculação",
    status: "PENDING",
    createdAt: "2026-12-10T10:00:00.000Z",
    reviewedAt: null,
  };

  async function authenticateAdmin(page: any) {
    await page.addInitScript(() => {
      localStorage.setItem("token", "token-admin");

      localStorage.setItem(
        "user",
        JSON.stringify({
          name: "Administrador",
          email: "admin@evocore.com",
          role: "ADMIN",
        })
      );
    });
  }

  test("deve listar as solicitações de instrutores", async ({ page }) => {
    await authenticateAdmin(page);

    await page.route("**/api/instructor-registration-requests", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [mockRequest],
        }),
      });
    });

    await page.goto("/instructor-requests");

    await expect(
      page.getByRole("heading", { name: "Solicitações recebidas" })
    ).toBeVisible();

    await expect(page.getByText("João da Silva")).toBeVisible();
    await expect(page.getByText("joao@email.com")).toBeVisible();
    await expect(page.getByText("Especialidade: Musculação")).toBeVisible();
    await expect(
  page.getByText("Pendente", { exact: true })
).toBeVisible();

    await expect(page.getByText("Solicitações pendentes")).toBeVisible();
    await expect(page.getByText("Total de solicitações")).toBeVisible();
  });

  test("deve aprovar uma solicitação de instrutor", async ({ page }) => {
    await authenticateAdmin(page);

    let requestStatus = "PENDING";

    await page.route("**/api/instructor-registration-requests", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              ...mockRequest,
              status: requestStatus,
              reviewedAt:
                requestStatus === "APPROVED"
                  ? "2026-12-11T10:00:00.000Z"
                  : null,
            },
          ],
        }),
      });
    });

    await page.route("**/api/instructor-registration-requests/request-1/approve", async (route) => {
      requestStatus = "APPROVED";

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Solicitação aprovada",
        }),
      });
    });

    page.on("dialog", async (dialog) => {
      await dialog.accept();
    });

    await page.goto("/instructor-requests");

    await page.getByRole("button", {
      name: "Aprovar e enviar convite",
    }).click();

    await expect(page.getByText("Aprovada")).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Reenviar convite" })
    ).toBeVisible();
  });

  test("deve rejeitar uma solicitação de instrutor", async ({ page }) => {
    await authenticateAdmin(page);

    let requestStatus = "PENDING";

    await page.route("**/api/instructor-registration-requests", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              ...mockRequest,
              status: requestStatus,
              reviewedAt:
                requestStatus === "REJECTED"
                  ? "2026-12-11T10:00:00.000Z"
                  : null,
            },
          ],
        }),
      });
    });

    await page.route("**/api/instructor-registration-requests/request-1/reject", async (route) => {
      requestStatus = "REJECTED";

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Solicitação rejeitada",
        }),
      });
    });

    page.on("dialog", async (dialog) => {
      await dialog.accept();
    });

    await page.goto("/instructor-requests");

    await page.getByRole("button", {
      name: "Rejeitar",
    }).click();

    await expect(page.getByText("Rejeitada")).toBeVisible();
  });

  test("deve exibir erro quando não conseguir carregar as solicitações", async ({
    page,
  }) => {
    await authenticateAdmin(page);

    await page.route("**/api/instructor-registration-requests", async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Falha ao carregar solicitações.",
        }),
      });
    });

    await page.goto("/instructor-requests");

    await expect(page.getByRole("alert")).toContainText(
      "Falha ao carregar solicitações."
    );

    await expect(
      page.getByRole("button", { name: "Tentar novamente" })
    ).toBeVisible();
  });
});

test.describe("Gerenciamento de alunos - EvoCore", () => {
  const mockStudents = [
    {
      id: "student-1",
      phone: "11999999999",
      active: true,
      user: {
        name: "Ana Costa",
        email: "ana@email.com",
      },
    },
    {
      id: "student-2",
      phone: "11988888888",
      active: false,
      user: {
        name: "Carlos Silva",
        email: "carlos@email.com",
      },
    },
  ];

  async function authenticateAdmin(
    page: import("@playwright/test").Page
  ) {
    await page.addInitScript(() => {
      localStorage.setItem("token", "token-admin");

      localStorage.setItem(
        "user",
        JSON.stringify({
          name: "Administrador",
          email: "admin@evocore.com",
          role: "ADMIN",
        })
      );
    });
  }

  test("deve listar os alunos cadastrados", async ({ page }) => {
    await authenticateAdmin(page);

    await page.route("**/students", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: mockStudents,
        }),
      });
    });

    await page.goto("/students");

    await expect(
      page.getByRole("heading", { name: "Alunos" })
    ).toBeVisible();

    await expect(page.getByText("Ana Costa")).toBeVisible();
    await expect(page.getByText("ana@email.com")).toBeVisible();
    await expect(page.getByText("Carlos Silva")).toBeVisible();
    await expect(page.getByText("carlos@email.com")).toBeVisible();

    await expect(page.getByText("ATIVO")).toBeVisible();
    await expect(page.getByText("INATIVO")).toBeVisible();
  });

  test("deve filtrar alunos pelo nome ou email", async ({ page }) => {
    await authenticateAdmin(page);

    await page.route("**/students", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: mockStudents,
        }),
      });
    });

    await page.goto("/students");

    const searchInput = page.getByPlaceholder("Buscar aluno...");

    await searchInput.fill("Ana");

    await expect(page.getByText("Ana Costa")).toBeVisible();
    await expect(page.getByText("Carlos Silva")).not.toBeVisible();

    await searchInput.fill("carlos@email.com");

    await expect(page.getByText("Carlos Silva")).toBeVisible();
    await expect(page.getByText("Ana Costa")).not.toBeVisible();
  });

  test("deve excluir um aluno após confirmação", async ({ page }) => {
    await authenticateAdmin(page);

    await page.route("**/students", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: mockStudents,
        }),
      });
    });

    let deleteCalled = false;

    await page.route("**/students/student-1", async (route) => {
      deleteCalled = true;

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Aluno excluído com sucesso",
        }),
      });
    });

    page.on("dialog", async (dialog) => {
      await dialog.accept();
    });

    await page.goto("/students");

    const studentRow = page.getByRole("row").filter({
      hasText: "Ana Costa",
    });

    await studentRow.getByRole("button", {
      name: "Excluir",
    }).click();

    await expect(page.getByText("Ana Costa")).not.toBeVisible();

    expect(deleteCalled).toBe(true);
  });

  test("não deve excluir um aluno quando a exclusão for cancelada", async ({
    page,
  }) => {
    await authenticateAdmin(page);

    await page.route("**/students", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: mockStudents,
        }),
      });
    });

    let deleteCalled = false;

    await page.route("**/students/student-1", async (route) => {
      deleteCalled = true;

      await route.fulfill({
        status: 200,
        body: JSON.stringify({}),
      });
    });

    page.on("dialog", async (dialog) => {
      await dialog.dismiss();
    });

    await page.goto("/students");

    const studentRow = page.getByRole("row").filter({
      hasText: "Ana Costa",
    });

    await studentRow.getByRole("button", {
      name: "Excluir",
    }).click();

    await expect(page.getByText("Ana Costa")).toBeVisible();

    expect(deleteCalled).toBe(false);
  });
});
});