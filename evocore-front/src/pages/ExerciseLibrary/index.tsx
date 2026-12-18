import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookOpen, Search, Plus, Trash2 } from "lucide-react";
import ManagementLayout from "../../components/ManagementLayout";
import { api } from "../../services/api";
import { getErrorMessage, showError, showSuccess } from "../../utils/toast";

type ExerciseLibraryItem = {
  id: string;
  name: string;
  muscleGroup: string;
  equipment: string | null;
  description: string | null;
  instructions: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
};

export default function ExerciseLibrary() {
  const [items, setItems] = useState<ExerciseLibraryItem[]>([]);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [muscleGroup, setMuscleGroup] = useState("");
  const [equipment, setEquipment] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get<{ data: ExerciseLibraryItem[] }>("/exercise-library", {
        params: search.trim() ? { search: search.trim() } : undefined,
      });
      setItems(Array.isArray(response.data.data) ? response.data.data : []);
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível carregar a biblioteca.");
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await api.post<{ data: ExerciseLibraryItem }>("/exercise-library", {
        name: name.trim(),
        muscleGroup: muscleGroup.trim(),
        equipment: equipment.trim() || undefined,
        description: description.trim() || undefined,
        instructions: instructions.trim() || undefined,
        videoUrl: videoUrl.trim() || undefined,
        imageUrl: imageUrl.trim() || undefined,
      });
      setItems((current) => [...current, response.data.data].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
      setMuscleGroup("");
      setEquipment("");
      setDescription("");
      setInstructions("");
      setVideoUrl("");
      setImageUrl("");
      showSuccess("Exercício adicionado à biblioteca.");
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível cadastrar o exercício.");
      setError(message);
      showError(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(item: ExerciseLibraryItem) {
    if (!window.confirm(`Remover "${item.name}" da biblioteca? Os treinos existentes serão preservados.`)) return;
    try {
      await api.delete(`/exercise-library/${item.id}`);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      showSuccess("Exercício removido da biblioteca.");
    } catch (err) {
      showError(getErrorMessage(err, "Não foi possível remover o exercício."));
    }
  }

  return (
    <ManagementLayout title="Biblioteca de exercícios" description="Mantenha um catálogo reutilizável para padronizar as prescrições de treino.">
      {error && <p role="alert" className="mb-5 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BookOpen className="text-sky-400" />
              <h2 className="text-xl font-semibold">Catálogo</h2>
            </div>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">{items.length} exercícios</span>
          </div>

          <label className="relative mb-5 block">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nome, músculo ou equipamento"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-10 pr-4 text-sm text-white" />
          </label>

          {loading ? <p className="text-sm text-slate-400">Carregando biblioteca...</p> : items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">Nenhum exercício encontrado.</p>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="min-w-0">
                    {item.imageUrl && <img src={item.imageUrl} alt={item.name} loading="lazy" className="mb-3 h-28 w-full rounded-lg object-cover" />}
                    <h3 className="font-semibold text-white">{item.name}</h3>
                    <p className="mt-1 text-xs text-sky-300">{item.muscleGroup}{item.equipment ? ` · ${item.equipment}` : ""}</p>
                    {item.description && <p className="mt-2 text-sm text-slate-400">{item.description}</p>}
                    {item.instructions && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-500">{item.instructions}</p>}
                    {item.videoUrl && <a href={item.videoUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-sky-400 hover:underline">Ver demonstração</a>}
                  </div>
                  <button type="button" aria-label={`Remover ${item.name}`} onClick={() => void handleDeactivate(item)}
                    className="rounded-lg p-2 text-red-400 hover:bg-red-500/10"><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <form onSubmit={handleSubmit} className="h-fit space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <h2 className="text-xl font-semibold">Cadastrar exercício</h2>
          <label className="block text-sm text-slate-300">Nome
            <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
          </label>
          <label className="block text-sm text-slate-300">Grupo muscular
            <input required maxLength={80} value={muscleGroup} onChange={(event) => setMuscleGroup(event.target.value)} placeholder="Ex.: Peitoral" className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
          </label>
          <label className="block text-sm text-slate-300">Equipamento
            <input maxLength={500} value={equipment} onChange={(event) => setEquipment(event.target.value)} placeholder="Ex.: Barra e banco" className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
          </label>
          <label className="block text-sm text-slate-300">Descrição
            <textarea rows={2} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
          </label>
          <label className="block text-sm text-slate-300">Instruções de execução
            <textarea rows={3} maxLength={2000} value={instructions} onChange={(event) => setInstructions(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
          </label>
          <label className="block text-sm text-slate-300">URL da imagem demonstrativa
            <input type="url" maxLength={500} value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://" className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
          </label>
          <label className="block text-sm text-slate-300">URL do vídeo demonstrativo
            <input type="url" maxLength={500} value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://" className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
          </label>
          <button type="submit" disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50">
            <Plus size={17} /> {saving ? "Salvando..." : "Adicionar à biblioteca"}
          </button>
        </form>
      </div>
    </ManagementLayout>
  );
}
