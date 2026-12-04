
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../services/api";

export interface StudentOption {
  id: string;
  phone?: string | null;
  birthDate?: string | null;
  address?: string | null;
  active: boolean;
  user?: {
    name: string;
    email?: string;
    active?: boolean;
  };
}

export function useStudents() {
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/students");
      const records = response.data?.data;

      if (!Array.isArray(records)) {
        throw new Error("Resposta inválida ao carregar alunos.");
      }

      if (currentRequestId === requestId.current) {
        setStudents(records);
      }
    } catch (err) {
      if (currentRequestId === requestId.current) {
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar os alunos."
        );
      }
    } finally {
      if (currentRequestId === requestId.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void reload();

    return () => {
      requestId.current += 1;
    };
  }, [reload]);

  return {
    students,
    setStudents,
    loading,
    error,
    reload,
  };
}