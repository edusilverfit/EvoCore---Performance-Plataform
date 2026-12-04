import type { ReactNode } from "react";
import Sidebar from "./sidebar";

type ManagementLayoutProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export default function ManagementLayout({
  title,
  description,
  children,
}: ManagementLayoutProps) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-6 text-white md:p-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold md:text-4xl">{title}</h1>
          <p className="mt-2 text-slate-400">{description}</p>
        </header>
        {children}
      </main>
    </div>
  );
}
