import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, CheckCircle2, MapPin, Save, Store } from "lucide-react";
import ManagementLayout from "../../components/ManagementLayout";
import { api } from "../../services/api";

type GymProfile = {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  instagram: string | null;
};

type ProfileForm = Omit<GymProfile, "id" | "slug">;
const emptyForm: ProfileForm = {
  name: "", description: "", phone: "", email: "", website: "",
  address: "", city: "", state: "", postalCode: "", instagram: "",
};

const inputClass = "w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-500 disabled:opacity-60";
const labelClass = "mb-2 block text-sm font-medium text-slate-300";

export default function GymProfilePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<ProfileForm>(emptyForm);
  const [slug, setSlug] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const response = await api.get<{ success: boolean; data: GymProfile }>("/api/gyms/me");
        if (!response.data?.data?.id) throw new Error("Não foi possível carregar os dados da academia.");
        const gym = response.data.data;
        if (!active) return;
        setForm({
          name: gym.name ?? "",
          description: gym.description ?? "",
          phone: gym.phone ?? "",
          email: gym.email ?? "",
          website: gym.website ?? "",
          address: gym.address ?? "",
          city: gym.city ?? "",
          state: gym.state ?? "",
          postalCode: gym.postalCode ?? "",
          instagram: gym.instagram ?? "",
        });
        setSlug(gym.slug ?? "");
      } catch (requestError) {
        const err = requestError as { response?: { data?: { message?: string } } };
        if (active) setError(err.response?.data?.message || (requestError instanceof Error ? requestError.message : "Erro ao carregar a academia."));
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadProfile();
    return () => { active = false; };
  }, []);

  function updateField<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (form.name.trim().length < 2) {
      setError("O nome da academia deve ter pelo menos 2 caracteres.");
      return;
    }

    setSaving(true);
    try {
      const response = await api.patch<{ success: boolean; data: GymProfile }>("/api/gyms/me", form);
      const gym = response.data?.data;
      if (!gym?.id) throw new Error("O servidor não confirmou a atualização.");
      setSlug(gym.slug ?? "");
      setSuccess("Dados da academia salvos com sucesso.");
      localStorage.setItem("activeGym", JSON.stringify({ id: gym.id, name: gym.name, slug: gym.slug }));
    } catch (requestError) {
      const err = requestError as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || (requestError instanceof Error ? requestError.message : "Não foi possível salvar os dados."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ManagementLayout title="Configurar academia" description="Complete o perfil comercial para preparar sua academia para receber alunos.">
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4 text-sm text-slate-300">
        <Building2 className="text-sky-400" size={22} aria-hidden="true" />
        <p>Essas informações identificam sua academia e poderão ser usadas nas próximas etapas de matrícula e comunicação.</p>
      </div>

      {error && <div role="alert" className="mb-5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
      {success && <div role="status" className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"><CheckCircle2 size={18} />{success}</div>}

      {loading ? <p role="status" className="rounded-2xl border border-slate-800 bg-slate-950 p-8 text-center text-slate-400">Carregando dados da academia...</p> : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
            <div className="mb-6 flex items-center gap-3">
              <Store className="text-sky-400" size={22} aria-hidden="true" />
              <div><h2 className="text-xl font-semibold">Identidade da academia</h2><p className="text-sm text-slate-400">Informações básicas e apresentação.</p></div>
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="md:col-span-2"><label htmlFor="gym-profile-name" className={labelClass}>Nome da academia *</label><input id="gym-profile-name" value={form.name} onChange={(e) => updateField("name", e.target.value)} required minLength={2} maxLength={120} disabled={saving} className={inputClass} /></div>
              <div className="md:col-span-2"><label htmlFor="gym-profile-description" className={labelClass}>Descrição</label><textarea id="gym-profile-description" value={form.description ?? ""} onChange={(e) => updateField("description", e.target.value)} rows={3} maxLength={1000} disabled={saving} placeholder="Conte um pouco sobre sua academia, modalidades e diferenciais." className={inputClass} /></div>
              <div className="md:col-span-2"><label htmlFor="gym-profile-slug" className={labelClass}>Identificador público</label><input id="gym-profile-slug" value={slug} readOnly className={`${inputClass} cursor-not-allowed text-slate-400`} /><p className="mt-1 text-xs text-slate-500">Este identificador será usado para criar o endereço público da academia.</p></div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
            <div className="mb-6 flex items-center gap-3"><Building2 className="text-sky-400" size={22} aria-hidden="true" /><div><h2 className="text-xl font-semibold">Contato comercial</h2><p className="text-sm text-slate-400">Canais para alunos e interessados.</p></div></div>
            <div className="grid gap-5 md:grid-cols-2">
              <div><label htmlFor="gym-profile-phone" className={labelClass}>Telefone / WhatsApp</label><input id="gym-profile-phone" value={form.phone ?? ""} onChange={(e) => updateField("phone", e.target.value)} maxLength={30} disabled={saving} placeholder="(11) 99999-9999" className={inputClass} /></div>
              <div><label htmlFor="gym-profile-email" className={labelClass}>E-mail comercial</label><input id="gym-profile-email" type="email" value={form.email ?? ""} onChange={(e) => updateField("email", e.target.value)} maxLength={254} disabled={saving} placeholder="contato@suaacademia.com.br" className={inputClass} /></div>
              <div><label htmlFor="gym-profile-website" className={labelClass}>Site</label><input id="gym-profile-website" type="url" value={form.website ?? ""} onChange={(e) => updateField("website", e.target.value)} maxLength={255} disabled={saving} placeholder="https://suaacademia.com.br" className={inputClass} /></div>
              <div><label htmlFor="gym-profile-instagram" className={labelClass}>Instagram</label><input id="gym-profile-instagram" value={form.instagram ?? ""} onChange={(e) => updateField("instagram", e.target.value)} maxLength={120} disabled={saving} placeholder="@suaacademia" className={inputClass} /></div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
            <div className="mb-6 flex items-center gap-3"><MapPin className="text-sky-400" size={22} aria-hidden="true" /><div><h2 className="text-xl font-semibold">Endereço</h2><p className="text-sm text-slate-400">Localização da unidade principal.</p></div></div>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="md:col-span-2"><label htmlFor="gym-profile-address" className={labelClass}>Logradouro e número</label><input id="gym-profile-address" value={form.address ?? ""} onChange={(e) => updateField("address", e.target.value)} maxLength={180} disabled={saving} placeholder="Rua, número, complemento" className={inputClass} /></div>
              <div><label htmlFor="gym-profile-city" className={labelClass}>Cidade</label><input id="gym-profile-city" value={form.city ?? ""} onChange={(e) => updateField("city", e.target.value)} maxLength={100} disabled={saving} className={inputClass} /></div>
              <div><label htmlFor="gym-profile-state" className={labelClass}>Estado</label><input id="gym-profile-state" value={form.state ?? ""} onChange={(e) => updateField("state", e.target.value)} maxLength={80} disabled={saving} placeholder="SP" className={inputClass} /></div>
              <div><label htmlFor="gym-profile-postal" className={labelClass}>CEP</label><input id="gym-profile-postal" value={form.postalCode ?? ""} onChange={(e) => updateField("postalCode", e.target.value)} maxLength={20} disabled={saving} placeholder="00000-000" className={inputClass} /></div>
            </div>
          </section>

          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => navigate("/dashboard")} className="rounded-xl border border-slate-700 px-5 py-3 font-semibold text-slate-300 transition hover:bg-slate-800">Fazer isso depois</button>
            <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-xl bg-sky-500 px-6 py-3 font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"><Save size={18} aria-hidden="true" />{saving ? "Salvando..." : "Salvar e continuar"}</button>
          </div>
        </form>
      )}
    </ManagementLayout>
  );
}
