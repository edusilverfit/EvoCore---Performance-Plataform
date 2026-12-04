import { useNavigate } from "react-router-dom";
import ManagementLayout from "../../components/ManagementLayout";
import { getStoredUser, roleLabels } from "../../auth/permissions";

export default function Settings() {
  const navigate = useNavigate();
  const user = getStoredUser();

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/", { replace: true });
  }

  return (
    <ManagementLayout
      title="Configurações"
      description="Consulte os dados da conta e gerencie sua sessão."
    >
      <section className="max-w-2xl rounded-2xl border border-slate-800 bg-slate-950 p-6">
        <h2 className="text-xl font-semibold">Minha conta</h2>
        <dl className="mt-6 space-y-5">
          <div>
            <dt className="text-sm text-slate-400">Nome</dt>
            <dd className="mt-1 text-white">{user?.name || "Não informado"}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-400">E-mail</dt>
            <dd className="mt-1 text-white">{user?.email || "Não informado"}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-400">Perfil</dt>
            <dd className="mt-1 text-white">
              {user ? roleLabels[user.role] : "Não informado"}
            </dd>
          </div>
        </dl>
        <p className="mt-6 border-t border-slate-800 pt-5 text-sm text-slate-400">
          Para alterar seus dados cadastrais, solicite a atualização a um
          administrador do sistema.
        </p>
      </section>

      <section className="mt-6 max-w-2xl rounded-2xl border border-slate-800 bg-slate-950 p-6">
        <h2 className="text-xl font-semibold">Sessão</h2>
        <p className="mt-2 text-sm text-slate-400">
          Encerre o acesso à sua conta neste dispositivo.
        </p>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-5 rounded-xl border border-red-500/40 px-5 py-3 font-semibold text-red-300 transition hover:bg-red-500/10"
        >
          Sair da conta
        </button>
      </section>
    </ManagementLayout>
  );
}
