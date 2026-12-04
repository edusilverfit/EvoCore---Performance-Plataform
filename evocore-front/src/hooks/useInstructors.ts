import { useEffect, useState } from "react";
import { api } from "../services/api";

export interface InstructorOption {
  id: string;
  user?: {
    name: string;
  };
}

export function useInstructors() {
  const [instructors, setInstructors] =
    useState<InstructorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await api.get("/api/instructors");
        const records = response.data?.data;

        if (!Array.isArray(records)) {
          throw new Error("Resposta inválida ao carregar instrutores.");
        }

        if (active) {
          setInstructors(records);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar os instrutores."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, []);

  return { instructors, loading, error };
}
