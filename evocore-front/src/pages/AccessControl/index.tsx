import { useCallback, useEffect, useRef, useState } from "react";
import Sidebar from "../../components/sidebar";
import { api } from "../../services/api";
import { Html5Qrcode } from "html5-qrcode";
import {
    QrCode,
    Camera,
    CameraOff,
    CheckCircle2,
    XCircle,
    Clock,
    RefreshCw,
} from "lucide-react";

interface Attendance {
    id: string;
    checkInAt: string;
    student: {
        id: string;
        user: {
            name: string;
            email: string;
        };
    };
}

interface CheckInResult {
    attendance: Attendance;
    student: {
        id: string;
        name: string;
        email: string;
    };
}

export default function AccessControl() {
    const scannerRef = useRef<Html5Qrcode | null>(null);
    const processingRef = useRef(false);
    const attendanceRequestRef = useRef(false);

    const [scanning, setScanning] = useState(false);
    const [startingCamera, setStartingCamera] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [attendanceError, setAttendanceError] = useState("");
    const [result, setResult] = useState<{
        success: boolean;
        studentName?: string;
        message: string;
    } | null>(null);
    const [attendanceLoading, setAttendanceLoading] = useState(false);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const [attendances, setAttendances] = useState<Attendance[]>([]);


    const loadTodayAttendances = useCallback(async () => {
        if (attendanceRequestRef.current) return;

        attendanceRequestRef.current = true;

        try {
            setAttendanceLoading(true);
            setAttendanceError("");

            const response = await api.get("/attendance/today");

            setAttendances(response.data?.data ?? []);
            setLastUpdated(new Date());
        } catch {
            setAttendanceError(
                "Não foi possível carregar as frequências de hoje."
            );
        } finally {
            attendanceRequestRef.current = false;
            setAttendanceLoading(false);
        }
    }, []);

    useEffect(() => {
        // Carrega as entradas ao abrir a página
        void loadTodayAttendances();

        // Atualiza automaticamente a cada 30 segundos
        const interval = setInterval(() => {
            void loadTodayAttendances();
        }, 30000);

        // Limpa o intervalo ao sair da página
        return () => {
            clearInterval(interval);
        };
    }, [loadTodayAttendances]);

    const stopCamera = useCallback(async () => {
        const scanner = scannerRef.current;

        if (!scanner) return;

        try {
            await scanner.stop();
        } catch {
            // A câmera pode já estar parada.
        }

        try {
            await scanner.clear();
        } catch {
            // O elemento pode já ter sido limpo.
        }

        scannerRef.current = null;
        setScanning(false);
    }, []);

    const handleQrCode = useCallback(async (token: string) => {
        if (processingRef.current) return;

        processingRef.current = true;
        setLoading(true);
        setMessage("Validando acesso...");
        setResult(null);

        await stopCamera();

        try {
            const response = await api.post("/attendance/qr-check-in", {
                token,
            });

            const data: CheckInResult = response.data.data;

            setResult({
                success: true,
                studentName: data.student.name,
                message: "Entrada autorizada com sucesso!",
            });

            await loadTodayAttendances();
        } catch (error: unknown) {
            const apiError = error as {
                response?: {
                    data?: {
                        message?: string;
                    };
                };
            };

            setResult({
                success: false,
                message:
                    apiError.response?.data?.message ??
                    "Não foi possível autorizar a entrada.",
            });
        } finally {
            setLoading(false);
            setMessage("");
            processingRef.current = false;
        }
    }, [loadTodayAttendances, stopCamera]);

    const startCamera = async () => {
        if (startingCamera || scanning) return;

        setStartingCamera(true);
        setResult(null);
        setMessage("");

        try {
            const scanner = new Html5Qrcode("qr-reader");
            scannerRef.current = scanner;

            await scanner.start(
                { facingMode: "environment" },
                {
                    fps: 10,
                    qrbox: { width: 250, height: 250 },
                },
                (decodedText) => {
                    void handleQrCode(decodedText);
                },
                () => {
                    // Ignora erros de leitura enquanto procura um QR Code.
                }
            );

            setScanning(true);
        } catch {
            scannerRef.current = null;
            setScanning(false);
            setMessage(
                "Não foi possível acessar a câmera. Verifique as permissões do navegador."
            );
        } finally {
            setStartingCamera(false);
        }
    };

    useEffect(() => {
        return () => {
            const scanner = scannerRef.current;

            if (scanner) {
                void scanner.stop()
                    .catch(() => undefined)
                    .then(() => scanner.clear())
                    .catch(() => undefined);
            }
        };
    }, []);

    return (
        <div className="flex min-h-screen bg-slate-950">
            <Sidebar />

            <main className="min-w-0 flex-1 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-8">
                <header className="mb-10">
                    <div className="flex items-center gap-3">
                        <div className="rounded-2xl bg-sky-500/10 p-3 text-sky-400">
                            <QrCode size={30} />
                        </div>

                        <div>
                            <h1 className="text-3xl font-bold text-white">
                                Controle de Acesso
                            </h1>

                            <p className="mt-1 text-slate-400">
                                Gerencie a entrada dos alunos através de QR Code.
                            </p>
                        </div>
                    </div>
                </header>

                <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
                    <section className="rounded-3xl border border-slate-800 bg-slate-950 p-6">
                        <h2 className="mb-6 text-xl font-bold text-white">
                            Leitor de QR Code
                        </h2>

                        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 p-3">
                            <div
                                id="qr-reader"
                                className="min-h-[300px] w-full overflow-hidden"
                            />
                        </div>

                        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-4 text-center">
                            <div className="mt-6 flex flex-wrap gap-3">
                                {!scanning ? (
                                    <button
                                        type="button"
                                        onClick={startCamera}
                                        disabled={loading || startingCamera || attendanceLoading}
                                        className="flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <Camera size={20} />
                                        {startingCamera ? "Iniciando câmera..." : "Iniciar câmera"}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => void stopCamera()}
                                        className="flex items-center gap-2 rounded-xl bg-red-500 px-5 py-3 font-semibold text-white transition hover:bg-red-400"
                                    >
                                        <CameraOff size={20} />
                                        Parar câmera
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={() => void loadTodayAttendances()}
                                    disabled={attendanceLoading}
                                    className="flex items-center gap-2 rounded-xl border border-slate-700 px-5 py-3 font-semibold text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
                                >
                                    <RefreshCw size={18} />
                                    Atualizar
                                </button>
                            </div>
                            {startingCamera ? (
                                <p className="text-sm text-amber-400">
                                    Preparando câmera...
                                </p>
                            ) : scanning ? (
                                <p className="text-sm text-sky-400">
                                    Câmera ativa. Aponte para o QR Code do aluno.
                                </p>
                            ) : (
                                <p className="text-sm text-slate-400">
                                    Clique em "Iniciar câmera" para começar a leitura.
                                </p>
                            )}
                        </div>

                        {message && (
                            <p role="status" className="mt-4 text-sm text-amber-300">
                                {message}
                            </p>
                        )}

                        {loading && (
                            <p className="mt-4 text-sm text-sky-300">
                                Validando QR Code...
                            </p>
                        )}

                        {result && (
                            <div
                                role="status"
                                className={`mt-6 flex items-start gap-3 rounded-2xl border p-4 ${result.success
                                    ? "border-green-500/30 bg-green-500/10"
                                    : "border-red-500/30 bg-red-500/10"
                                    }`}
                            >
                                {result.success ? (
                                    <CheckCircle2 className="shrink-0 text-green-400" size={25} />
                                ) : (
                                    <XCircle className="shrink-0 text-red-400" size={25} />
                                )}

                                <div>
                                    <p
                                        className={`font-bold ${result.success ? "text-green-400" : "text-red-400"
                                            }`}
                                    >
                                        {result.success ? "Acesso autorizado" : "Acesso negado"}
                                    </p>

                                    <p className="mt-1 text-sm text-slate-300">
                                        {result.message}
                                    </p>

                                    {result.studentName && (
                                        <p className="mt-2 font-semibold text-white">
                                            Aluno: {result.studentName}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </section>

                    <section className="rounded-3xl border border-slate-800 bg-slate-950 p-6">
                        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-xl font-bold text-white">
                                    Entradas de hoje
                                </h2>


                                <p className="mt-1 text-xs text-slate-500">
                                    {attendanceLoading
                                        ? "Atualizando entradas..."
                                        : lastUpdated
                                            ? `Última atualização: ${lastUpdated.toLocaleTimeString(
                                                "pt-BR",
                                                {
                                                    hour: "2-digit",
                                                    minute: "2-digit",
                                                    second: "2-digit",
                                                }
                                            )}`
                                            : "Aguardando atualização"}
                                </p>
                            </div>

                            <div className="flex items-center gap-3">
                                {attendanceLoading && (
                                    <RefreshCw
                                        size={16}
                                        className="animate-spin text-sky-400"
                                    />
                                )}

                                <span className="rounded-full bg-sky-500/10 px-3 py-1 text-sm font-bold text-sky-400">
                                    {attendances.length} entradas
                                </span>
                            </div>
                        </div>

                        {attendanceError && attendances.length === 0 ? (
                            <div className="flex min-h-[250px] flex-col items-center justify-center text-center">
                                <XCircle size={40} className="mb-4 text-red-400" />

                                <p className="font-semibold text-red-400">
                                    Erro ao carregar entradas
                                </p>

                                <p className="mt-2 text-sm text-slate-400">
                                    {attendanceError}
                                </p>
                            </div>
                        ) : attendanceLoading && attendances.length === 0 ? (
                            <div className="flex min-h-[250px] flex-col items-center justify-center text-center">
                                <Clock size={40} className="mb-4 text-slate-600" />

                                <p className="font-semibold text-slate-300">
                                    Nenhuma entrada registrada
                                </p>

                                <p className="mt-2 text-sm text-slate-500">
                                    Os check-ins realizados aparecerão aqui.
                                </p>
                            </div>
                        ) : (
                            <div className="max-h-[500px] space-y-3 overflow-y-auto pr-2">
                                {attendances.length === 0 ? (
                                    <p className="py-8 text-center text-sm text-slate-500">
                                        Nenhuma entrada registrada.
                                    </p>
                                ) : (
                                    attendances.map((attendance) => (
                                        <div
                                            key={attendance.id}
                                            className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate font-semibold text-white">
                                                    {attendance.student.user.name}
                                                </p>

                                                <p className="truncate text-sm text-slate-400">
                                                    {attendance.student.user.email}
                                                </p>
                                            </div>

                                            <div className="shrink-0 text-right">
                                                <p className="text-sm font-semibold text-green-400">
                                                    Autorizado
                                                </p>

                                                <p className="text-xs text-slate-500">
                                                    {new Date(attendance.checkInAt).toLocaleTimeString(
                                                        "pt-BR",
                                                        {
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                        }
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}

                    </section>
                </div>
            </main >
        </div >
    );
}