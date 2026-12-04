import { useState } from "react";
import { api } from "../services/api";

type Props = {

  student: any;

  onClose: () => void;

  onSuccess: (
    student: any
  ) => void;

};

export default function EditStudentModal({
  student,
  onClose,
  onSuccess,
}: Props) {
  const [form, setForm] = useState({
    name: student.user.name,
    email: student.user.email,
    phone: student.phone || "",
    address: student.address || "",
    birthDate: student.birthDate?.substring(0, 10) || "",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    try {
      const response = await api.put(
        `/students/${student.id}`,
        form
      );

      onSuccess(response.data.data);
      onClose();
    } catch (error) {
      console.log(error);

      alert(
        "Erro ao atualizar o aluno. Por favor, tente novamente."
      );
    }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const { name, value } = e.target;
    setForm(previous => ({
      ...previous,
      [name]: value,
    }));
  }

  return (
    <div className="modal-backdrop">
      <form onSubmit={handleSubmit}>
        <input
          name="name"
          value={form.name}
          onChange={handleChange}
          placeholder="Nome"
        />
        <input
          name="email"
          type="email"
          value={form.email}
          onChange={handleChange}
          placeholder="E-mail"
        />
        <input
          name="phone"
          value={form.phone}
          onChange={handleChange}
          placeholder="Telefone"
        />
        <input
          name="address"
          value={form.address}
          onChange={handleChange}
          placeholder="Endereço"
        />
        <input
          name="birthDate"
          type="date"
          value={form.birthDate}
          onChange={handleChange}
        />

        <button type="button" onClick={onClose}>Cancelar</button>
        <button type="submit">Salvar</button>
      </form>
    </div>
  );
}
}