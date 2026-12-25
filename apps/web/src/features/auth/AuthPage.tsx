import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { BrandLogo } from "../../components/BrandLogo";
import { useCurrentUser, useLogin, useRegister } from "./useAuth";

export function AuthPage() {
  const { data: user, isLoading } = useCurrentUser();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const login = useLogin();
  const register = useRegister();
  const activeError = mode === "login" ? login.error : register.error;
  const pending = login.isPending || register.isPending;

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b100d] text-sm text-[#98aa9e]">
        Loading workspace...
      </div>
    );
  }
  if (user) return <Navigate to="/" replace />;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "login") {
      login.mutate({ email, password });
    } else {
      register.mutate({
        name,
        email,
        password,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
    }
  };

  return (
    <div className="grid min-h-screen bg-[#0b100d] text-[#f1f5f2] lg:grid-cols-[44%_56%]">
      {/* Left Brand / Hero Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-[#1a261e] bg-[#0f1812] p-12 lg:flex">
        <BrandLogo />

        <div className="relative z-10 max-w-md space-y-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7fc78c]">
            The Focus Workspace
          </p>
          <h1 className="text-5xl font-bold leading-[1.06] tracking-tight text-[#f1f5f2]">
            Make room
            <br />
            for deep work.
          </h1>
          <p className="max-w-sm text-[15px] leading-relaxed text-[#8fa396]">
            Plan your time, quiet the noise, and focus on one thing at a time.
          </p>
        </div>

        {/* Concentric Orbit Graphic */}
        <svg
          viewBox="0 0 420 420"
          className="pointer-events-none absolute -bottom-28 -left-24 h-[460px] w-[460px] opacity-80"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="170" cy="250" r="55" stroke="#223528" strokeWidth="1" />
          <circle cx="170" cy="250" r="95" stroke="#223528" strokeWidth="1" />
          <circle cx="170" cy="250" r="135" stroke="#223528" strokeWidth="1" />
          <circle cx="170" cy="250" r="175" stroke="#223528" strokeWidth="1" />
          <circle cx="170" cy="250" r="215" stroke="#1c2c21" strokeWidth="1" />
          <path
            d="M 170 75 A 175 175 0 0 1 322 162"
            stroke="#a7e8b2"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle cx="322" cy="162" r="4.5" fill="#a7e8b2" />
          <circle cx="170" cy="250" r="4.5" fill="#a7e8b2" />
        </svg>

        <div className="relative z-10 border-t border-[#1e2d22] pt-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#5e7264]">
            A quiet place to do your best work
          </p>
        </div>
      </aside>

      {/* Right Auth Card Panel */}
      <main className="flex flex-col items-center justify-center px-6 py-12">
        <div className="mb-8 lg:hidden">
          <BrandLogo />
        </div>

        <section className="w-full max-w-[420px] rounded-2xl border border-[#202d24] bg-[#121a14] p-8 shadow-2xl shadow-black/40">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7fc78c]">
            Your Workspace
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#f1f5f2]">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="mt-1.5 text-sm text-[#8fa396]">
            {mode === "login"
              ? "Log in to pick up where you left off."
              : "Start making time for focused work."}
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {mode === "register" && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#b2c2b7]">Name</span>
                <input
                  type="text"
                  required
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3.5 py-2.5 text-sm text-[#f1f5f2] placeholder-[#586a5e] outline-none transition focus:border-[#7fc78c]"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#b2c2b7]">Email</span>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3.5 py-2.5 text-sm text-[#f1f5f2] placeholder-[#586a5e] outline-none transition focus:border-[#7fc78c]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#b2c2b7]">Password</span>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder={mode === "login" ? "Enter your password" : "Create a password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3.5 py-2.5 pr-14 text-sm text-[#f1f5f2] placeholder-[#586a5e] outline-none transition focus:border-[#7fc78c]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-3 text-xs font-medium text-[#7e9184] hover:text-[#f1f5f2]"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            {activeError && (
              <p
                role="alert"
                className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
              >
                {activeError.message}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="mt-2 w-full rounded-lg bg-[#a7e8b2] px-4 py-2.5 text-sm font-semibold text-[#0a170d] transition hover:bg-[#bceec4] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending
                ? "Please wait..."
                : mode === "login"
                  ? "Log in"
                  : "Create account"}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#586a5e]">
            <span className="h-px flex-1 bg-[#202d24]" />
            <span>or</span>
            <span className="h-px flex-1 bg-[#202d24]" />
          </div>

          <a
            href="/api/auth/google"
            className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#26352b] bg-[#162019] px-4 py-2.5 text-sm font-medium text-[#e4ece6] transition hover:border-[#394f40] hover:bg-[#1b271f]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            <span>Continue with Google</span>
          </a>

          <p className="mt-6 text-center text-xs text-[#8fa396]">
            {mode === "login" ? "New here? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                login.reset();
                register.reset();
              }}
              className="font-semibold text-[#a7e8b2] hover:underline"
            >
              {mode === "login" ? "Create an account" : "Log in"}
            </button>
          </p>
        </section>
      </main>
    </div>
  );
}
