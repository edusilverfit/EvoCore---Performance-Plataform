import {
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  roles,
  roleLabels,
  routePermissions,
  roleCanAccess,
  getDefaultRoute,
  getStoredUser,
} from "./permissions";

describe("permissions", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("roles", () => {
    it("deve retornar todos os papéis disponíveis", () => {
      expect(roles).toEqual([
        "ADMIN",
        "INSTRUCTOR",
        "STUDENT",
      ]);
    });

    it("deve retornar os rótulos corretos dos papéis", () => {
      expect(roleLabels).toEqual({
        ADMIN: "Administrador",
        INSTRUCTOR: "Instrutor",
        STUDENT: "Aluno",
      });
    });
  });

  describe("routePermissions", () => {
    it("deve definir as permissões de acesso das rotas", () => {
      expect(routePermissions.dashboard).toEqual(["ADMIN"]);
      expect(routePermissions.students).toEqual(["ADMIN"]);
      expect(routePermissions.studentProfile).toEqual(["ADMIN"]);
      expect(routePermissions.studentPortal).toEqual(["STUDENT"]);

      expect(routePermissions.workouts).toEqual([
        "ADMIN",
        "INSTRUCTOR",
      ]);

      expect(routePermissions.assessments).toEqual([
        "ADMIN",
        "INSTRUCTOR",
      ]);

      expect(routePermissions.assessmentAgenda).toEqual(["ADMIN"]);

      expect(routePermissions.notifications).toEqual([
        "ADMIN",
        "INSTRUCTOR",
        "STUDENT",
      ]);

      expect(routePermissions.evolution).toEqual([
        "ADMIN",
        "INSTRUCTOR",
      ]);

      expect(routePermissions.reports).toEqual(["ADMIN"]);

      expect(routePermissions.aiChat).toEqual([
        "ADMIN",
        "INSTRUCTOR",
      ]);

      expect(routePermissions.settings).toEqual([
        "ADMIN",
        "INSTRUCTOR",
        "STUDENT",
      ]);
    });
  });

  describe("roleCanAccess", () => {
    it("deve permitir acesso quando o papel está autorizado", () => {
      expect(roleCanAccess(["ADMIN"], "ADMIN")).toBe(true);
    });

    it("deve permitir acesso quando existem vários papéis autorizados", () => {
      expect(
        roleCanAccess(["ADMIN", "INSTRUCTOR"], "INSTRUCTOR")
      ).toBe(true);
    });

    it("não deve permitir acesso quando o papel não está autorizado", () => {
      expect(roleCanAccess(["ADMIN"], "STUDENT")).toBe(false);
    });

    it("não deve permitir acesso quando a lista de permissões está vazia", () => {
      expect(roleCanAccess([], "ADMIN")).toBe(false);
    });
  });

  describe("getDefaultRoute", () => {
    it("deve retornar a rota padrão do administrador", () => {
      expect(getDefaultRoute("ADMIN")).toBe("/dashboard");
    });

    it("deve retornar a rota padrão do instrutor", () => {
      expect(getDefaultRoute("INSTRUCTOR")).toBe("/workouts");
    });

    it("deve retornar a rota padrão do aluno", () => {
      expect(getDefaultRoute("STUDENT")).toBe("/student-portal");
    });
  });

  describe("getStoredUser", () => {
    it("deve retornar null quando não existe token", () => {
      localStorage.setItem(
        "user",
        JSON.stringify({
          name: "Eduardo",
          email: "eduardo@email.com",
          role: "ADMIN",
        })
      );

      expect(getStoredUser()).toBeNull();
    });

    it("deve retornar null quando os dados do usuário não existem", () => {
      localStorage.setItem("token", "fake-token");

      expect(getStoredUser()).toBeNull();
    });

    it("deve retornar null quando o JSON é inválido", () => {
      localStorage.setItem("token", "fake-token");
      localStorage.setItem("user", "{invalid-json");

      expect(getStoredUser()).toBeNull();
    });

    it("deve retornar null quando os dados armazenados são null", () => {
      localStorage.setItem("token", "fake-token");
      localStorage.setItem("user", "null");

      expect(getStoredUser()).toBeNull();
    });

    it("deve retornar null quando os dados não são um objeto", () => {
      localStorage.setItem("token", "fake-token");
      localStorage.setItem("user", JSON.stringify("ADMIN"));

      expect(getStoredUser()).toBeNull();
    });

    it("deve retornar null quando o papel do usuário é inválido", () => {
      localStorage.setItem("token", "fake-token");

      localStorage.setItem(
        "user",
        JSON.stringify({
          name: "Eduardo",
          email: "eduardo@email.com",
          role: "MANAGER",
        })
      );

      expect(getStoredUser()).toBeNull();
    });

    it("deve retornar os dados válidos do usuário", () => {
      const user = {
        name: "Eduardo",
        email: "eduardo@email.com",
        role: "ADMIN",
      };

      localStorage.setItem("token", "fake-token");
      localStorage.setItem("user", JSON.stringify(user));

      expect(getStoredUser()).toEqual(user);
    });

    it("deve retornar undefined para nome e email que não sejam strings", () => {
      localStorage.setItem("token", "fake-token");

      localStorage.setItem(
        "user",
        JSON.stringify({
          name: 123,
          email: null,
          role: "INSTRUCTOR",
        })
      );

      expect(getStoredUser()).toEqual({
        name: undefined,
        email: undefined,
        role: "INSTRUCTOR",
      });
    });

    it("deve aceitar usuário sem nome e email", () => {
      localStorage.setItem("token", "fake-token");

      localStorage.setItem(
        "user",
        JSON.stringify({
          role: "STUDENT",
        })
      );

      expect(getStoredUser()).toEqual({
        name: undefined,
        email: undefined,
        role: "STUDENT",
      });
    });
  });
});