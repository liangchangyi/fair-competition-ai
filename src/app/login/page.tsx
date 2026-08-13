import { AuthForm } from "@/components/auth/auth-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <p className="mb-6 text-center font-serif text-lg font-semibold tracking-wide text-accent">
          公平竞争审查AI
        </p>
        <AuthForm />
      </div>
    </main>
  );
}
