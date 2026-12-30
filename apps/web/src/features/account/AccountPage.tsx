import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api";
import type { PublicUser } from "@temesto/shared";
import { AUTH_QUERY_KEY, useCurrentUser, useLogout } from "../auth/useAuth";

export function AccountPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const logout = useLogout();

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [editingPassword, setEditingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const updateProfile = useMutation({
    mutationFn: (name: string) =>
      apiFetch<{ user: PublicUser }>("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ name }),
      }),
    onSuccess: ({ user: updated }) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, updated);
      setEditingName(false);
      setStatusMsg({ kind: "ok", text: "Display name updated." });
    },
    onError: (err: Error) => setStatusMsg({ kind: "err", text: err.message }),
  });

  const changePassword = useMutation({
    mutationFn: (payload: { currentPassword?: string; newPassword: string }) =>
      apiFetch<void>("/api/auth/password", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setEditingPassword(false);
      setCurrentPassword("");
      setNewPassword("");
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      setStatusMsg({ kind: "ok", text: "Password updated." });
    },
    onError: (err: Error) => setStatusMsg({ kind: "err", text: err.message }),
  });

  const handleSaveName = (e: FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    updateProfile.mutate(nameDraft.trim());
  };

  const handleSavePassword = (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setStatusMsg({ kind: "err", text: "Password must be at least 8 characters." });
      return;
    }
    changePassword.mutate({
      ...(user?.hasPassword ? { currentPassword } : {}),
      newPassword,
    });
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-[34px] font-bold tracking-tight text-[#f1f5f2]">Account</h1>
        <p className="mt-1 text-sm text-[#8fa396]">Manage your profile and sign-in details.</p>
      </header>

      {statusMsg && (
        <div
          className={`max-w-[960px] rounded-xl border px-4 py-2.5 text-xs ${
            statusMsg.kind === "ok"
              ? "border-[#2a4531] bg-[#16231a] text-[#a7e8b2]"
              : "border-red-900/60 bg-red-950/40 text-red-300"
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="max-w-[960px] space-y-8">
        {/* Profile */}
        <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Profile</h2>
            <p className="mt-1 text-xs text-[#7e9184]">Your personal workspace identity.</p>
          </div>
          <div className="divide-y divide-[#1e2b22] rounded-2xl border border-[#1f2d23] bg-[#121a14]">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Display name</p>
                <p className="text-xs text-[#7e9184]">{user?.name ?? "—"}</p>
              </div>
              {editingName ? (
                <form onSubmit={handleSaveName} className="flex items-center gap-2">
                  <input
                    autoFocus
                    type="text"
                    required
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="rounded-lg border border-[#2d4534] bg-[#0e1510] px-3 py-1.5 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
                  />
                  <button
                    type="submit"
                    disabled={updateProfile.isPending}
                    className="rounded-lg bg-[#a7e8b2] px-3 py-1.5 text-xs font-semibold text-[#0a170d]"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    className="rounded-lg border border-[#26352b] px-2.5 py-1.5 text-xs text-[#8fa396]"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(user?.name ?? "");
                    setEditingName(true);
                  }}
                  className="rounded-lg border border-[#26362b] bg-[#162019] px-3.5 py-1.5 text-xs font-medium text-[#dce7df] hover:border-[#395040]"
                >
                  Edit name
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-[#edf4ef]">Email address</p>
                <p className="text-xs text-[#7e9184]">{user?.email ?? "—"}</p>
              </div>
              {user?.googleLinked && (
                <span className="rounded-lg border border-[#2a4531] bg-[#16231a] px-2.5 py-1 text-[11px] font-medium text-[#a7e8b2]">
                  Google linked
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Security */}
        <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <h2 className="text-base font-semibold text-[#f1f5f2]">Security</h2>
            <p className="mt-1 text-xs text-[#7e9184]">Keep access to your workspace secure.</p>
          </div>
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#1f2d23] bg-[#121a14] px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#edf4ef]">Password</p>
                  <p className="text-xs text-[#7e9184]">
                    {user?.hasPassword
                      ? "Change your sign-in password."
                      : "Set a password to sign in with email too."}
                  </p>
                </div>
                {!editingPassword && (
                  <button
                    type="button"
                    onClick={() => setEditingPassword(true)}
                    className="rounded-lg border border-[#26362b] bg-[#162019] px-3.5 py-1.5 text-xs font-medium text-[#dce7df] hover:border-[#395040]"
                  >
                    {user?.hasPassword ? "Update password" : "Set password"}
                  </button>
                )}
              </div>

              {editingPassword && (
                <form onSubmit={handleSavePassword} className="mt-4 space-y-3 border-t border-[#1e2b22] pt-4">
                  {user?.hasPassword && (
                    <input
                      type="password"
                      required
                      placeholder="Current password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
                    />
                  )}
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="New password (min 8 characters)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={changePassword.isPending}
                      className="rounded-lg bg-[#a7e8b2] px-4 py-1.5 text-xs font-semibold text-[#0a170d]"
                    >
                      Save password
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPassword(false);
                        setCurrentPassword("");
                        setNewPassword("");
                      }}
                      className="rounded-lg border border-[#26352b] px-3 py-1.5 text-xs text-[#8fa396]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Session Sign out Card matching account.png */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#1f2d23] bg-[#121a14] px-5 py-4">
              <div>
                <p className="text-sm font-semibold text-[#edf4ef]">
                  Signed in as {user?.name ?? "User"}
                </p>
                <p className="text-xs text-[#7e9184]">
                  Sign out on this device. Your workspace stays saved.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  logout.mutate(undefined, {
                    onSettled: () => navigate("/auth", { replace: true }),
                  })
                }
                disabled={logout.isPending}
                className="text-xs font-semibold text-[#e88c74] transition hover:text-[#f2a895]"
              >
                Sign out
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
