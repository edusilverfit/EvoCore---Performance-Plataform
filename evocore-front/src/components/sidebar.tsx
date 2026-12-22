import { useEffect, useState } from "react";
import { LayoutDashboard, Users, Dumbbell, Activity, Camera, FileText, Settings, LogOut, Bell, CalendarDays, Sparkles, ClipboardList, QrCode, BookOpen, UserRound, CreditCard, DollarSign, Building2 } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { getStoredUser, roleCanAccess, routePermissions, type AppRole, } from "../auth/permissions";

const navigation = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: routePermissions.dashboard },
  { to: "/financial", label: "Financeiro", icon: DollarSign, roles: routePermissions.financialDashboard },
  { to: "/platform-billing", label: "Assinatura EvoCore", icon: CreditCard, roles: ["ADMIN"] as AppRole[] },
  {
    to: "/instructor-requests", label: "Solicitações de Professores", icon: ClipboardList, roles: routePermissions.instructorRequests,
  },
  { to: "/students", label: "Alunos", icon: Users, roles: routePermissions.students },
  { to: "/membership-plans", label: "Planos e mensalidades", icon: CreditCard, roles: ["ADMIN"] as AppRole[] },
  { to: "/gym-profile", label: "Minha academia", icon: Building2, roles: ["ADMIN"] as AppRole[] },
  { to: "/student-portal", label: "Meu EvoCore", icon: UserRound, roles: routePermissions.studentPortal },
  { to: "/workouts", label: "Treinos", icon: Dumbbell, roles: routePermissions.workouts },
  { to: "/exercise-library", label: "Biblioteca de Exercícios", icon: BookOpen, roles: routePermissions.workouts },
  { to: "/assessments", label: "Avaliações", icon: Activity, roles: routePermissions.assessments },
  { to: "/assessment-agenda", label: "Agenda de Avaliações", icon: CalendarDays, roles: routePermissions.assessmentAgenda },
  { to: "/notifications", label: "Notificações", icon: Bell, roles: routePermissions.notifications },
  { to: "/evolution", label: "Evolução", icon: Camera, roles: routePermissions.evolution },
  { to: "/reports", label: "Relatórios", icon: FileText, roles: routePermissions.reports },
  { to: "/ai", label: "EvoCore AI", icon: Sparkles, roles: routePermissions.aiChat },
  { to: "/settings", label: "Configurações", icon: Settings, roles: routePermissions.settings },
  {
    to: "/access-control",
    label: "Controle de Acesso",
    icon: QrCode,
    roles: routePermissions.accessControl,
  },
];

export function SidebarNavigation({
  role,
  unreadCount,
  notificationsUnavailable,
}: {
  role: AppRole | null;
  unreadCount: number | null;
  notificationsUnavailable: boolean;
}) {
  const visibleNavigation = role
    ? navigation.filter(({ roles }) => roleCanAccess(roles, role))
    : [];

  return (
    <nav className="flex-1 space-y-2 px-4" aria-label="Navegação principal">
      {visibleNavigation.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${isActive
              ? "bg-sky-500 text-slate-950"
              : "text-slate-400 hover:bg-slate-900 hover:text-white"
            }`
          }
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {label === "Notificações" && unreadCount !== null && unreadCount > 0 && (
            <span
              aria-label={`${unreadCount} não lidas`}
              className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
          {label === "Notificações" && notificationsUnavailable && (
            <span
              aria-label="Não foi possível carregar notificações"
              title="Não foi possível carregar notificações"
              className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-slate-950"
            >
              !
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getStoredUser();
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [notificationsUnavailable, setNotificationsUnavailable] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadUnreadCount() {
      try {
        const response = await api.get("/notifications/unread-count");
        const count = response.data?.data?.count;
        if (typeof count !== "number" || !Number.isFinite(count)) {
          throw new Error("Resposta inválida ao carregar notificações.");
        }
        if (active) {
          setUnreadCount(count);
          setNotificationsUnavailable(false);
        }
      } catch {
        if (active) setNotificationsUnavailable(true);
      }
    }

    void loadUnreadCount();
    const handleNotificationUpdate = () => void loadUnreadCount();
    window.addEventListener("evocore:notifications-updated", handleNotificationUpdate);
    return () => {
      active = false;
      window.removeEventListener("evocore:notifications-updated", handleNotificationUpdate);
    };
  }, [location.pathname]);

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/", { replace: true });
  }

  return (
    <aside className="flex min-h-screen w-72 flex-col border-r border-slate-800 bg-slate-950">
      <div className="p-8">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-green-500 text-xl font-black text-slate-950">
            E
          </div>
          <div>
            <h1 className="font-black tracking-widest text-white">EVOCORE</h1>
            <p className="text-xs text-sky-400">Performance Platform</p>
          </div>
        </div>
      </div>

      <div className="mx-4 mb-6 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-green-500 text-sm font-bold text-slate-950">
            {(user?.name || "U").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{user?.name || "Usuário"}</p>
            <p className="truncate text-xs text-slate-400">{user?.email || "Conta Evocore"}</p>
          </div>
        </div>
      </div>

      <SidebarNavigation
        role={user?.role ?? null}
        unreadCount={unreadCount}
        notificationsUnavailable={notificationsUnavailable}
      />

      <div className="p-4">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-slate-400 transition hover:bg-red-500/10 hover:text-red-400"
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
          Sair
        </button>
      </div>
    </aside>
  );
}
