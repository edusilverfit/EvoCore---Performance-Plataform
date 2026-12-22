import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, CheckCheck, CircleCheck, Clock3, CreditCard, UserRoundPlus } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import ManagementLayout from "../../components/ManagementLayout";
import { api } from "../../services/api";
import { getErrorMessage, showError, showSuccess } from "../../utils/toast";

type NotificationItem = {
  id: string;
  type: "ASSESSMENT_APPOINTMENT" | "PAYMENT_DUE" | "NEW_STUDENT" | "ASSESSMENT_COMPLETED";
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

const icons = {
  ASSESSMENT_APPOINTMENT: Clock3,
  PAYMENT_DUE: CreditCard,
  NEW_STUDENT: UserRoundPlus,
  ASSESSMENT_COMPLETED: CircleCheck,
};

const typeLabels: Record<NotificationItem["type"], string> = {
  ASSESSMENT_APPOINTMENT: "Agenda",
  PAYMENT_DUE: "Pagamento",
  NEW_STUDENT: "Aluno",
  ASSESSMENT_COMPLETED: "Avaliação",
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Data indisponível"
    : date.toLocaleString("pt-BR", { dateStyle: "medium", timeStyle: "short" });
}

export default function NotificationCenter() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState<NotificationItem["type"] | "all">("all");

  const fetchNotifications = useCallback(async () => {
    const response = await api.get("/notifications");
    const result = response.data?.data;
    if (!Array.isArray(result?.notifications) || typeof result.unreadCount !== "number") {
      throw new Error("Resposta inválida ao carregar notificações.");
    }
    return {
      notifications: result.notifications as NotificationItem[],
      unreadCount: result.unreadCount as number,
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchNotifications()
      .then((result) => {
        if (active) {
          setNotifications(result.notifications);
          setUnreadCount(result.unreadCount);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const message = getErrorMessage(err, "Não foi possível carregar as notificações.");
          setError(message);
          showError(message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchNotifications]);

  function retryLoadNotifications() {
    setLoading(true);
    setError("");
    fetchNotifications()
      .then((result) => {
        setNotifications(result.notifications);
        setUnreadCount(result.unreadCount);
      })
      .catch((err: unknown) => {
        const message = getErrorMessage(err, "Não foi possível carregar as notificações.");
        setError(message);
        showError(message);
      })
      .finally(() => setLoading(false));
  }

  const visibleNotifications = useMemo(
    () => notifications.filter((notification) =>
      (!showUnreadOnly || !notification.readAt) &&
      (typeFilter === "all" || notification.type === typeFilter)
    ),
    [notifications, showUnreadOnly, typeFilter]
  );

  async function markAsRead(notification: NotificationItem) {
    try {
      await api.patch(`/notifications/${notification.id}/read`);
      setNotifications((current) => current.map((item) =>
        item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item
      ));
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (err) {
      showError(getErrorMessage(err, "Não foi possível atualizar a notificação."));
    }
  }

  async function openNotification(notification: NotificationItem) {
    if (!notification.readAt) {
      try {
        await api.patch(`/notifications/${notification.id}/read`);
        setNotifications((current) => current.map((item) =>
          item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item
        ));
        setUnreadCount((current) => Math.max(0, current - 1));
      } catch (err) {
        showError(getErrorMessage(err, "Não foi possível atualizar a notificação."));
        return;
      }
    }
    navigate(notification.link);
  }

  async function markAllAsRead() {
    try {
      await api.patch("/notifications/read-all");
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, readAt })));
      setUnreadCount(0);
      showSuccess("Notificações marcadas como lidas.");
    } catch (err) {
      showError(getErrorMessage(err, "Não foi possível atualizar as notificações."));
    }
  }

  return (
    <ManagementLayout
      title="Centro de Notificações"
      description="Acompanhe agenda, pagamentos e atividades recentes da academia."
    >
      <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 md:p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-400">Não lidas</p>
            <p className="mt-1 text-3xl font-bold text-white">{unreadCount}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowUnreadOnly((current) => !current)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-900"
              aria-pressed={showUnreadOnly}
            >
              {showUnreadOnly ? "Todas" : "Somente não lidas"}
            </button>
            <button
              type="button"
              onClick={() => void markAllAsRead()}
              disabled={unreadCount === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCheck size={17} aria-hidden="true" />
              Marcar todas como lidas
            </button>
          </div>
        </div>

        <label className="mb-5 block text-sm text-slate-400">Categoria
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as typeof typeFilter)}
            className="mt-1 block rounded-xl border border-slate-700 bg-slate-900 p-3 text-white">
            <option value="all">Todas as categorias</option>
            {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>

        {error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-200">
            <p>{error}</p>
            <button type="button" onClick={retryLoadNotifications} className="mt-3 font-semibold underline">
              Tentar novamente
            </button>
          </div>
        ) : loading ? (
          <div className="space-y-3" role="status" aria-label="Carregando notificações">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-24 animate-pulse rounded-xl bg-slate-900" />
            ))}
          </div>
        ) : visibleNotifications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center">
            <Bell className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
            <p className="mt-3 font-semibold text-white">
              {typeFilter !== "all" ? "Nenhuma notificação nesta categoria" : showUnreadOnly ? "Tudo em dia" : "Nenhuma notificação por enquanto"}
            </p>
            <p className="mt-1 text-sm text-slate-400">
              {typeFilter !== "all" ? "Altere os filtros para ver outros avisos." : showUnreadOnly ? "Você já leu todas as notificações." : "Novos avisos aparecerão aqui."}
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleNotifications.map((notification) => {
              const Icon = icons[notification.type];
              const content = (
                <>
                  <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${notification.readAt ? "bg-slate-800 text-slate-400" : "bg-sky-500/15 text-sky-300"}`}>
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">{notification.title}</span>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                        {typeLabels[notification.type]}
                      </span>
                      {!notification.readAt && (
                        <span className="h-2 w-2 rounded-full bg-sky-400" aria-label="Não lida" />
                      )}
                    </span>
                    <span className="mt-1 block text-sm text-slate-300">{notification.message}</span>
                    <time className="mt-2 block text-xs text-slate-500" dateTime={notification.createdAt}>
                      {formatDate(notification.createdAt)}
                    </time>
                  </span>
                </>
              );

              return (
                <li key={notification.id}>
                  {notification.link ? (
                    <Link
                      to={notification.link}
                      onClick={(event) => {
                        event.preventDefault();
                        void openNotification(notification);
                      }}
                      className={`flex gap-4 rounded-xl border p-4 transition hover:border-slate-600 ${notification.readAt ? "border-slate-800 bg-slate-900/50" : "border-sky-500/30 bg-slate-900"}`}
                    >
                      {content}
                    </Link>
                  ) : (
                    <article className={`flex gap-4 rounded-xl border p-4 ${notification.readAt ? "border-slate-800 bg-slate-900/50" : "border-sky-500/30 bg-slate-900"}`}>
                      {content}
                      {!notification.readAt && (
                        <button
                          type="button"
                          onClick={() => void markAsRead(notification)}
                          className="self-center text-xs font-semibold text-sky-300 hover:text-sky-200"
                        >
                          Marcar lida
                        </button>
                      )}
                    </article>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </ManagementLayout>
  );
}
